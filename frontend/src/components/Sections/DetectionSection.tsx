import React, { useState } from "react";
import { Crosshair } from "lucide-react";
import type {
  AnalysisSessionData,
  DetectionRecord,
  ExperimentMode,
  FrameVisuals,
} from "../../types/cellvision";
import { PanZoomImageViewer } from "../ImageViewer/PanZoomImageViewer";
import { DetectionTable } from "../Tables/DetectionTable";
import { GuidedExplainer } from "../UI/GuidedExplainer";

interface DetectionSectionProps {
  session: AnalysisSessionData;
  frameVisuals: FrameVisuals | null;
  allDetections: DetectionRecord[];
  currentFrame: number;
  exportCsvUrl: string;
  mode: ExperimentMode;
  onFrameJump: (frameIndex: number) => void;
}

export const DetectionSection: React.FC<DetectionSectionProps> = ({
  session,
  frameVisuals,
  allDetections,
  currentFrame,
  exportCsvUrl,
  mode,
  onFrameJump,
}) => {
  const [selectedDetection, setSelectedDetection] = useState<DetectionRecord | null>(null);

  const handleSelect = (det: DetectionRecord) => {
    setSelectedDetection(det);
    if (det.frame !== currentFrame) {
      onFrameJump(det.frame);
    }
  };

  const { metadata } = session;
  const activeHighlight =
    selectedDetection && frameVisuals && selectedDetection.frame === frameVisuals.frame
      ? {
          objectId: selectedDetection.object_id,
          centroidX: selectedDetection.centroid_x,
          centroidY: selectedDetection.centroid_y,
          bboxMinRow: selectedDetection.bbox_min_row,
          bboxMinCol: selectedDetection.bbox_min_col,
          bboxMaxRow: selectedDetection.bbox_max_row,
          bboxMaxCol: selectedDetection.bbox_max_col,
        }
      : null;

  return (
    <div className="space-y-5">
      {mode === "guided" && (
        <GuidedExplainer
          title="Object Detection vs Tracking"
          problemSolved="Detection isolates objects independently within each single frame (spatial coordinates, area, shape, intensity) without assigning temporal identity across frames."
          algorithmLogic="After segmentation produces labeled masks, scikit-image regionprops computes area, centroid, bounding box, circularity, solidity, eccentricity, and raw intensity descriptors for every connected region."
          howToRead="Click any row in the detection table to highlight that object's exact bounding box and centroid on the microscopy canvas."
          limitations="Detection IDs (#1, #2, ...) are per-frame instance labels and reset every frame. Use the Tracking module to link objects over time."
        />
      )}

      {frameVisuals && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-1 space-y-3">
            <PanZoomImageViewer
              title={`Detected Objects · Frame #${frameVisuals.frame}`}
              subtitle={
                activeHighlight
                  ? `Highlighting Object #${activeHighlight.objectId} at (${activeHighlight.centroidX.toFixed(1)}, ${activeHighlight.centroidY.toFixed(1)})`
                  : `${frameVisuals.frame_detections.length} objects in current frame`
              }
              src={frameVisuals.segmentation_overlay_b64}
              width={metadata.width}
              height={metadata.height}
              badge={activeHighlight ? `#${activeHighlight.objectId} Selected` : "Select Row"}
              highlightObject={activeHighlight}
              canvasHeightClass="h-72 md:h-80"
            />
            {selectedDetection && (
              <div className="sci-panel p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                    <Crosshair className="h-3.5 w-3.5" style={{ color: "var(--accent-primary)" }} />
                    Selected Object #{selectedDetection.object_id} (Frame {selectedDetection.frame})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDetection(null)}
                    className="text-[11px] underline"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear
                  </button>
                </div>
                <div className="font-mono text-[11px] grid grid-cols-2 gap-1" style={{ color: "var(--text-secondary)" }}>
                  <span>Area: {selectedDetection.area_px.toFixed(1)} px²</span>
                  <span>Circ: {selectedDetection.circularity.toFixed(3)}</span>
                  <span>Mean Raw: {selectedDetection.mean_intensity.toFixed(1)}</span>
                  <span>Integ: {selectedDetection.integrated_intensity.toFixed(0)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            <DetectionTable
              detections={allDetections}
              currentFrame={currentFrame}
              exportCsvUrl={exportCsvUrl}
              selectedObject={
                selectedDetection
                  ? { frame: selectedDetection.frame, objectId: selectedDetection.object_id }
                  : null
              }
              onSelectDetection={handleSelect}
            />
          </div>
        </div>
      )}
    </div>
  );
};
