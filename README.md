# CellVision AI — Computational Microscopy & Cellular Image Analysis Platform

> **Educational & Computational Research Prototype** developed as an independent undergraduate Information Technology research portfolio project aligned with computational live-cell fluorescence imaging and bioimage informatics.

---

## 1. Research Motivation & Question

Quantitative optical microscopy—spanning confocal, spinning-disk super-resolution, and single-molecule fluorescence imaging—produces multi-frame spatiotemporal datasets whose manual analysis is slow and subject to observer bias. Computational bioimage pipelines automate object localization, morphological quantification, and trajectory reconstruction while preserving mathematical transparency.

**Research Question:**
> *"Can computational image-processing and computer-vision techniques automatically identify, track and quantify fluorescent structures in time-lapse microscopy images?"*

### Project Objectives
1. Implement a modular, UI-independent Python computational microscopy pipeline (Modules A–F) supporting TIFF/multi-page TIFF/PNG/JPEG/time-lapse stacks.
2. Separate visual contrast enhancement from raw photometric measurements so mean/max/integrated fluorescence intensities remain faithful to raw pixel values.
3. Compare classical segmentation baselines (Global Otsu, Local Adaptive, Intensity-Guided Watershed) quantitatively against public Cell Tracking Challenge (CTC) and synthetic ground truth.
4. Track objects across frames with Trackpy (Crocker-Grier) and Hungarian nearest-neighbor linking, bridging transient disappearances without inventing synthetic coordinates.
5. Deliver an interactive FastAPI + React + TypeScript research workbench with real-time pan/zoom inspection, Recharts dynamics plots, and reproducible CSV/JSON export.

---

## 2. System Architecture

```
+-----------------------------------------------------------------------------+
|            Scientific Workbench (React + TS · Light/Dark · Guided/Adv)      |
|  A. Workspace : Overview · Dataset Explorer (Frame-0 Preview) · Image Viewer|
|  B. Analysis  : Preprocessing · 4-Panel Segmentation · Detection · Tracking |
|                 Quantitative Analysis (6 Plots + Data Inspector)            |
|  C. Research  : Validation (CTC TP/FP/FN + py-ctcmetrics) · Benchmarks      |
|                 Export Results · Methodology & Learning Resources           |
+--------------------------------------+--------------------------------------+
                                       | REST JSON + Base64 PNG + CSV/JSON/ZIP
                                       v
+-----------------------------------------------------------------------------+
|                         FastAPI Transport Layer (/api/v1)                   |
|  Dataset Preview · Session Lifecycle · Frame Rendering · CTC Audit · Export |
+--------------------------------------+--------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|                Pure Scientific Computation Services (Python)                |
|  [A] ingestion.py     -> Canonical (T,C,Y,X), TIFF/LZW/PNG/JPEG validation  |
|  [B] preprocessing.py -> Top-Hat, Rolling-Ball, Gaussian, Median, NLM, SNR  |
|  [C] segmentation.py  -> Otsu, Local Adaptive, Intensity-Guided Watershed   |
|  [D] detection.py     -> regionprops on raw_gray (area, bbox, shape, ADU)   |
|  [E] tracking.py      -> Trackpy Crocker-Grier & Hungarian linear assignment|
|  [F] analysis.py      -> Time series, histograms, Ensemble MSD(dt)          |
|  [V] validation.py    -> IoU, Dice, Precision, Recall, Object F1, MOTA      |
+-----------------------------------------------------------------------------+
```

---

## 3. Technology Stack

- **Scientific Computing & Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic v2, NumPy, Pandas, SciPy, scikit-image, OpenCV (`opencv-python-headless`), `tifffile` + `imagecodecs`, Trackpy, Matplotlib, Pytest.
- **Frontend Workbench:** React 18, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons, Vitest + React Testing Library.

---

## 4. Datasets & Licensing

CellVision AI strictly separates **synthetic benchmarks**, **publicly archived microscopy benchmarks**, and **user-supplied experimental images**.

| Dataset | Type | Modality | Dimensions | Ground Truth | Licence / Handling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CellVision Synthetic Benchmark** (`datasets/synthetic_sample/`) | Synthetic | Simulated 16-bit fluorescence (PSF + Poisson-Gaussian noise + photobleaching) | `256×256`, 20 frames | Exact analytical masks & trajectories | MIT License (generated via `scripts/generate_synthetic_dataset.py`) |
| **CTC `Fluo-N2DH-GOWT1`** (Seq 01) | Public Real | Confocal GFP mouse stem cells (Leica TCS SP5, 63×/1.4 oil, `0.240 µm/px`, `5 min/frame`) | `1024×1024`, 92 frames (30 benchmarked) | CTC Silver SEG + TRA | CTC Terms of Use (downloaded locally via script; **not** mirrored to GitHub) |
| **CTC `Fluo-N2DH-SIM+`** (Seq 01) | Public Simulated | Simulated Hoechst HL60 nuclei (MitoGen, 40×/1.3, `0.125 µm/px`, `29 min/frame`) | `628×690`, 65 frames (30 benchmarked) | Exact CTC SEG + TRA | CTC Terms of Use (downloaded locally via script; **not** mirrored to GitHub) |
| **BBBC039v1** (optional) | Public Real | Widefield Hoechst U2OS nuclei | `520×696`, 200 FOVs | Manual instance masks | CC0 1.0 Public Domain |

See [`datasets/README.md`](datasets/README.md) and [`docs/DATASETS.md`](docs/DATASETS.md) for full citations and download details.

---

## 5. Installation & Running Instructions

### Prerequisites
- Python 3.11+ (`python --version`)
- Node.js 20+ & npm (`node --version`)

### Step 1: Clone & Install Backend
```powershell
git clone https://github.com/devsripathy/CellVision_AI.git
cd CellVision_AI
python -m venv backend\.venv
.\backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
```

### Step 2: Install Frontend
```powershell
cd frontend
npm install
cd ..
```

### Step 3: (Optional) Download Public CTC Datasets Locally
```powershell
.\backend\.venv\Scripts\python.exe scripts\download_datasets.py --dataset gowt1
.\backend\.venv\Scripts\python.exe scripts\download_datasets.py --dataset sim
```

### Step 4: Run Automated Tests & Benchmarks
```powershell
# Backend unit, hand-calculated mask, & API tests (29 tests)
.\backend\.venv\Scripts\python.exe -m pytest backend\tests

# Frontend component tests & production build
cd frontend && npm test && npm run build && cd ..

# Reproducible multi-dataset benchmark (custom binary/MOTA metrics)
.\backend\.venv\Scripts\python.exe scripts\run_benchmarks.py

# Independently verifiable CTC frame audit + official py-ctcmetrics (DET, SEG, TRA)
.\backend\.venv\Scripts\python.exe scripts\verify_ctc_segmentation.py
```

### Step 5: Launch the Full Application
Terminal 1 (FastAPI Backend on `http://127.0.0.1:8000`):
```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```
Terminal 2 (React Frontend on `http://localhost:5173`):
```powershell
cd frontend
npm run dev
```

---

## 6. Actual Benchmark Results

### A. Custom Binary & Instance Benchmarks (30-frame prefix evaluation)
Measured on CPU using [`scripts/run_benchmarks.py`](scripts/run_benchmarks.py) (full tables in [`results/benchmark_summary.csv`](results/benchmark_summary.csv) and [`docs/EXPERIMENTS.md`](docs/EXPERIMENTS.md)):

| Dataset | Method | Runtime (ms) | IoU | Dice | Precision / Recall | Object F1 | MOTA | Track Completeness |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Synthetic Benchmark (`20f, 256×256`) | `otsu` | 954.6 | 0.9057 | 0.9505 | 0.977 / 0.926 | 0.9094 | 0.8739 | 0.8750 |
| Synthetic Benchmark (`20f, 256×256`) | `adaptive` | 904.2 | 0.8996 | 0.9472 | 0.916 / 0.981 | 0.9135 | 0.8739 | 0.8750 |
| Synthetic Benchmark (`20f, 256×256`) | `watershed` | 1038.1 | 0.9057 | 0.9505 | 0.977 / 0.926 | 0.9118 | 0.8782 | 0.8792 |
| CTC `Fluo-N2DH-SIM+` (`30f, 628×690`) | `otsu` | 7345.6 | 0.7173 | 0.8354 | 0.983 / 0.726 | 0.9258 | 0.9309 | 0.9665 |
| CTC `Fluo-N2DH-SIM+` (`30f, 628×690`) | `adaptive` | 8339.3 | 0.6671 | 0.8003 | 0.973 / 0.680 | 0.7546 | 0.7890 | 0.9702 |
| CTC `Fluo-N2DH-SIM+` (`30f, 628×690`) | `watershed` | 9380.9 | 0.7170 | 0.8352 | 0.983 / 0.726 | 0.8624 | 0.8852 | 0.9538 |
| CTC `Fluo-N2DH-GOWT1` (`30f, 1024×1024`) | `otsu` | 12132.9 | 0.5746 | 0.7298 | 0.993 / 0.577 | 0.7145 | 0.6352 | 0.6612 |
| CTC `Fluo-N2DH-GOWT1` (`30f, 1024×1024`) | `adaptive` | 15382.3 | 0.7215 | 0.8382 | 0.985 / 0.729 | 0.8142 | 0.6795 | 0.8893 |
| CTC `Fluo-N2DH-GOWT1` (`30f, 1024×1024`) | `watershed` | 18907.4 | 0.5744 | 0.7297 | 0.993 / 0.577 | 0.6269 | 0.3963 | 0.5948 |

### B. Official Cell Tracking Challenge Metrics (`py-ctcmetrics`, Full Sequences)
Computed via `CellTrackingChallenge/py-ctcmetrics` (`ctc_metrics.evaluate_sequence` against `01_GT`) using [`scripts/verify_ctc_segmentation.py`](scripts/verify_ctc_segmentation.py) (saved in [`results/ctc_official_evaluation.csv`](results/ctc_official_evaluation.csv)):

| Dataset (Full Sequence) | Method | Official DET | Official SEG | Official TRA | OP_CSB | OP_CTB |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| `Fluo-N2DH-SIM+` Seq 01 (`65` frames) | `otsu` | 0.8906 | 0.6939 | 0.8862 | 0.7923 | 0.7901 |
| `Fluo-N2DH-SIM+` Seq 01 (`65` frames) | `adaptive` | 0.8326 | 0.6312 | 0.8314 | 0.7319 | 0.7313 |
| `Fluo-N2DH-SIM+` Seq 01 (`65` frames) | `watershed` | 0.8652 | 0.6800 | 0.8625 | 0.7726 | 0.7712 |
| `Fluo-N2DH-GOWT1` Seq 01 (`92` frames) | `otsu` | 0.6855 | 0.4017 | 0.6857 | 0.5436 | 0.5437 |
| `Fluo-N2DH-GOWT1` Seq 01 (`92` frames) | `adaptive` | 0.8614 | 0.5006 | 0.8637 | 0.6810 | 0.6821 |
| `Fluo-N2DH-GOWT1` Seq 01 (`92` frames) | `watershed` | 0.6647 | 0.3800 | 0.6654 | 0.5224 | 0.5227 |

![Benchmark Comparison](results/benchmark_comparison.png)

---

## 7. Workbench Screenshots

| Overview (Light Workbench Theme) | Overview (Dark Theme Toggle) |
| :---: | :---: |
| ![Overview Light](docs/screenshots/01_overview.png) | ![Overview Dark](docs/screenshots/01b_overview_dark.png) |
| **Dataset Explorer & Frame-0 Preview** | **Synchronized Preprocessing Playground** |
| ![Dataset Explorer](docs/screenshots/02_dataset_explorer.png) | ![Preprocessing](docs/screenshots/03_preprocessing.png) |
| **4-Panel Segmentation Playground** | **Object Detection & Bounding-Box Highlight** |
| ![Segmentation](docs/screenshots/04_segmentation.png) | ![Object Detection](docs/screenshots/05_object_detection.png) |
| **Interactive Trajectory Highlighting** | **Quantitative Analysis (6 Calibrated Plots)** |
| ![Tracking](docs/screenshots/06_tracking.png) | ![Quantitative Analysis](docs/screenshots/07_quantitative_analysis.png) |
| **Independent CTC Frame Audit (TP / FP / FN & Official Metrics)** | |
| ![CTC Validation Audit](docs/screenshots/08_ctc_validation.png) | |

---

## 8. Limitations & Future Directions

- **Limitations:** Classical thresholding degrades under extreme photobleaching or heterogeneous sub-nuclear structures; Watershed can over-split large textured nuclei (`Fluo-N2DH-GOWT1`); tracking uses 1-to-1 linking without mitosis lineage trees; 3D `(Z, Y, X)` segmentation is out of scope. See [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md).
- **Future Directions:** Integrating StarDist/Cellpose deep-learning segmentation plugins, lineage-aware tracking for mitotic division events, Richardson-Lucy PSF deconvolution, and GPU-accelerated Zarr stack streaming.
- **Disclaimer:** This software is an educational computational research prototype, **not** a validated medical or clinical diagnostic tool, and does not claim to replicate proprietary laboratory methods.

---

## 9. References & Documentation

- Maška, M. et al. *Nature Methods* 20, 1010–1020 (2023). `doi:10.1038/s41592-023-01879-y`
- Ulman, V. et al. *Nature Methods* 14, 1141–1152 (2017). `doi:10.1038/nmeth.4473`
- Bártová, E. et al. *PLoS ONE* (2011). `doi:10.1371/journal.pone.0027281`
- Svoboda, D. & Ulman, V. *IEEE Trans. Med. Imaging* 36(1), 310–321 (2017). `doi:10.1109/TMI.2016.2606545`
- Ljosa, V. et al. *Nature Methods* 9, 637 (2012). `doi:10.1038/nmeth.2083`
- Crocker, J. C. & Grier, D. G. *J. Colloid Interface Sci.* 179(1), 298–310 (1996) (`trackpy`)
- Van der Walt, S. et al. *PeerJ* 2, e453 (2014) (`scikit-image`)

Detailed docs: [`ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`RESEARCH_METHODOLOGY.md`](docs/RESEARCH_METHODOLOGY.md) · [`DATASETS.md`](docs/DATASETS.md) · [`EXPERIMENTS.md`](docs/EXPERIMENTS.md) · [`LIMITATIONS.md`](docs/LIMITATIONS.md) · [`USER_GUIDE.md`](docs/USER_GUIDE.md)