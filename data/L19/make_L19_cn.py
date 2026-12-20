"""L19: curve number of each subbasin from HYSOGs250m soil groups and ESA WorldCover 2021, with the L16 TR-55 table.
python-qgis.bat make_L19_cn.py <HYSOGs250m.tif> <PBL_Basin.sqlite> <out folder> [L16 catchment geojson, as a check]"""
import sys, os, csv, json
import numpy as np
from osgeo import gdal, ogr, osr
gdal.UseExceptions(); ogr.UseExceptions()
soil_tif, basin_db, out = sys.argv[1:4]
WC = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N12E075_Map.tif"
lc_file = os.path.join(out, "L19_landcover_basin_wgs84.tif")
if not os.path.exists(lc_file):   # window: west, north, east, south
    gdal.Translate(lc_file, WC, projWin=[77.39, 13.00, 77.51, 12.875], creationOptions=["COMPRESS=DEFLATE"])
# TR-55 Table 2-2, soil groups A B C D (as in L16)
AG, FO, UR, OT, WA = (63,75,83,87), (36,60,73,79), (77,85,90,92), (49,69,79,84), (98,98,98,98)
GRP = {1:0, 2:1, 3:2, 4:3, 11:3, 12:3, 13:3, 14:3, 255:3}
utm = osr.SpatialReference(); utm.ImportFromEPSG(32643); utm.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)

def cn_grid(layer):
    x0, x1, y0, y1 = layer.GetExtent()
    x0, y0 = np.floor(x0/10)*10, np.floor(y0/10)*10
    nx, ny = int(np.ceil((x1-x0)/10)), int(np.ceil((y1-y0)/10))
    kw = dict(format="MEM", dstSRS="EPSG:32643", outputBounds=(x0, y0, x0+nx*10, y0+ny*10), width=nx, height=ny, resampleAlg="near")
    lc = gdal.Warp("", lc_file, **kw).ReadAsArray()
    so = gdal.Warp("", soil_tif, **kw).ReadAsArray()
    cn = np.zeros(lc.shape)
    for code, g in GRP.items():
        for classes, row in (((40,), AG), ((10,), FO), ((50,), UR), ((80,), WA)):
            cn[np.isin(lc, classes) & (so == code)] = row[g]
        cn[~np.isin(lc, (40,10,50,80)) & (so == code)] = OT[g]
    assert (cn > 0).all(), "unmapped cells"
    return cn, lc, (x0, 10, 0, y0+ny*10, 0, -10)

def mask(geom, shape, gt):
    r = gdal.GetDriverByName("MEM").Create("", shape[1], shape[0], 1, gdal.GDT_Byte); r.SetGeoTransform(gt); r.SetProjection(utm.ExportToWkt())
    d = ogr.GetDriverByName("Memory").CreateDataSource("m"); l = d.CreateLayer("g", utm)
    f = ogr.Feature(l.GetLayerDefn()); f.SetGeometry(geom); l.CreateFeature(f)
    gdal.RasterizeLayer(r, [1], l, burn_values=[1])
    return r.ReadAsArray() == 1

if len(sys.argv) > 4:
    src = ogr.Open(sys.argv[4]); lay = src.GetLayer(0); f = lay.GetNextFeature(); g = f.GetGeometryRef().Clone()
    wgs = osr.SpatialReference(); wgs.ImportFromEPSG(4326); wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    g.Transform(osr.CoordinateTransformation(wgs, utm))
    d = ogr.GetDriverByName("Memory").CreateDataSource("c"); l = d.CreateLayer("c", utm)
    ft = ogr.Feature(l.GetLayerDefn()); ft.SetGeometry(g); l.CreateFeature(ft)
    cn, lc, gt = cn_grid(l); m = mask(g, cn.shape, gt)
    print("check on L16 catchment: area %.3f km2, CN %.2f (L16 lab: 54.937, 85.66)" % (m.sum()/1e4, cn[m].mean()))

src = ogr.Open(basin_db); lay = src.GetLayerByName("subbasin2d")
cn, lc, gt = cn_grid(lay); rows = []; tot = np.zeros(cn.shape, bool)
lay.ResetReading()
for f in lay:
    m = mask(f.GetGeometryRef(), cn.shape, gt); tot |= m
    rows.append((f.GetField("name"), m.sum()/1e4, cn[m].mean()))
with open(os.path.join(out, "L19_cn_by_subbasin.csv"), "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["subbasin", "area_km2", "curve_number"])
    for n, a, c in rows: w.writerow([n, "%.4f" % a, "%.1f" % c])
a = sum(r[1] for r in rows)
print("basin %.3f km2, area-weighted CN %.2f, range %.1f to %.1f, n=%d" % (a, sum(r[1]*r[2] for r in rows)/a, min(r[2] for r in rows), max(r[2] for r in rows), len(rows)))
for name, codes in (("Urban",(50,)), ("Forest",(10,)), ("Agriculture",(40,)), ("Water",(80,))):
    print(name, "%.1f%%" % (100*np.isin(lc[tot], codes).mean()))
