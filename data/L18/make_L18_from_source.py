"""CE633 Lab L18: rebuild L18_terrain.tif and L18_landcover.tif from the public sources.

    pip install numpy scipy rasterio
    python make_L18_from_source.py            # writes to L18_from_source/

Only the part of each tile that covers the study area is read over the internet.
"""
import os
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from scipy import ndimage

CRS, RES = "EPSG:32645", 30                        # UTM zone 45N, 30 m grid
GRID = (356760, 2247840, 402810, 2276130)          # processing window (xmin, ymin, xmax, ymax)
TEACH = (366750, 2255040, 386790, 2270010)         # teaching window cut out of it
W, H = (GRID[2] - GRID[0]) // RES, (GRID[3] - GRID[1]) // RES

DEM = ("https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N20_00_{e}_00_DEM/"
       "Copernicus_DSM_COG_10_N20_00_{e}_00_DEM.tif")
WORLDCOVER = ("https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
              "ESA_WorldCover_10m_2021_v200_N18E084_Map.tif")
JRC = ("https://storage.googleapis.com/global-surface-water/downloads2021/occurrence/"
       "occurrence_80E_30Nv1_4_2021.tif")


def warp(url, resampling):
    """Read a remote raster onto the processing grid; NaN where there is no data."""
    with rasterio.open(url) as src, WarpedVRT(src, crs=CRS, transform=from_bounds(*GRID, W, H), width=W, height=H,
                                              resampling=resampling) as v:
        return v.read(1, masked=True).astype("float64").filled(np.nan)


def main(out="L18_from_source"):
    # 1. elevation (two tiles; a value of exactly 0 means "outside this tile")
    tiles = [warp(DEM.format(e=e), Resampling.bilinear) for e in ("E085", "E086")]
    tiles = [np.where(t == 0, np.nan, t) for t in tiles]
    dem = np.where(np.isnan(tiles[0]), tiles[1], tiles[0]).astype("float32").astype("float64")
    # 2. land cover (most common 10 m class in each 30 m cell) and water occurrence 1984-2021
    wc = warp(WORLDCOVER, Resampling.mode)
    occ = np.nan_to_num(warp(JRC, Resampling.nearest))
    # 3. river belt: connected permanent water, water and bare sediment of at least 1 km2
    belt = ndimage.binary_closing((occ >= 80) | (wc == 80) | (wc == 60), iterations=5)
    lab, _ = ndimage.label(belt, structure=np.ones((3, 3)))
    big = np.flatnonzero(np.bincount(lab.ravel()) * (RES * RES / 1e6) >= 1.0)
    belt = np.isin(lab, big[big > 0])
    # 4. inside the belt: remove spikes (more than 1.5 m above the 27 x 27 cell median), then lower the
    #    cells that were water at least 25 % of the time by an ASSUMED 4 m (there is no surveyed river bed)
    med = ndimage.median_filter(dem, 27)
    dem = np.where(belt & (dem > med + 1.5), med, dem)
    dem = dem - np.where(belt & (occ >= 25), 4, 0.0)

    # 5. cut the teaching window and save
    os.makedirs(out, exist_ok=True)
    col, row = (TEACH[0] - GRID[0]) // RES, (GRID[3] - TEACH[3]) // RES
    nc, nr = (TEACH[2] - TEACH[0]) // RES, (TEACH[3] - TEACH[1]) // RES
    tr = from_bounds(*TEACH, nc, nr)
    for name, a, dtype, nodata in [("L18_terrain.tif", dem, "float32", -9999), ("L18_landcover.tif", wc, "uint8", 0)]:
        with rasterio.open(os.path.join(out, name), "w", driver="GTiff", height=nr, width=nc, count=1, dtype=dtype,
                           crs=CRS, transform=tr, nodata=nodata, compress="deflate") as d:
            d.write(np.nan_to_num(a[row:row + nr, col:col + nc], nan=nodata).astype(dtype), 1)
        print("wrote", name, nr, "x", nc)


if __name__ == "__main__":
    main()
