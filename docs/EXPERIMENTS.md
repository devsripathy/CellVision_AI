# Experiments & Benchmark Validation — CellVision AI

All results below were generated reproducibly by running:
```powershell
.\backend\.venv\Scripts\python.exe scripts\run_benchmarks.py
```
Artifacts are saved in [`results/benchmark_results.json`](../results/benchmark_results.json), [`results/benchmark_summary.csv`](../results/benchmark_summary.csv), and [`results/benchmark_comparison.png`](../results/benchmark_comparison.png).

## 1. Empirical Baseline Comparison

### A. CellVision Synthetic Fluorescence Benchmark (`20 frames`, `256 × 256`, `uint16`)
*Parameters:* `background_method="tophat"`, `background_radius=25`, `gaussian_sigma=1.0`, `min_object_area=20`, `watershed_min_distance=8`, `search_range_px=25.0`, `memory_frames=2`.

| Method | Runtime (ms) | Detections | Tracks | IoU | Dice | Precision | Recall | Object F1 | MOTA | Track Completeness |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `otsu` | 954.62 | 208 | 11 | 0.9057 | 0.9505 | 0.9766 | 0.9258 | 0.9094 | 0.8739 | 0.8750 |
| `adaptive` | 904.22 | 208 | 11 | 0.8996 | 0.9472 | 0.9158 | 0.9808 | 0.9135 | 0.8739 | 0.8750 |
| `watershed` | 1038.12 | 209 | 11 | 0.9057 | 0.9505 | 0.9766 | 0.9258 | 0.9118 | 0.8782 | 0.8792 |

### B. Cell Tracking Challenge `Fluo-N2DH-SIM+` (`Seq 01`, `30 frames`, `628 × 690`, `uint16`) — *Simulated HL60 Hoechst Nuclei*
*Parameters:* `background_method="tophat"`, `background_radius=40`, `gaussian_sigma=1.2`, `threshold_scale=0.85`, `adaptive_block_size=75`, `adaptive_offset=-0.01`, `min_object_area=120`, `watershed_min_distance=18`, `search_range_px=35.0`, `memory_frames=2`.

| Method | Runtime (ms) | Detections | Tracks | IoU | Dice | Precision | Recall | Object F1 | MOTA | Track Completeness |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `otsu` | 7345.56 | 1103 | 50 | 0.7173 | 0.8354 | 0.9830 | 0.7263 | 0.9258 | 0.9309 | 0.9665 |
| `adaptive` | 8339.28 | 1262 | 59 | 0.6671 | 0.8003 | 0.9729 | 0.6798 | 0.7546 | 0.7890 | 0.9702 |
| `watershed` | 9380.88 | 1161 | 52 | 0.7170 | 0.8352 | 0.9832 | 0.7259 | 0.8624 | 0.8852 | 0.9538 |

### C. Cell Tracking Challenge `Fluo-N2DH-GOWT1` (`Seq 01`, `30 frames`, `1024 × 1024`, `uint8`) — *Real Confocal GFP Mouse Stem Cells*
*Parameters:* `background_method="tophat"`, `background_radius=55`, `gaussian_sigma=1.5`, `threshold_scale=0.65`, `adaptive_block_size=85`, `adaptive_offset=-0.015`, `min_object_area=180`, `watershed_min_distance=20`, `search_range_px=40.0`, `memory_frames=2`.

| Method | Runtime (ms) | Detections | Tracks | IoU | Dice | Precision | Recall | Object F1 | MOTA | Track Completeness |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `otsu` | 12132.89 | 487 | 24 | 0.5746 | 0.7298 | 0.9926 | 0.5770 | 0.7145 | 0.6352 | 0.6612 |
| `adaptive` | 15382.34 | 763 | 30 | 0.7215 | 0.8382 | 0.9853 | 0.7294 | 0.8142 | 0.6795 | 0.8893 |
| `watershed` | 18907.42 | 599 | 40 | 0.5744 | 0.7297 | 0.9926 | 0.5769 | 0.6269 | 0.3963 | 0.5948 |

## 2. Scientific Findings & Error Analysis
1. **Global vs. Local Thresholding Under Heterogeneous Expression:** In real confocal GFP-GOWT1 stem cells (`Fluo-N2DH-GOWT1`), nuclear intensity spans a wide dynamic range across interphase and mitotic cells. Global Otsu thresholding misses dimmer nuclei (`Recall = 0.5770`), whereas Local Adaptive thresholding (`block_size = 85`) increases IoU from `0.5746` to `0.7215`, Object F1 from `0.7145` to `0.8142`, and Track Completeness from `0.6612` to `0.8893`.
2. **Watershed Sensitivity to Sub-Nuclear Heterochromatin:** On `Fluo-N2DH-SIM+` and synthetic blobs with smooth unimodal intensity profiles, Watershed maintains high tracking accuracy (`MOTA = 0.8852` and `0.8782`). On real `Fluo-N2DH-GOWT1` nuclei, bright intra-nuclear foci cause intensity-guided `peak_local_max` (`min_distance=20`) to over-split large `~65 px` nuclei into multiple fragments, reducing MOTA (`0.3963`).
3. **Computational Scaling:** Full 30-frame 1024×1024 segmentation + tracking + evaluation executes in ~12–19 seconds on CPU (~0.4–0.6 s/frame) after 2x-downsampled morphological top-hat optimization.

![Benchmark Comparison](../results/benchmark_comparison.png)

---

## 3. Independently Verifiable Single-Frame CTC Segmentation Audit
Reproducible command:
```powershell
.\backend\.venv\Scripts\python.exe scripts\verify_ctc_segmentation.py
```
Each audit validates spatial dimensions, dtypes, non-negative foreground labels, frame-filename parity (`tNNN.tif` ↔ `man_segNNN.tif`), and annotation coverage before computing metrics directly from the binary masks. Outputs are written to `results/ctc_verification/<case>/` (separate `original_image.tif`, `ground_truth_mask.tif`, `predicted_mask.tif`, labeled PNGs, `overlay_tp_fp_fn.png`, `validation_panel.png`, `validation_metrics.json`, `validation_metrics.csv`).

| Audit Case | Input Frame | Ground-Truth File | GT Tier | Method | GT / Pred Instances | TP (px) | FP (px) | FN (px) | IoU | Dice | Precision | Recall | Coverage Note |
| :--- | :--- | :--- | :--- | :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| `sim_seq01_f000_otsu_GT` | `Fluo-N2DH-SIM+/01/t000.tif` | `01_GT/SEG/man_seg000.tif` | Exhaustive Gold | `otsu` | 30 / 30 | 52,569 | 418 | 15,884 | 0.7633 | 0.8658 | 0.9921 | 0.7680 | Complete |
| `sim_seq01_f000_watershed_GT` | `Fluo-N2DH-SIM+/01/t000.tif` | `01_GT/SEG/man_seg000.tif` | Exhaustive Gold | `watershed` | 30 / 33 | 52,569 | 418 | 15,884 | 0.7633 | 0.8658 | 0.9921 | 0.7680 | Complete |
| `gowt1_seq01_f002_adaptive_ST` | `Fluo-N2DH-GOWT1/01/t002.tif` | `01_ST/SEG/man_seg002.tif` | Exhaustive Silver | `adaptive` | 23 / 26 | 51,751 | 94 | 19,172 | 0.7287 | 0.8431 | 0.9982 | 0.7297 | Complete |
| `gowt1_seq01_f002_otsu_GT_sparse` | `Fluo-N2DH-GOWT1/01/t002.tif` | `01_GT/SEG/man_seg002.tif` | Sparse Gold | `otsu` | 2 / 16 | 0 | 38,308 | 5,255 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | Sparse GT Alert |

> **Important Convention Finding:** `Fluo-N2DH-GOWT1/01_GT/SEG/man_seg002.tif` annotates only 2 of the cells in the field of view (`sparse_gt_warning = True`), whereas `01_ST/SEG/man_seg002.tif` provides an exhaustive 23-cell silver reference mask. Computing pixel-wise binary Precision/Dice against sparse `01_GT/SEG` penalizes unannotated cells as false positives; therefore, unbiased frame evaluation uses exhaustive `01_ST/SEG` or official CTC `SEG` (per-GT-instance Jaccard).

---

## 4. Official Cell Tracking Challenge Metrics (`py-ctcmetrics`)
Computed on full sequences (`65` frames for `Fluo-N2DH-SIM+/01`; `92` frames for `Fluo-N2DH-GOWT1/01`) using the official `CellTrackingChallenge/py-ctcmetrics` evaluator (`ctc_metrics.validate_sequence` + `ctc_metrics.evaluate_sequence` against `01_GT`). Results are stored in [`results/ctc_official_evaluation.csv`](../results/ctc_official_evaluation.csv) and [`results/ctc_official_evaluation.json`](../results/ctc_official_evaluation.json).

*These official CTC scores are distinct from the custom pixel-level binary metrics above.*

| Dataset | Seq | Frames | Method | Format Valid | Official DET | Official SEG | Official TRA | OP_CSB | OP_CTB |
| :--- | :---: | ---: | :--- | :---: | ---: | ---: | ---: | ---: | ---: |
| `Fluo-N2DH-SIM+` | `01` | 65 | `otsu` | True | 0.8906 | 0.6939 | 0.8862 | 0.7923 | 0.7901 |
| `Fluo-N2DH-SIM+` | `01` | 65 | `adaptive` | True | 0.8326 | 0.6312 | 0.8314 | 0.7319 | 0.7313 |
| `Fluo-N2DH-SIM+` | `01` | 65 | `watershed` | True | 0.8652 | 0.6800 | 0.8625 | 0.7726 | 0.7712 |
| `Fluo-N2DH-GOWT1` | `01` | 92 | `otsu` | True | 0.6855 | 0.4017 | 0.6857 | 0.5436 | 0.5437 |
| `Fluo-N2DH-GOWT1` | `01` | 92 | `adaptive` | True | 0.8614 | 0.5006 | 0.8637 | 0.6810 | 0.6821 |
| `Fluo-N2DH-GOWT1` | `01` | 92 | `watershed` | True | 0.6647 | 0.3800 | 0.6654 | 0.5224 | 0.5227 |

