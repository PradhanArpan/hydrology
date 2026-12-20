"""L23: dug-well water levels near Bengaluru (January 2024) with ground elevation from SRTM, and a contour check.

python-qgis.bat make_L23_from_source.py <India-WRIS "Ground Water Level" folder of csv.gz> <n12_e077_1arc_v3.tif> <out folder>
Source: India-WRIS public API, Ground Water Level, agency CGWB, manual readings.
"""
import csv, glob, gzip, itertools, os, sys
from osgeo import gdal, osr
from qgis.core import QgsApplication, QgsVectorLayer
gdal.UseExceptions()
src, dem, out = sys.argv[1:4]
wells = {}
for f in glob.glob(os.path.join(src, "*.csv.gz")):
    with gzip.open(f, "rt", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if (r["agencyName"] == "CGWB" and r["description"] == "MANUAL-Water Level" and r["dataTime"].startswith("2024-01")
                    and r["wellType"] == "Dug Well" and 12.70 <= float(r["latitude"]) <= 13.0 and 77.25 <= float(r["longitude"]) <= 77.80):
                wells[r["stationCode"]] = r
d = gdal.Open(dem); z = d.ReadAsArray(); gt = d.GetGeoTransform()
w = osr.SpatialReference(); w.ImportFromEPSG(4326); w.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
u = osr.SpatialReference(); u.ImportFromEPSG(32643); u.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
t = osr.CoordinateTransformation(w, u)
rows = []
for code, r in sorted(wells.items()):
    la, lo = float(r["latitude"]), float(r["longitude"])
    c, q = int((lo - gt[0]) / gt[1]), int((la - gt[3]) / gt[5])
    if not (0 <= q < z.shape[0] and 0 <= c < z.shape[1]):
        continue
    x, y, _ = t.TransformPoint(lo, la)
    depth, ground = float(r["dataValue"]), float(z[q, c])
    if depth == 0:   # exactly 0.00 m is taken as a missing reading, not water at ground level
        print("dropped, reads 0.00:", r["stationName"]); continue
    rows.append([code, r["stationName"], la, lo, round(x), round(y), r["dataTime"][:10], round(depth, 2), ground, round(ground - depth, 2)])
path = os.path.join(out, "L23_wells_2024_01.csv")
with open(path, "w", newline="", encoding="utf-8") as fh:
    k = csv.writer(fh)
    k.writerow(["station_code", "station_name", "latitude", "longitude", "easting", "northing", "date", "depth_to_water_m", "ground_m", "water_table_m"])
    k.writerows(rows)
dep = [r[7] for r in rows]; wt = [r[9] for r in rows]
print("wells", len(rows), "depth %.2f to %.2f" % (min(dep), max(dep)), "water table %.1f to %.1f" % (min(wt), max(wt)))
# the steepest well pair between 8 and 25 km apart, for the hand calculation
best = max((((a[9] - b[9]), a, b) for a, b in itertools.permutations(rows, 2)
            if 8000 <= ((a[4] - b[4]) ** 2 + (a[5] - b[5]) ** 2) ** .5 <= 25000), key=lambda p: p[0])
dh, a, b = best; L = ((a[4] - b[4]) ** 2 + (a[5] - b[5]) ** 2) ** .5
print("pair", a[1], a[9], "->", b[1], b[9], "dh %.2f m L %.0f m i %.5f" % (dh, L, dh / L))
# run the QGIS tools the lab names
QgsApplication.setPrefixPath(os.environ.get("QGIS_PREFIX_PATH", ""), True); app = QgsApplication([], False); app.initQgis()
sys.path.append(os.path.join(QgsApplication.prefixPath(), "python", "plugins"))
import processing
from processing.core.Processing import Processing
Processing.initialize()
uri = "file:///%s?delimiter=,&xField=easting&yField=northing&crs=EPSG:32643" % path.replace("\\", "/")
lay = QgsVectorLayer(uri, "wells", "delimitedtext"); assert lay.isValid(), "layer"
pts = os.path.join(out, "_wells.gpkg")
processing.run("native:savefeatures", {"INPUT": lay, "OUTPUT": pts})
lay = QgsVectorLayer(pts, "wells", "ogr"); assert lay.isValid(), "gpkg"
e = lay.extent(); ext = "%f,%f,%f,%f [EPSG:32643]" % (e.xMinimum(), e.xMaximum(), e.yMinimum(), e.yMaximum())
idx = lay.fields().indexOf("water_table_m")
tif = os.path.join(out, "_wt_tin.tif")
processing.run("qgis:tininterpolation", {"INTERPOLATION_DATA": "%s::~::0::~::%d::~::0" % (lay.source(), idx), "METHOD": 0,
               "EXTENT": ext, "PIXEL_SIZE": 100, "OUTPUT": tif})
con = os.path.join(out, "_contours.gpkg")
processing.run("gdal:contour", {"INPUT": tif, "BAND": 1, "INTERVAL": 10, "FIELD_NAME": "ELEV", "OUTPUT": con})
c = QgsVectorLayer(con, "c", "ogr")
levels = sorted({f["ELEV"] for f in c.getFeatures()})
print("contour lines", c.featureCount(), "levels", levels[0], "to", levels[-1])
