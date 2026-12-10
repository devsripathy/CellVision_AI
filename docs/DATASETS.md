# Datasets Documentation — CellVision AI

For full dataset tables, licenses, and download commands, see also [`datasets/README.md`](../datasets/README.md).

## Summary Matrix

| Dataset ID | Name | Modality | Frames (Tested) | Dimensions | Ground Truth | Licence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `synthetic_benchmark` | CellVision Synthetic Vesicle/Nuclei | Simulated 16-bit Fluorescence | 20 | 256×256 | Exact analytical masks & tracks | MIT |
| `ctc_gowt1_01` | CTC `Fluo-N2DH-GOWT1` (Seq 01) | Real Confocal GFP (Leica TCS SP5) | 92 (30 benchmarked) | 1024×1024 (`uint8`) | Silver SEG + TRA | CTC Terms (local only) |
| `ctc_sim_01` | CTC `Fluo-N2DH-SIM+` (Seq 01) | Simulated Hoechst HL60 (MitoGen) | 65 (30 benchmarked) | 628×690 (`uint16`) | Exact SEG + TRA | CTC Terms (local only) |
| `bbbc039_sample` | BBBC039v1 U2OS Nuclei | Real Widefield Hoechst | 200 FOVs (12 sample) | 520×696 (`uint16`) | Manual instance masks | CC0 1.0 Public Domain |

## Attribution & Citations
1. **Cell Tracking Challenge (CTC):** Maška, M. et al. "The Cell Tracking Challenge: 10 years of objective benchmarking." *Nature Methods* 20, 1010–1020 (2023). `doi:10.1038/s41592-023-01879-y`.
2. **CTC Predecessor:** Ulman, V. et al. "An objective comparison of cell-tracking algorithms." *Nature Methods* 14, 1141–1152 (2017). `doi:10.1038/nmeth.4473`.
3. **Fluo-N2DH-GOWT1:** Bártová, E. et al. *PLoS ONE* (2011). `doi:10.1371/journal.pone.0027281`.
4. **Fluo-N2DH-SIM+:** Svoboda, D. & Ulman, V. "MitoGen: A Framework for Generating 3D Synthetic Time-Lapse Sequences of Cell Populations in Fluorescence Microscopy." *IEEE Trans. Med. Imaging* 36(1), 310–321 (2017). `doi:10.1109/TMI.2016.2606545`.
5. **BBBC039v1:** Ljosa, V., Sokolnicki, K. L. & Carpenter, A. E. "Annotated high-throughput microscopy image sets for validation." *Nature Methods* 9, 637 (2012). `doi:10.1038/nmeth.2083`.
