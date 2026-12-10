# Architecture — CellVision AI

## Design Philosophy
CellVision AI enforces strict separation between **pure scientific computation** (`backend/app/services/`), **HTTP transport** (`backend/app/api/`), and **interactive visualization** (`frontend/src/`). All image ingestion, background subtraction, segmentation, photometry, tracking, and validation logic can be invoked headlessly via Python or `pytest` without a web browser or FastAPI server.

## System Architecture

```
+-------------------------------------------------------------------------+
|                    React + TypeScript + Tailwind UI                     |
|  Overview | Explorer | Raw | Preproc | Seg | Table | Track | Plots | QA |
+------------------------------------+------------------------------------+
                                     | REST JSON + Base64 PNG + CSV Export
                                     v
+-------------------------------------------------------------------------+
|                         FastAPI API Layer (/api/v1)                     |
|  routes.py (Upload validation, Session lifecycle, Exports, Benchmarks)  |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                   Pure Scientific Services (Python)                     |
|  [A] ingestion.py     -> Canonical (T, C, Y, X) + Axis & Dtype Audit    |
|  [B] preprocessing.py -> Top-Hat / Rolling-Ball / Gaussian / CLAHE      |
|  [C] segmentation.py  -> Otsu / Adaptive / Intensity-Guided Watershed   |
|  [D] detection.py     -> regionprops on raw_gray (Photometry + Shape)   |
|  [E] tracking.py      -> Trackpy Crocker-Grier & Hungarian Assignment   |
|  [F] analysis.py      -> Time Series, Histograms, Ensemble MSD(dt)      |
|  [V] validation.py    -> IoU, Dice, Object F1, MOTA, Baseline Compare   |
+-------------------------------------------------------------------------+
```

## Key Architectural Invariants
1. **Photometric Fidelity:** `detection.py` measures `mean_intensity`, `max_intensity`, and `integrated_intensity` strictly against `raw_gray` (the un-stretched single-channel intensity frame), never against percentile-stretched or CLAHE-equalized display buffers.
2. **Explicit Axis Handling:** `ingestion.py` canonicalizes every upload into `(T, C, Y, X)` while inspecting ImageJ/OME TIFF axis metadata (`axes` string) and emitting explicit provenance notes whenever axis order is inferred.
3. **Non-Fabrication on Missing Detections:** `tracking.py` bridges transient disappearances up to `memory_frames` without inserting interpolated coordinates; `observed_frames` vs `span_frames` and `after_gap` flags remain explicit.
4. **Honest Calibration Units:** Measurements default to `pixels` and `frames` unless `pixel_size_um` and `frame_interval_s` are explicitly supplied.
