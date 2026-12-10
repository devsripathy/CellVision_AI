# Research Methodology — CellVision AI

## 1. Research Question
> *"Can computational image-processing and computer-vision techniques automatically identify, track and quantify fluorescent structures in time-lapse microscopy images?"*

## 2. Scientific Motivation
Modern live-cell optical microscopy—including confocal, spinning-disk super-resolution, and single-molecule fluorescence imaging—generates multi-frame spatiotemporal image stacks in which manual annotation of cellular structures and trajectories is infeasible and prone to observer bias. Automated computational pipelines provide reproducible extraction of spatial coordinates, morphological descriptors, fluorescence intensities, and kinematic trajectories, provided that each algorithmic transformation is mathematically transparent and quantitatively validated against ground truth.

## 3. Pipeline Formulation

### Stage A: Ingestion & Axis Validation (`ingestion.py`)
Images are decoded via `tifffile` (with `imagecodecs` for LZW/Deflate-compressed microscopy TIFFs) and `Pillow` into a 4D `(T, C, Y, X)` tensor, validating finiteness, spatial bounds, and frame-dimension consistency across sequences.

### Stage B: Preprocessing (`preprocessing.py`)
1. **Background Correction:** Uneven widefield/confocal illumination and autofluorescence are suppressed using either morphological white top-hat filtering ($I - (I \circ B)$), large-$\sigma$ Gaussian background subtraction, or rolling-ball background estimation.
2. **Noise Reduction:** Shot/read noise is attenuated via Gaussian low-pass smoothing ($\sigma$), optional median filtering for hot pixels, or edge-preserving bilateral/non-local means denoising.
3. **Quality Estimation:** Noise standard deviation $\hat{\sigma}_n$ is estimated robustly using the Median Absolute Deviation (MAD) of the discrete 2D Laplacian, enabling automated signal-to-noise ratio ($\text{SNR}$) comparison before and after preprocessing.

### Stage C: Segmentation (`segmentation.py`)
Three classical baselines are implemented for direct experimental comparison:
- **Global Otsu Thresholding:** Minimizes intra-class intensity variance globally; effective under uniform illumination after background subtraction.
- **Local Adaptive Thresholding:** Thresholds each pixel against a Gaussian-weighted local neighborhood (`block_size`), compensating for residual illumination gradients.
- **Intensity-Guided Distance-Transform Watershed:** Combines normalized Euclidean distance transform ($0.65$) with normalized fluorescence intensity ($0.35$) to locate separated nuclear/vesicle peaks (`peak_local_max` with `min_distance`), splitting touching instances via marker-controlled watershed.

### Stage D: Object Measurement (`detection.py`)
Connected components are quantified on the unmodified single-channel `raw_gray` array using `skimage.measure.regionprops`, extracting centroid $(x, y)$, area, bounding box, mean/max/integrated intensity, perimeter, circularity ($4\pi A / P^2$), eccentricity, and solidity.

### Stage E: Multi-Frame Tracking (`tracking.py`)
Detections are linked across consecutive frames using:
1. **Crocker-Grier Adaptive Linking (`trackpy.link`)** with configurable `search_range_px` and `memory_frames`.
2. **Optimal Bipartite Nearest-Neighbor Linking** via the Hungarian algorithm (`scipy.optimize.linear_sum_assignment`) over Euclidean centroid distances gated by `search_range_px`.

Missing detections within `[1, memory_frames]` preserve track identity without interpolating synthetic positions.

### Stage F: Quantitative Dynamics (`analysis.py`)
Computes object count per frame, mean fluorescence intensity over time, step displacement & velocity distributions, confinement ratio ($d_{\text{net}} / d_{\text{total}}$), and ensemble Mean Squared Displacement:
$$\text{MSD}(\Delta t) = \left\langle \|\mathbf{r}(t + \Delta t) - \mathbf{r}(t)\|^2 \right\rangle$$
evaluated strictly over observed detection pairs.

### Stage G: Ground-Truth Validation (`validation.py` & `ctc_validation.py`)
CellVision AI maintains a strict separation between **custom pixel/instance metrics** and **official Cell Tracking Challenge (CTC) metrics**:

1. **Custom Pixel-Level Binary Metrics (Direct from Binary Masks):**
   - Computed directly from `pred_binary = (pred_labels > 0)` and `gt_binary = (gt_labels > 0)`:
     - $\text{IoU} = \frac{\text{TP}}{\text{TP}+\text{FP}+\text{FN}}$, $\text{Dice} = \frac{2\,\text{TP}}{2\,\text{TP}+\text{FP}+\text{FN}}$, $\text{Precision} = \frac{\text{TP}}{\text{TP}+\text{FP}}$, $\text{Recall} = \frac{\text{TP}}{\text{TP}+\text{FN}}$.
   - **Pre-metric Validation Convention:** Full-frame binary Precision/Dice/IoU is only unbiased against **exhaustive** ground-truth masks (e.g., `Fluo-N2DH-SIM+/01_GT/SEG` or `Fluo-N2DH-GOWT1/01_ST/SEG`). Real CTC Gold Truth (`01_GT/SEG` in `Fluo-N2DH-GOWT1`) often annotates only a sparse subset of cells per frame; `ctc_validation.py` detects and flags sparse GT automatically.
2. **Custom Instance-Level & Tracking Metrics:**
   - Optimal bipartite Hungarian matching on pairwise instance IoU ($\ge 0.5$) yielding Object Precision, Recall, and Object F1; plus MOTA ($1 - \frac{\text{FN} + \text{FP} + \text{IDSW}}{N_{\text{GT}}}$) and Mean Track Completeness.
3. **Official Cell Tracking Challenge Metrics (`CellTrackingChallenge/py-ctcmetrics`):**
   - Exports a format-validated CTC `RES` directory (`maskNNN.tif` + contiguous `res_track.txt` validated via `ctc_metrics.validate_sequence`) and invokes `ctc_metrics.evaluate_sequence` against `01_GT` to compute **DET** (AOGM-D detection accuracy), **SEG** (CTC instance-matched Jaccard index across Gold Truth instances), **TRA** (AOGM tracking graph accuracy), **OP_CSB** ($0.5(\text{DET}+\text{SEG})$), and **OP_CTB** ($0.5(\text{SEG}+\text{TRA})$). Custom metrics are never reported as official CTC scores.

