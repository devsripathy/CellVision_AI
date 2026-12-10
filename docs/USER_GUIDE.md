# User Guide — CellVision AI

## Quick Start

### 1. Start the Backend (FastAPI)
```powershell
cd "c:\Users\snipe\OneDrive\Documents\Sripathy\CELLVISION AI"
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```
API documentation is served at `http://127.0.0.1:8000/docs`.

### 2. Start the Frontend (React + Vite)
```powershell
cd "c:\Users\snipe\OneDrive\Documents\Sripathy\CELLVISION AI\frontend"
npm run dev
```
Open `http://localhost:5173` in your browser.

## Dashboard Walkthrough (9 Sections)
1. **Overview:** Displays the research question, active session ID, runtime, unit badges (`pixels/frames` vs calibrated `µm/s`), and clickable pipeline stages.
2. **Dataset Explorer:** Load the built-in Synthetic Benchmark, load locally downloaded CTC (`Fluo-N2DH-GOWT1`, `Fluo-N2DH-SIM+`) or BBBC039 datasets, or upload custom TIFF, multi-page TIFF, PNG, JPEG, or multi-file image sequences with optional pixel/time calibration.
3. **Original Image Viewer:** Inspect raw frames across time using the scrubber/play controls, switch pseudocolor LUT (`gray`, `green`, `viridis`), zoom/pan with mouse wheel & drag, and examine the raw intensity histogram.
4. **Preprocessing Comparison:** Tune background subtraction (`tophat`, `gaussian`, `rolling_ball`), Gaussian $\sigma$, median radius, normalization, and CLAHE, then compare Original vs Preprocessed frames side by side with synchronized zoom/pan.
5. **Segmentation Visualisation:** Switch between Global Otsu, Local Adaptive, and Intensity-Guided Watershed; inspect colored instance overlays alongside binary masks.
6. **Object Detection Table:** Filter detected objects by current frame or all frames, search by Object ID, inspect geometric/photometric descriptors, and export `detections.csv`.
7. **Tracking Visualisation:** Configure Trackpy or Hungarian Nearest-Neighbor linking (`search_range_px`, `memory_frames`, `min_track_length`), inspect trajectory tails, and review observed vs missing frame counts.
8. **Movement Analysis:** Explore Recharts plots for Object Count Over Time, Mean Fluorescence Intensity Over Time, Step Displacement Distribution, Velocity Distribution, 2D Spatial Trajectories, and Ensemble MSD($\Delta t$).
9. **Validation & Export Centre:** Run the **Independently Verifiable CTC Segmentation Audit** (inspecting exact microscopy frame vs GT/ST mask mapping, pre-metric dimension/label/coverage checks, 4-panel labeled TP/FP/FN overlay, and ZIP bundle export), compute **Official `py-ctcmetrics` (`DET`, `SEG`, `TRA`, `OP_CSB`, `OP_CTB`)** scores against `01_GT`, run live custom baseline comparisons, and download CSV/JSON outputs.

## Independently Verifiable CTC Validation (CLI)
```powershell
.\backend\.venv\Scripts\python.exe scripts\verify_ctc_segmentation.py
```
Outputs separate original/GT/predicted TIFFs, labeled PNGs, TP/FP/FN overlays, validation panels, and `results/ctc_official_evaluation.csv`.

