import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Database,
  Download,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  Microscope,
  Moon,
  Pause,
  Play,
  ShieldCheck,
  Sliders,
  Sun,
  Table2,
} from "lucide-react";
import { BenchmarkComparisonSection } from "./components/Sections/BenchmarkComparisonSection";
import { DatasetExplorerSection } from "./components/Sections/DatasetExplorerSection";
import { DetectionSection } from "./components/Sections/DetectionSection";
import { ExportCentreSection } from "./components/Sections/ExportCentreSection";
import { LearningCentreSection } from "./components/Sections/LearningCentreSection";
import { OriginalViewerSection } from "./components/Sections/OriginalViewerSection";
import { OverviewSection } from "./components/Sections/OverviewSection";
import { PreprocessingSection } from "./components/Sections/PreprocessingSection";
import { QuantitativeAnalysisSection } from "./components/Sections/QuantitativeAnalysisSection";
import { SegmentationSection } from "./components/Sections/SegmentationSection";
import { TrackingSection } from "./components/Sections/TrackingSection";
import { ValidationSection } from "./components/Sections/ValidationSection";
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
  ExperimentMode,
  FrameVisuals,
  PreprocessingConfig,
  SegmentationConfig,
  ThemeMode,
  TrackingConfig,
  ValidationBenchmarkResult,
} from "./types/cellvision";

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { group: string; items: NavItem[] }[] = [
  {
    group: "A. Workspace",
    items: [
      { id: "overview", label: "Overview", icon: Microscope },
      { id: "datasets", label: "Dataset Explorer", icon: Database },
      { id: "viewer", label: "Image Viewer", icon: Eye },
    ],
  },
  {
    group: "B. Analysis",
    items: [
      { id: "preprocessing", label: "Preprocessing", icon: Sliders },
      { id: "segmentation", label: "Segmentation", icon: Layers },
      { id: "detections", label: "Object Detection", icon: Table2 },
      { id: "tracking", label: "Tracking", icon: Activity },
      { id: "quantitative", label: "Quantitative Analysis", icon: BarChart3 },
    ],
  },
  {
    group: "C. Research",
    items: [
      { id: "validation", label: "Validation", icon: ShieldCheck },
      { id: "benchmarks", label: "Benchmark Comparison", icon: FlaskConical },
      { id: "exports", label: "Export Results", icon: Download },
      { id: "learning", label: "Methodology & Learning Resources", icon: BookOpen },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.group })));

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState("overview");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [mode, setMode] = useState<ExperimentMode>("guided");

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

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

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
      setActiveTab("viewer");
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

  const activeNav = ALL_NAV_ITEMS.find((n) => n.id === activeTab) ?? ALL_NAV_ITEMS[0];
  const showFrameScrubber =
    session && ["viewer", "preprocessing", "segmentation", "detections", "tracking"].includes(activeTab);

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      {/* Scientific Workbench Sidebar */}
      <aside
        className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        <div className="p-4 border-b flex items-center gap-2.5" style={{ borderColor: "var(--border-subtle)" }}>
          <div
            className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent-border)",
              color: "var(--accent-primary)",
            }}
          >
            <Microscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
              CellVision AI
            </h1>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Computational Microscopy
            </p>
          </div>
        </div>

        <nav className="p-3 space-y-4 flex-1 overflow-x-auto lg:overflow-x-visible">
          {NAV_GROUPS.map((group) => (
            <div key={group.group} className="space-y-1">
              <div
                className="px-2.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {group.group}
              </div>
              <div className="flex lg:flex-col gap-1 lg:gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className="shrink-0 lg:w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium border transition text-left"
                      style={{
                        backgroundColor: active ? "var(--accent-soft)" : "transparent",
                        borderColor: active ? "var(--accent-border)" : "transparent",
                        color: active ? "var(--accent-text)" : "var(--text-secondary)",
                      }}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="leading-snug">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div
          className="hidden lg:block p-3.5 border-t text-[11px] space-y-1"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
        >
          <div className="font-medium" style={{ color: "var(--text-secondary)" }}>
            Research Instrument Prototype
          </div>
          <div className="font-mono">
            Units: {session?.analysis.units.spatial ?? "pixels"} /{" "}
            {session?.analysis.units.temporal ?? "frames"}
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Context & Mode Bar */}
        <header
          className="border-b px-5 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
        >
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
              <span>{activeNav.group}</span>
              <span>/</span>
              <span style={{ color: "var(--accent-text)" }}>{activeNav.label}</span>
            </div>
            {session ? (
              <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                Active Stack: <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{session.metadata.source_name}</span>{" "}
                <span className="font-mono">
                  ({session.metadata.num_frames}f · {session.metadata.width}×{session.metadata.height} px)
                </span>
              </p>
            ) : (
              <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                Initializing computational microscopy engine...
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {showFrameScrubber && session && (
              <div
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  onClick={() => setFrameIndex((f) => Math.max(0, f - 1))}
                  className="p-1 hover:opacity-75"
                  title="Previous frame"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="p-1 hover:opacity-75"
                  style={{ color: "var(--accent-primary)" }}
                  title={isPlaying ? "Pause sequence" : "Play sequence"}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFrameIndex((f) => (f + 1) % session.metadata.num_frames)}
                  className="p-1 hover:opacity-75"
                  title="Next frame"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, session.metadata.num_frames - 1)}
                  value={frameIndex}
                  onChange={(e) => setFrameIndex(Number(e.target.value))}
                  className="w-24 md:w-36 accent-[var(--accent-primary)]"
                />
                <span className="font-mono text-[11px] w-16 text-right">
                  F {frameIndex + 1}/{session.metadata.num_frames}
                </span>
              </div>
            )}

            {/* Guided vs Advanced Mode Toggle (Preserves all analysis parameters) */}
            <div
              className="inline-flex rounded-lg border p-0.5 text-xs"
              style={{ backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-subtle)" }}
              role="group"
              aria-label="Experiment Mode"
            >
              <button
                type="button"
                onClick={() => setMode("guided")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition"
                style={{
                  backgroundColor: mode === "guided" ? "var(--accent-primary)" : "transparent",
                  color: mode === "guided" ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                <Compass className="h-3.5 w-3.5" />
                Guided
              </button>
              <button
                type="button"
                onClick={() => setMode("advanced")}
                className="px-2.5 py-1 rounded-md font-medium transition"
                style={{
                  backgroundColor: mode === "advanced" ? "var(--accent-primary)" : "transparent",
                  color: mode === "advanced" ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                Advanced
              </button>
            </div>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              aria-label="Toggle color theme"
              title={`Switch to ${theme === "light" ? "Dark" : "Light"} Theme`}
            >
              {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>{theme === "light" ? "Dark" : "Light"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 overflow-y-auto space-y-5">
          {errorMsg && (
            <div
              className="rounded-lg border px-4 py-3 text-xs flex items-center justify-between"
              style={{
                backgroundColor: "var(--status-danger-bg)",
                borderColor: "var(--status-danger-border)",
                color: "var(--status-danger-text)",
              }}
            >
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="underline ml-4">
                Dismiss
              </button>
            </div>
          )}

          {loading || !session ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3" style={{ color: "var(--text-secondary)" }}>
              <Loader2 className="h-8 w-8 animate-spin" style={{ color: "var(--accent-primary)" }} />
              <p className="text-sm">Running computational microscopy backend...</p>
            </div>
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewSection session={session} mode={mode} onNavigate={setActiveTab} />
              )}
              {activeTab === "datasets" && (
                <DatasetExplorerSection
                  catalog={catalog}
                  activeSession={session}
                  mode={mode}
                  loading={loading}
                  onLoadCatalog={handleLoadCatalog}
                  onUploadFiles={handleUpload}
                />
              )}
              {activeTab === "viewer" && (
                <OriginalViewerSection
                  session={session}
                  frameVisuals={frameVisuals}
                  mode={mode}
                  colormap={colormap}
                  onColormapChange={setColormap}
                  onChannelChange={(channel_index) =>
                    handlePipelineUpdate({
                      preprocessing: { ...session.config.preprocessing, channel_index },
                    })
                  }
                />
              )}
              {activeTab === "preprocessing" && (
                <PreprocessingSection
                  session={session}
                  frameVisuals={frameVisuals}
                  mode={mode}
                  running={running}
                  onApply={(pre) => handlePipelineUpdate({ preprocessing: pre })}
                />
              )}
              {activeTab === "segmentation" && (
                <SegmentationSection
                  session={session}
                  frameVisuals={frameVisuals}
                  mode={mode}
                  running={running}
                  onApply={(seg) => handlePipelineUpdate({ segmentation: seg })}
                />
              )}
              {activeTab === "detections" && (
                <DetectionSection
                  session={session}
                  frameVisuals={frameVisuals}
                  allDetections={detections}
                  currentFrame={frameIndex}
                  exportCsvUrl={getExportUrl(session.session_id, "detections.csv")}
                  mode={mode}
                  onFrameJump={setFrameIndex}
                />
              )}
              {activeTab === "tracking" && (
                <TrackingSection
                  session={session}
                  frameVisuals={frameVisuals}
                  mode={mode}
                  running={running}
                  tailLength={tailLength}
                  onTailLengthChange={setTailLength}
                  onApply={(trk) => handlePipelineUpdate({ tracking: trk })}
                />
              )}
              {activeTab === "quantitative" && (
                <QuantitativeAnalysisSection session={session} mode={mode} />
              )}
              {activeTab === "validation" && <ValidationSection mode={mode} />}
              {activeTab === "benchmarks" && (
                <BenchmarkComparisonSection
                  session={session}
                  mode={mode}
                  validationResult={validationResult}
                  savedBenchmarks={savedBenchmarks}
                  validating={validating}
                  onRunValidation={handleRunValidation}
                />
              )}
              {activeTab === "exports" && <ExportCentreSection session={session} />}
              {activeTab === "learning" && (
                <LearningCentreSection session={session} frameVisuals={frameVisuals} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
