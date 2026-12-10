import React, { useRef, useState } from "react";
import { CheckCircle2, Database, FileUp, FolderOpen, Loader2 } from "lucide-react";
import type { AnalysisSessionData, DatasetCatalogItem } from "../../types/cellvision";

interface DatasetExplorerSectionProps {
  catalog: DatasetCatalogItem[];
  activeSession: AnalysisSessionData;
  loading: boolean;
  onLoadCatalog: (datasetId: string, maxFrames?: number) => Promise<void>;
  onUploadFiles: (
    files: File[],
    options: {
      sourceName?: string;
      modality?: string;
      pixelSizeUm?: number | null;
      frameIntervalS?: number | null;
    }
  ) => Promise<void>;
}

export const DatasetExplorerSection: React.FC<DatasetExplorerSectionProps> = ({
  catalog,
  activeSession,
  loading,
  onLoadCatalog,
  onUploadFiles,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [modality, setModality] = useState("Fluorescence microscopy");
  const [pixelSizeUm, setPixelSizeUm] = useState("");
  const [frameIntervalS, setFrameIntervalS] = useState("");
  const [maxFrames, setMaxFrames] = useState("25");

  const handleUploadSubmit: React.FormEventHandler = async (e) => {
    e.preventDefault();
    if (selectedFiles.length === 0) return;
    await onUploadFiles(selectedFiles, {
      modality,
      pixelSizeUm: pixelSizeUm ? Number(pixelSizeUm) : null,
      frameIntervalS: frameIntervalS ? Number(frameIntervalS) : null,
    });
  };

  const { metadata } = activeSession;

  return (
    <div className="space-y-6">
      {/* Catalog Grid */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Database className="h-4 w-4 text-cyan-400" />
              Public &amp; Synthetic Microscopy Dataset Catalog
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Load the reproducible synthetic benchmark or locally downloaded Cell Tracking Challenge / BBBC datasets
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Max Frames Cap:</span>
            <input
              type="number"
              min={1}
              max={200}
              value={maxFrames}
              onChange={(e) => setMaxFrames(e.target.value)}
              className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {catalog.map((ds) => (
            <div
              key={ds.id}
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{ds.name}</span>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-medium border ${
                      ds.is_synthetic
                        ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                        : "bg-cyan-500/10 text-cyan-300 border-cyan-500/30"
                    }`}
                  >
                    {ds.is_synthetic ? "Synthetic" : "Public Real Data"}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{ds.modality}</p>
                <div className="mt-2 space-y-1 text-xs text-slate-300">
                  <div>
                    <span className="text-slate-500">Dimensions:</span>{" "}
                    <span className="font-mono">{ds.dimensions}</span>
                    {ds.num_frames ? ` (${ds.num_frames} frames)` : ""}
                  </div>
                  <div>
                    <span className="text-slate-500">Ground Truth:</span> {ds.ground_truth}
                  </div>
                  <div>
                    <span className="text-slate-500">Source:</span> {ds.source}
                  </div>
                  <div>
                    <span className="text-slate-500">License:</span> {ds.license}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <span className="text-[11px] font-mono text-slate-400">
                  {ds.available_locally ? "Ready locally" : "Not downloaded locally"}
                </span>
                <button
                  type="button"
                  disabled={!ds.available_locally || loading}
                  onClick={() => onLoadCatalog(ds.id, maxFrames ? Number(maxFrames) : undefined)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderOpen className="h-3.5 w-3.5" />}
                  Load Dataset
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Custom Upload Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleUploadSubmit}
          className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <FileUp className="h-4 w-4 text-emerald-400" />
              Upload Custom Microscopy Data
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Supports single TIFF, multi-page TIFF stacks, PNG, JPEG, or multi-file time-lapse sequences
            </p>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-700 hover:border-cyan-500/60 rounded-xl p-6 text-center cursor-pointer transition bg-slate-950/60"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".tif,.tiff,.png,.jpg,.jpeg"
              onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
              className="hidden"
            />
            <FileUp className="h-8 w-8 text-cyan-400 mx-auto mb-2" />
            <p className="text-xs text-slate-200 font-medium">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} file(s) selected: ${selectedFiles.map((f) => f.name).slice(0, 3).join(", ")}`
                : "Click to select .tif / .tiff / .png / .jpg files"}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Multi-file uploads are naturally sorted into a time-lapse sequence
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Modality Label</label>
              <input
                type="text"
                value={modality}
                onChange={(e) => setModality(e.target.value)}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Pixel Size (µm, optional)</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                placeholder="e.g. 0.240"
                value={pixelSizeUm}
                onChange={(e) => setPixelSizeUm(e.target.value)}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Frame Interval (s, optional)</label>
              <input
                type="number"
                step="0.1"
                min="0.001"
                placeholder="e.g. 5.0"
                value={frameIntervalS}
                onChange={(e) => setFrameIntervalS(e.target.value)}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={selectedFiles.length === 0 || loading}
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 py-2 text-xs font-semibold text-white transition"
          >
            {loading ? "Ingesting & Analyzing..." : "Ingest & Run Pipeline"}
          </button>
        </form>

        {/* Active Dataset Metadata Inspector */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-cyan-400" />
            Active Dataset Metadata &amp; Axis Provenance
          </h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <dt className="text-slate-400">Source Name</dt>
            <dd className="text-slate-100 font-medium">{metadata.source_name}</dd>
            <dt className="text-slate-400">Modality</dt>
            <dd className="text-slate-200">{metadata.modality}</dd>
            <dt className="text-slate-400">Dimensions (T × C × H × W)</dt>
            <dd className="font-mono text-cyan-300">
              {metadata.num_frames} × {metadata.num_channels} × {metadata.height} × {metadata.width}
            </dd>
            <dt className="text-slate-400">Pixel Dtype</dt>
            <dd className="font-mono text-slate-200">{metadata.dtype}</dd>
            <dt className="text-slate-400">Intensity Range [min, max]</dt>
            <dd className="font-mono text-emerald-300">
              [{metadata.intensity_min.toFixed(1)}, {metadata.intensity_max.toFixed(1)}] (mean {metadata.intensity_mean.toFixed(1)})
            </dd>
            <dt className="text-slate-400">Axis Interpretation</dt>
            <dd className="text-slate-300">{metadata.axis_interpretation}</dd>
            <dt className="text-slate-400">Calibration</dt>
            <dd className="font-mono text-slate-300">
              {metadata.pixel_size_um ? `${metadata.pixel_size_um} µm/px` : "Uncalibrated (pixels)"} ·{" "}
              {metadata.frame_interval_s ? `${metadata.frame_interval_s} s/frame` : "Uncalibrated (frames)"}
            </dd>
            <dt className="text-slate-400">License</dt>
            <dd className="text-slate-300">{metadata.license_info}</dd>
          </dl>
          {metadata.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
              {metadata.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
