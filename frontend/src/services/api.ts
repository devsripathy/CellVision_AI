import type {
  AnalysisSessionData,
  DatasetCatalogItem,
  DetectionRecord,
  FrameVisuals,
  PreprocessingConfig,
  SegmentationConfig,
  TrackingConfig,
  ValidationBenchmarkResult,
} from "../types/cellvision";

const API_BASE = "/api/v1";

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        msg = typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function fetchDatasetCatalog(): Promise<DatasetCatalogItem[]> {
  const res = await fetch(`${API_BASE}/datasets`);
  const data = await parseJson<{ datasets: DatasetCatalogItem[] }>(res);
  return data.datasets;
}

export async function previewCatalogDataset(
  datasetId: string
): Promise<import("../types/cellvision").DatasetPreviewResponse> {
  const res = await fetch(`${API_BASE}/datasets/${datasetId}/preview`);
  return parseJson<import("../types/cellvision").DatasetPreviewResponse>(res);
}

export async function loadCatalogDataset(
  datasetId: string,
  maxFrames?: number
): Promise<AnalysisSessionData> {
  const res = await fetch(`${API_BASE}/datasets/load`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dataset_id: datasetId, max_frames: maxFrames ?? null }),
  });
  return parseJson<AnalysisSessionData>(res);
}

export async function uploadMicroscopyFiles(
  files: File[],
  options: {
    sourceName?: string;
    modality?: string;
    pixelSizeUm?: number | null;
    frameIntervalS?: number | null;
  }
): Promise<AnalysisSessionData> {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  if (options.sourceName) form.append("source_name", options.sourceName);
  if (options.modality) form.append("modality", options.modality);
  if (options.pixelSizeUm && options.pixelSizeUm > 0) {
    form.append("pixel_size_um", String(options.pixelSizeUm));
  }
  if (options.frameIntervalS && options.frameIntervalS > 0) {
    form.append("frame_interval_s", String(options.frameIntervalS));
  }

  const res = await fetch(`${API_BASE}/datasets/upload`, {
    method: "POST",
    body: form,
  });
  return parseJson<AnalysisSessionData>(res);
}

export async function runPipeline(
  sessionId: string,
  config: {
    preprocessing: PreprocessingConfig;
    segmentation: SegmentationConfig;
    tracking: TrackingConfig;
  }
): Promise<AnalysisSessionData> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  return parseJson<AnalysisSessionData>(res);
}

export async function fetchFrameVisuals(
  sessionId: string,
  frameIndex: number,
  colormap: "gray" | "green" | "viridis" = "gray",
  tailLength = 15
): Promise<FrameVisuals> {
  const res = await fetch(
    `${API_BASE}/sessions/${sessionId}/frames/${frameIndex}?colormap=${colormap}&tail_length=${tailLength}`
  );
  return parseJson<FrameVisuals>(res);
}

export async function fetchDetections(
  sessionId: string,
  frame?: number
): Promise<{ total: number; detections: DetectionRecord[] }> {
  const qs = frame !== undefined ? `?frame=${frame}&limit=2000` : "?limit=2000";
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/detections${qs}`);
  return parseJson<{ total: number; detections: DetectionRecord[] }>(res);
}

export async function runValidationBenchmark(
  sessionId: string,
  methods: ("otsu" | "adaptive" | "watershed")[] = ["otsu", "adaptive", "watershed"]
): Promise<ValidationBenchmarkResult> {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ methods }),
  });
  return parseJson<ValidationBenchmarkResult>(res);
}

export async function fetchSavedBenchmarks(): Promise<{
  available: boolean;
  benchmarks: ValidationBenchmarkResult[];
}> {
  const res = await fetch(`${API_BASE}/benchmarks/saved`);
  return parseJson<{ available: boolean; benchmarks: ValidationBenchmarkResult[] }>(res);
}

export function getExportUrl(
  sessionId: string,
  kind: "detections.csv" | "tracks.csv" | "track_summaries.csv" | "report.json"
): string {
  return `${API_BASE}/sessions/${sessionId}/export/${kind}`;
}

export async function fetchCTCAvailable() {
  const res = await fetch(`${API_BASE}/ctc/available`);
  return parseJson<import("../types/cellvision").CTCAvailableResponse>(res);
}

export async function verifyCTCFrame(payload: {
  dataset_name: string;
  sequence: string;
  frame_index: number;
  annotation_tier: "GT" | "ST";
  method: "otsu" | "adaptive" | "watershed";
}) {
  const res = await fetch(`${API_BASE}/ctc/verify-frame`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<import("../types/cellvision").CTCFrameVerificationResult>(res);
}

export async function runCTCOfficialEval(payload: {
  dataset_name: string;
  sequence: string;
  method: "otsu" | "adaptive" | "watershed";
}) {
  const res = await fetch(`${API_BASE}/ctc/official-evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<import("../types/cellvision").CTCOfficialEvaluationResult>(res);
}

export function getCTCVerificationExportUrl(verificationId: string): string {
  return `${API_BASE}/ctc/export/${verificationId}`;
}

