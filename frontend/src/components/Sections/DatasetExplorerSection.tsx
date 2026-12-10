import React, { useRef, useState } from "react";
import { CheckCircle2, Database, Eye, FileUp, FolderOpen, Loader2 } from "lucide-react";
import { previewCatalogDataset } from "../../services/api";
import type {
  AnalysisSessionData,
  DatasetCatalogItem,
  DatasetPreviewResponse,
  ExperimentMode,
} from "../../types/cellvision";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface DatasetExplorerSectionProps {
  catalog: DatasetCatalogItem[];
  activeSession: AnalysisSessionData;
  mode: ExperimentMode;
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

function getKindBadge(item: DatasetCatalogItem): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  if (item.dataset_kind === "built_in_synthetic") {
    return {
      label: "Built-in Synthetic",
      bg: "var(--status-warning-bg)",
      text: "var(--status-warning-text)",
      border: "var(--status-warning-border)",
    };
  }
  if (item.dataset_kind === "public_simulated") {
    return {
      label: "Public Simulated (CTC)",
      bg: "var(--status-info-bg)",
      text: "var(--status-info-text)",
      border: "var(--status-info-border)",
    };
  }
  return {
    label: item.is_synthetic ? "Simulated / Synthetic" : "Public Real Microscopy",
    bg: "var(--accent-soft)",
    text: "var(--accent-text)",
    border: "var(--accent-border)",
  };
}

export const DatasetExplorerSection: React.FC<DatasetExplorerSectionProps> = ({
  catalog,
  activeSession,
  mode,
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

  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<DatasetPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const handlePreview = async (datasetId: string) => {
    try {
      setPreviewError(null);
      setPreviewLoadingId(datasetId);
      const res = await previewCatalogDataset(datasetId);
      setPreviewData(res);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Failed to preview dataset.");
    } finally {
      setPreviewLoadingId(null);
    }
  };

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
      {mode === "guided" && (
        <GuidedExplainer
          title="Dataset Provenance & Calibration"
          problemSolved="Prevents silent unit mismatches, channel confusion, or accidental mixing of synthetic algorithm benchmarks with wet-lab biological data."
          algorithmLogic="Every dataset displays its axis convention (T×C×H×W), pixel bit depth, spatial calibration (µm/px), temporal interval (s/frame), ground-truth availability, and license before ingestion."
          howToRead="Use 'Preview Frame 0' to inspect raw dynamic range and morphology on disk before loading an entire stack into the analysis session."
          limitations="When physical calibration (µm/px or s/frame) is absent in file headers or metadata, CellVision keeps outputs strictly in pixels and frames rather than inventing microns."
        />
      )}

      {/* Catalog Cards */}
      <div className="sci-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <Database className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Microscopy Dataset Catalog
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Distinguishes built-in synthetic verification benchmarks, Cell Tracking Challenge (CTC) sequences, and user uploads.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: "var(--text-secondary)" }}>Frame Cap (Full Load):</span>
            <input
              type="number"
              min={1}
              max={200}
              value={maxFrames}
              onChange={(e) => setMaxFrames(e.target.value)}
              className="sci-input w-20 px-2.5 py-1 font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {catalog.map((ds) => {
            const badge = getKindBadge(ds);
            return (
              <div
                key={ds.id}
                className="sci-panel-muted p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                        {ds.name}
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                        {ds.organism_sample ?? ds.category} · {ds.modality}
                      </div>
                    </div>
                    <span
                      className="shrink-0 rounded px-2 py-0.5 text-[10px] font-medium border"
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.text,
                        borderColor: badge.border,
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs pt-1">
                    <dt style={{ color: "var(--text-muted)" }}>Dimensions / Bit Depth</dt>
                    <dd className="font-mono" style={{ color: "var(--text-primary)" }}>
                      {ds.dimensions} {ds.num_frames ? `(${ds.num_frames}f)` : ""} · {ds.bit_depth ?? "TIFF/uint16"}
                    </dd>
                    <dt style={{ color: "var(--text-muted)" }}>Calibration</dt>
                    <dd className="font-mono" style={{ color: "var(--text-secondary)" }}>
                      {ds.pixel_size_um ? `${ds.pixel_size_um} µm/px` : "Unverified (px)"} ·{" "}
                      {ds.frame_interval_s ? `${ds.frame_interval_s} s/f` : "frames"}
                    </dd>
                    <dt style={{ color: "var(--text-muted)" }}>Annotations</dt>
                    <dd style={{ color: "var(--text-secondary)" }}>{ds.ground_truth}</dd>
                    <dt style={{ color: "var(--text-muted)" }}>Source &amp; License</dt>
                    <dd style={{ color: "var(--text-secondary)" }}>
                      {ds.source} ({ds.license})
                    </dd>
                  </dl>
                  {ds.citation && (
                    <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      Ref: {ds.citation}
                    </p>
                  )}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="text-[11px] font-mono" style={{ color: ds.available_locally ? "var(--status-success-text)" : "var(--text-muted)" }}>
                    {ds.available_locally ? "Available locally" : "Not downloaded locally"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!ds.available_locally || previewLoadingId === ds.id}
                      onClick={() => handlePreview(ds.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40 transition"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {previewLoadingId === ds.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      Preview Frame 0
                    </button>
                    <button
                      type="button"
                      disabled={!ds.available_locally || loading}
                      onClick={() => onLoadCatalog(ds.id, maxFrames ? Number(maxFrames) : undefined)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 transition"
                      style={{ backgroundColor: "var(--accent-primary)" }}
                    >
                      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderOpen className="h-3.5 w-3.5" />}
                      Load Sequence
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Real Frame-0 Preview Drawer / Card */}
      {previewError && (
        <div
          className="rounded-lg border px-4 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--status-danger-bg)",
            borderColor: "var(--status-danger-border)",
            color: "var(--status-danger-text)",
          }}
        >
          {previewError}
        </div>
      )}

      {previewData && (
        <div className="sci-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Frame-0 Dataset Preview · {previewData.metadata.source_name}
              </h4>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                Rendered directly from Frame 0 on disk prior to running full tracking/segmentation across the stack.
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => onLoadCatalog(previewData.dataset_id, maxFrames ? Number(maxFrames) : undefined)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 transition"
              style={{ backgroundColor: "var(--accent-primary)" }}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Analyze Full Dataset
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            <div
              className="rounded-lg overflow-hidden border flex items-center justify-center p-2"
              style={{ backgroundColor: "var(--bg-viewer)", borderColor: "var(--border-subtle)" }}
            >
              <img
                src={previewData.preview_image_b64}
                alt={`Preview of ${previewData.metadata.source_name}`}
                className="max-h-64 object-contain"
              />
            </div>
            <dl className="md:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs sci-panel-muted p-4">
              <div>
                <dt style={{ color: "var(--text-muted)" }}>Modality</dt>
                <dd className="font-medium mt-0.5">{previewData.metadata.modality}</dd>
              </div>
              <div>
                <dt style={{ color: "var(--text-muted)" }}>Shape (T × C × H × W)</dt>
                <dd className="font-mono mt-0.5">
                  {previewData.metadata.num_frames}×{previewData.metadata.num_channels}×{previewData.metadata.height}×{previewData.metadata.width}
                </dd>
              </div>
              <div>
                <dt style={{ color: "var(--text-muted)" }}>Dtype &amp; Range</dt>
                <dd className="font-mono mt-0.5">
                  {previewData.metadata.dtype} [{previewData.metadata.intensity_min.toFixed(0)}, {previewData.metadata.intensity_max.toFixed(0)}]
                </dd>
              </div>
              <div>
                <dt style={{ color: "var(--text-muted)" }}>Ground Truth Masks</dt>
                <dd className="mt-0.5">{previewData.metadata.has_ground_truth_masks ? "Available" : "None"}</dd>
              </div>
              <div>
                <dt style={{ color: "var(--text-muted)" }}>Ground Truth Tracks</dt>
                <dd className="mt-0.5">{previewData.metadata.has_ground_truth_tracks ? "Available" : "None"}</dd>
              </div>
              <div>
                <dt style={{ color: "var(--text-muted)" }}>License</dt>
                <dd className="mt-0.5">{previewData.metadata.license_info}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Custom Upload + Active Dataset Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleUploadSubmit} className="sci-panel p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <FileUp className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
              Upload Custom Microscopy Data
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Supports single TIFF, multi-page TIFF stacks, PNG, JPEG, or multi-file time-lapse sequences.
            </p>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              borderColor: "var(--border-strong)",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".tif,.tiff,.png,.jpg,.jpeg"
              onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
              className="hidden"
            />
            <FileUp className="h-7 w-7 mx-auto mb-2" style={{ color: "var(--accent-primary)" }} />
            <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              {selectedFiles.length > 0
                ? `${selectedFiles.length} file(s) selected: ${selectedFiles.map((f) => f.name).slice(0, 3).join(", ")}`
                : "Click to select .tif / .tiff / .png / .jpg files"}
            </p>
            <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
              Multi-file uploads are naturally sorted into a time-lapse sequence
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Modality Label</label>
              <input
                type="text"
                value={modality}
                onChange={(e) => setModality(e.target.value)}
                className="sci-input w-full px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Pixel Size (µm)</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                placeholder="e.g. 0.240"
                value={pixelSizeUm}
                onChange={(e) => setPixelSizeUm(e.target.value)}
                className="sci-input w-full px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block mb-1" style={{ color: "var(--text-secondary)" }}>Frame Interval (s)</label>
              <input
                type="number"
                step="0.1"
                min="0.001"
                placeholder="e.g. 5.0"
                value={frameIntervalS}
                onChange={(e) => setFrameIntervalS(e.target.value)}
                className="sci-input w-full px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={selectedFiles.length === 0 || loading}
            className="w-full rounded-lg py-2 text-xs font-semibold text-white disabled:opacity-40 transition"
            style={{ backgroundColor: "var(--accent-primary)" }}
          >
            {loading ? "Ingesting & Analyzing..." : "Ingest & Run Pipeline"}
          </button>
        </form>

        <div className="sci-panel p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <CheckCircle2 className="h-4 w-4" style={{ color: "var(--accent-primary)" }} />
            Active Dataset Metadata &amp; Axis Provenance
          </h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <dt style={{ color: "var(--text-muted)" }}>Source Name</dt>
            <dd className="font-medium" style={{ color: "var(--text-primary)" }}>{metadata.source_name}</dd>
            <dt style={{ color: "var(--text-muted)" }}>Modality</dt>
            <dd style={{ color: "var(--text-secondary)" }}>{metadata.modality}</dd>
            <dt style={{ color: "var(--text-muted)" }}>Dimensions (T × C × H × W)</dt>
            <dd className="font-mono" style={{ color: "var(--accent-text)" }}>
              {metadata.num_frames} × {metadata.num_channels} × {metadata.height} × {metadata.width}
            </dd>
            <dt style={{ color: "var(--text-muted)" }}>Pixel Dtype</dt>
            <dd className="font-mono">{metadata.dtype}</dd>
            <dt style={{ color: "var(--text-muted)" }}>Intensity Range [min, max]</dt>
            <dd className="font-mono">
              [{metadata.intensity_min.toFixed(1)}, {metadata.intensity_max.toFixed(1)}] (mean {metadata.intensity_mean.toFixed(1)})
            </dd>
            <dt style={{ color: "var(--text-muted)" }}>Axis Interpretation</dt>
            <dd style={{ color: "var(--text-secondary)" }}>{metadata.axis_interpretation}</dd>
            <dt style={{ color: "var(--text-muted)" }}>Calibration</dt>
            <dd className="font-mono" style={{ color: "var(--text-secondary)" }}>
              {metadata.pixel_size_um ? `${metadata.pixel_size_um} µm/px` : "Uncalibrated (px)"} ·{" "}
              {metadata.frame_interval_s ? `${metadata.frame_interval_s} s/frame` : "Uncalibrated (frames)"}
            </dd>
            <dt style={{ color: "var(--text-muted)" }}>License</dt>
            <dd style={{ color: "var(--text-secondary)" }}>{metadata.license_info}</dd>
          </dl>
          {metadata.warnings.length > 0 && (
            <div
              className="rounded-lg border p-3 text-xs space-y-1"
              style={{
                backgroundColor: "var(--status-warning-bg)",
                borderColor: "var(--status-warning-border)",
                color: "var(--status-warning-text)",
              }}
            >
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
