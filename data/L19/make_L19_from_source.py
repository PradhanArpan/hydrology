"""Rebuild L19_terrain.tif and L19_landcover.tif from the source data.

  pip install rasterio
  python make_L19_from_source.py n12_e077_1arc_v3.tif out_folder

Terrain: SRTM 1 arc-second global, USGS EarthExplorer, entity SRTM1N12E077V3 (download steps in lab L10).
Land cover: ESA WorldCover 2021 v200, tile N12E075 (CC BY 4.0); only the window needed is read online.
"""
import os
import sys

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import Resampling, reproject

WC = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N12E075_Map.tif"
L, B, R, T = 762000, 1416900, 768000, 1426500  # UTM 43N box of the valley
srtm, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)

# terrain: 30 m, bilinear; no river bed is added or changed
tr = from_origin(L, T, 30, 30)
z = np.full(((T - B) // 30, (R - L) // 30), -9999, "float32")
with rasterio.open(srtm) as s:
    reproject(rasterio.band(s, 1), z, dst_transform=tr, dst_crs="EPSG:32643",
              resampling=Resampling.bilinear, dst_nodata=-9999)
with rasterio.open(os.path.join(out, "L19_terrain.tif"), "w", driver="GTiff", height=z.shape[0], width=z.shape[1],
                   count=1, dtype="float32", crs="EPSG:32643", transform=tr, nodata=-9999) as d:
    d.write(z, 1)

# land cover: 10 m, nearest neighbour. HEC-RAS 6.6 needs a 32-bit tiled GeoTIFF without a nodata value.
tr = from_origin(L, T, 10, 10)
w, h = (R - L) // 10, (T - B) // 10
with rasterio.open(WC) as s, WarpedVRT(s, crs="EPSG:32643", transform=tr, width=w, height=h,
                                       resampling=Resampling.nearest) as v:
    a = v.read(1).astype("int32")
with rasterio.open(os.path.join(out, "L19_landcover.tif"), "w", driver="GTiff", height=h, width=w, count=1,
                   dtype="int32", crs="EPSG:32643", transform=tr, tiled=True, blockxsize=256, blockysize=256,
                   compress="deflate") as d:
    d.write(a, 1)
print("written to", out)
