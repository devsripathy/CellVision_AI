import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  Microscope,
  Pause,
  Play,
  Sliders,
  Table2,
} from "lucide-react";
import { AnalysisCharts } from "./components/Charts/AnalysisCharts";
import { DatasetExplorerSection } from "./components/Sections/DatasetExplorerSection";
import { OriginalViewerSection } from "./components/Sections/OriginalViewerSection";
import { OverviewSection } from "./components/Sections/OverviewSection";
import { PreprocessingSection } from "./components/Sections/PreprocessingSection";
import { SegmentationSection } from "./components/Sections/SegmentationSection";
import { TrackingSection } from "./components/Sections/TrackingSection";
import { ValidationExportSection } from "./components/Sections/ValidationExportSection";
import { DetectionTable } from "./components/Tables/DetectionTable";
import {
  fetchDatasetCatalog,
  fetchDetections,
  fetchFrameVisuals,
  fetchSavedBenchmarks,
  getExportUrl,
  loadCatalogDataset,
  runPipeline,
  runValidationBenchmark,
  uploadMicroscopyFiles,
} from "./services/api";
import type {
  AnalysisSessionData,
  DatasetCatalogItem,
  DetectionRecord,
  FrameVisuals,
  PreprocessingConfig,
  SegmentationConfig,
  TrackingConfig,
  ValidationBenchmarkResult,
} from "./types/cellvision";

const NAV_ITEMS = [
  { id: "overview", label: "1. Overview", icon: Microscope },
  { id: "datasets", label: "2. Dataset Explorer", icon: Database },
  { id: "original", label: "3. Original Image Viewer", icon: Eye },
  { id: "preprocessing", label: "4. Preprocessing Comparison", icon: Sliders },
  { id: "segmentation", label: "5. Segmentation Visualisation", icon: Layers },
  { id: "detections", label: "6. Object Detection Table", icon: Table2 },
  { id: "tracking", label: "7. Tracking Visualisation", icon: Activity },
  { id: "movement", label: "8. Movement Analysis", icon: BarChart3 },
  { id: "validation", label: "9. Validation & Export Centre", icon: Download },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState("overview");
  const [catalog, setCatalog] = useState<DatasetCatalogItem[]>([]);
  const [session, setSession] = useState<AnalysisSessionData | null>(null);
  const [detections, setDetections] = useState<DetectionRecord[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [colormap, setColormap] = useState<"gray" | "green" | "viridis">("green");
  const [tailLength, setTailLength] = useState(15);
  const [frameVisuals, setFrameVisuals] = useState<FrameVisuals | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationBenchmarkResult | null>(null);
  const [savedBenchmarks, setSavedBenchmarks] = useState<ValidationBenchmarkResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hydrateSession = useCallback(async (sess: AnalysisSessionData) => {
    setSession(sess);
    setFrameIndex(0);
    setIsPlaying(false);
    setValidationResult(null);
    const detRes = await fetchDetections(sess.session_id);
    setDetections(detRes.detections);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [cat, saved, initial] = await Promise.all([
          fetchDatasetCatalog(),
          fetchSavedBenchmarks().catch(() => ({ available: false, benchmarks: [] })),
          loadCatalogDataset("synthetic_benchmark", 20),
        ]);
        if (!active) return;
        setCatalog(cat);
        setSavedBenchmarks(saved.benchmarks ?? []);
        await hydrateSession(initial);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to initialize CellVision AI backend.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [hydrateSession]);

  // Fetch current frame imagery whenever session, frameIndex, colormap, or tailLength changes
  useEffect(() => {
    if (!session) return;
    let active = true;
    fetchFrameVisuals(session.session_id, frameIndex, colormap, tailLength)
      .then((vis) => {
        if (active) setFrameVisuals(vis);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load frame visuals.");
      });
    return () => {
      active = false;
    };
  }, [session, frameIndex, colormap, tailLength]);

  // Playback timer for time-lapse scrubbing
  useEffect(() => {
    if (!isPlaying || !session || session.metadata.num_frames <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % session.metadata.num_frames);
    }, 450);
    return () => window.clearInterval(timer);
  }, [isPlaying, session]);

  const handleLoadCatalog = async (datasetId: string, maxFrames?: number) => {
    try {
      setErrorMsg(null);
      setLoading(true);
      const sess = await loadCatalogDataset(datasetId, maxFrames);
      await hydrateSession(sess);
      setActiveTab("overview");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load dataset.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (
    files: File[],
    options: {
      sourceName?: string;
      modality?: string;
      pixelSizeUm?: number | null;
      frameIntervalS?: number | null;
    }
  ) => {
    try {
      setErrorMsg(null);
      setLoading(true);
      const sess = await uploadMicroscopyFiles(files, options);
      await hydrateSession(sess);
      setActiveTab("original");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to upload files.");
    } finally {
      setLoading(false);
    }
  };

  const handlePipelineUpdate = async (patch: {
    preprocessing?: PreprocessingConfig;
    segmentation?: SegmentationConfig;
    tracking?: TrackingConfig;
  }) => {
    if (!session) return;
    try {
      setErrorMsg(null);
      setRunning(true);
      const updated = await runPipeline(session.session_id, {
        preprocessing: patch.preprocessing ?? session.config.preprocessing,
        segmentation: patch.segmentation ?? session.config.segmentation,
        tracking: patch.tracking ?? session.config.tracking,
      });
      setSession(updated);
      const detRes = await fetchDetections(updated.session_id);
      setDetections(detRes.detections);
      const vis = await fetchFrameVisuals(updated.session_id, frameIndex, colormap, tailLength);
      setFrameVisuals(vis);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Pipeline execution failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleRunValidation = async () => {
    if (!session) return;
    try {
      setErrorMsg(null);
      setValidating(true);
      const res = await runValidationBenchmark(session.session_id, ["otsu", "adaptive", "watershed"]);
      setValidationResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Benchmark validation failed.");
    } finally {
      setValidating(false);
    }
  };

  const showFrameScrubber =
    session &&
    ["original", "preprocessing", "segmentation", "detections", "tracking"].includes(activeTab);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-900/90 flex flex-col">
        <div className="p-4 border-b border-slate-800 flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">CellVision AI</h1>
            <p className="text-[11px] text-slate-400">Computational Microscopy</p>
          </div>
        </div>

        <nav className="p-2.5 space-y-1 flex-1 overflow-x-auto lg:overflow-x-visible flex lg:flex-col gap-1 lg:gap-0">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 lg:w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-cyan-600/20 text-cyan-300 border border-cyan-500/40"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-3.5 border-t border-slate-800 text-[11px] text-slate-500 space-y-1">
          <div>Educational Research Prototype</div>
          <div className="font-mono text-slate-400">
            Units: {session?.analysis.units.spatial ?? "pixels"} /{" "}
            {session?.analysis.units.temporal ?? "frames"}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="border-b border-slate-800 bg-slate-900/60 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? "CellVision AI"}
            </h2>
            {session && (
              <p className="text-xs text-slate-400">
                Dataset: <span className="text-slate-200">{session.metadata.source_name}</span> ·{" "}
                <span className="font-mono">
                  {session.metadata.num_frames} frames ({session.metadata.width}×{session.metadata.height})
                </span>
              </p>
            )}
          </div>

          {showFrameScrubber && session && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs">
              <button
                type="button"
                onClick={() => setFrameIndex((f) => Math.max(0, f - 1))}
                className="p-1 text-slate-300 hover:text-white"
                title="Previous frame"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="p-1 text-cyan-300 hover:text-cyan-200"
                title={isPlaying ? "Pause sequence" : "Play sequence"}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setFrameIndex((f) => (f + 1) % session.metadata.num_frames)}
                className="p-1 text-slate-300 hover:text-white"
                title="Next frame"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, session.metadata.num_frames - 1)}
                value={frameIndex}
                onChange={(e) => setFrameIndex(Number(e.target.value))}
                className="w-28 md:w-44 accent-cyan-400"
              />
              <span className="font-mono text-slate-200 w-20 text-right">
                F {frameIndex + 1}/{session.metadata.num_frames}
              </span>
            </div>
          )}
        </header>

        <main className="flex-1 p-5 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-300 underline ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading || !session ? (
            <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              <p className="text-sm">Running computational microscopy backend...</p>
            </div>
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewSection session={session} onNavigate={setActiveTab} />
              )}
              {activeTab === "datasets" && (
                <DatasetExplorerSection
                  catalog={catalog}
                  activeSession={session}
                  loading={loading}
                  onLoadCatalog={handleLoadCatalog}
                  onUploadFiles={handleUpload}
                />
              )}
              {activeTab === "original" && (
                <OriginalViewerSection
                  session={session}
                  frameVisuals={frameVisuals}
                  colormap={colormap}
                  onColormapChange={setColormap}
                />
              )}
              {activeTab === "preprocessing" && (
                <PreprocessingSection
                  session={session}
                  frameVisuals={frameVisuals}
                  running={running}
                  onApply={(pre) => handlePipelineUpdate({ preprocessing: pre })}
                />
              )}
              {activeTab === "segmentation" && (
                <SegmentationSection
                  session={session}
                  frameVisuals={frameVisuals}
                  running={running}
                  onApply={(seg) => handlePipelineUpdate({ segmentation: seg })}
                />
              )}
              {activeTab === "detections" && (
                <DetectionTable
                  detections={detections}
                  currentFrame={frameIndex}
                  exportCsvUrl={getExportUrl(session.session_id, "detections.csv")}
                />
              )}
              {activeTab === "tracking" && (
                <TrackingSection
                  session={session}
                  frameVisuals={frameVisuals}
                  running={running}
                  tailLength={tailLength}
                  onTailLengthChange={setTailLength}
                  onApply={(trk) => handlePipelineUpdate({ tracking: trk })}
                />
              )}
              {activeTab === "movement" && (
                <AnalysisCharts
                  analysis={session.analysis}
                  trackPoints={session.track_points}
                  heightPx={session.metadata.height}
                  widthPx={session.metadata.width}
                />
              )}
              {activeTab === "validation" && (
                <ValidationExportSection
                  session={session}
                  validationResult={validationResult}
                  savedBenchmarks={savedBenchmarks}
                  validating={validating}
                  onRunValidation={handleRunValidation}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
