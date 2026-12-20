"""L16: soil group and land use shapefiles for the teaching catchment, from source data.
Run with QGIS's Python:  python-qgis.bat make_L16_from_source.py <HYSOGs250m.tif> <U1_catchment.geojson> <out folder>
HYSOGs250m: Ross et al., ORNL DAAC, https://doi.org/10.3334/ORNLDAAC/1566
ESA WorldCover 2021 v200, tile N12E075 (CC BY 4.0), read from the public bucket.
"""
import os, sys, csv
from osgeo import gdal, ogr, osr
gdal.UseExceptions()
soil_tif, catch_json, out = sys.argv[1:4]
WC = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N12E075_Map.tif"
BOX = [77.40, 12.98, 77.51, 12.88]  # west, north, east, south
HSG = {1: "A", 2: "B", 3: "C", 4: "D", 11: "A/D", 12: "B/D", 13: "C/D", 14: "D/D", 255: "NoData"}
LU = {10: "Forest", 40: "Agriculture", 50: "Urban", 80: "Water"}  # other classes: "Other"

def srs(code):
    s = osr.SpatialReference(); s.ImportFromEPSG(code)
    s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER); return s
utm = srs(32643)
to_utm = osr.CoordinateTransformation(srs(4326), utm)

src = ogr.Open(catch_json)
layer = src.GetLayer(0); feature = layer.GetNextFeature()
catch = feature.GetGeometryRef().Clone()
catch.Transform(to_utm)

def write(name, field, geoms):
    drv = ogr.GetDriverByName("ESRI Shapefile"); path = os.path.join(out, name + ".shp")
    if os.path.exists(path): drv.DeleteDataSource(path)
    ds = drv.CreateDataSource(path); lyr = ds.CreateLayer(name, utm, ogr.wkbMultiPolygon)
    lyr.CreateField(ogr.FieldDefn(field, ogr.OFTString))
    lyr.CreateField(ogr.FieldDefn("area_km2", ogr.OFTReal))
    for key, g in sorted(geoms.items()):
        f = ogr.Feature(lyr.GetLayerDefn()); f.SetField(field, key); f.SetField("area_km2", g.GetArea() / 1e6)
        f.SetGeometry(ogr.ForceToMultiPolygon(g)); lyr.CreateFeature(f)

def classes(raster, lookup):
    clip = gdal.Translate("/vsimem/clip.tif", raster, projWin=BOX)
    band = clip.GetRasterBand(1)
    mem = ogr.GetDriverByName("Memory").CreateDataSource("m")
    lyr = mem.CreateLayer("p", srs(4326)); lyr.CreateField(ogr.FieldDefn("v", ogr.OFTInteger))
    gdal.Polygonize(band, None, lyr, 0)
    parts = {}
    for f in lyr:
        v = f.GetField("v"); key = lookup.get(v, "Other" if lookup is LU else "code %d" % v)
        g = f.GetGeometryRef().Clone(); g.Transform(to_utm)
        g = g.Intersection(catch)
        if g.IsEmpty() or g.GetArea() == 0: continue
        parts.setdefault(key, ogr.Geometry(ogr.wkbMultiPolygon))
        if g.GetGeometryName() == "POLYGON": parts[key].AddGeometry(g)
        else:
            for i in range(g.GetGeometryCount()):
                h = g.GetGeometryRef(i)
                if h.GetGeometryName() == "POLYGON": parts[key].AddGeometry(h)
    return {k: g.UnionCascaded() for k, g in parts.items()}

os.makedirs(out, exist_ok=True)
write("Catchment", "name", {"CE633 teaching": catch})
soil = classes(soil_tif, HSG); land = classes(WC, LU)
write("Soil_HSG", "HSG", soil); write("LULC", "LandUse", land)
total = catch.GetArea() / 1e6
rows = [(s, l, sg.Intersection(lg).GetArea() / 1e6) for s, sg in sorted(soil.items()) for l, lg in sorted(land.items())]
with open(os.path.join(out, "L16_soil_landuse_areas.csv"), "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["HSG", "LandUse", "area_km2"])
    for r in rows:
        if r[2] > 0.0005: w.writerow([r[0], r[1], "%.3f" % r[2]])
print("catchment %.3f km2" % total)
for name, d in (("soil", soil), ("landuse", land)):
    print(name, {k: (round(g.GetArea() / 1e6, 3), "%.1f%%" % (100 * g.GetArea() / 1e6 / total)) for k, g in d.items()},
          "sum %.3f" % sum(g.GetArea() / 1e6 for g in d.values()))
for r in rows:
    if r[2] > 0.0005: print("  %-4s %-12s %.3f" % r)
