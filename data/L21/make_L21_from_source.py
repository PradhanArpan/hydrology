"""L21: annual peak series of the Netravati at Bantwal and the answers of the lab, from India-WRIS daily discharge.
python make_L21_from_source.py "<Dakshin Kannada__CWC.csv.gz>" <out folder>
Source: India-WRIS public API, River Water Discharge, Karnataka, Dakshin Kannada, CWC, station BANTWAL (027-cdbng)."""
import csv, gzip, math, os, statistics as st, sys
src, out = sys.argv[1:3]
day = {}
with gzip.open(src, "rt", encoding="utf-8") as fh:
    for r in csv.DictReader(fh):
        if r["stationName"] == "BANTWAL":
            d = r["dataTime"][:10]; day[d] = max(float(r["dataValue"]), day.get(d, 0))
years = {}
for d, v in day.items():   # water year June to May
    y = int(d[:4]) - (int(d[5:7]) < 6); years.setdefault(y, {})[d] = v
rows = []
for y in sorted(years):
    n = sum("06" <= d[5:7] <= "10" for d in years[y])
    if n >= 120 and y <= 2025:   # keep a year only if 120 of the 153 days June-October have a reading
        d = max(years[y], key=years[y].get); rows.append((y, round(years[y][d], 1), d, n))
with open(os.path.join(out, "L21_annual_peaks.csv"), "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["water_year", "peak_m3s", "date", "monsoon_days_with_data"]); w.writerows(rows)
x = [r[1] for r in rows]; N = len(x); m, s = st.mean(x), st.stdev(x)
z = [math.log10(v) for v in x]; zm, zs = st.mean(z), st.stdev(z)
g = N / ((N - 1) * (N - 2)) * sum(((v - zm) / zs) ** 3 for v in z)
yi = [-math.log(-math.log(i / (N + 1))) for i in range(1, N + 1)]; yn, sn = st.mean(yi), st.pstdev(yi)
print("N", N, "years", rows[0][0], rows[-1][0], "mean %.1f s %.1f max %.0f min %.0f" % (m, s, max(x), min(x)))
print("yn %.4f sn %.4f | log mean %.4f s %.4f skew %.4f" % (yn, sn, zm, zs, g))
srt = sorted(x, reverse=True)
for i in (1, 2, 5, 11): print("rank", i, srt[i - 1], "T", round((N + 1) / i, 2), "year", [r[0] for r in rows if r[1] == srt[i - 1]])
res = []
for T in (2, 10, 25, 50, 100):
    yT = -math.log(-math.log(1 - 1 / T)); K = (yT - yn) / sn; xg = m + K * s
    se = math.sqrt(1 + 1.3 * K + 1.1 * K * K) * s / math.sqrt(N)
    u = st.NormalDist().inv_cdf(1 - 1 / T); Kp = 2 / g * ((1 + g * u / 6 - g * g / 36) ** 3 - 1); xp = 10 ** (zm + Kp * zs)
    res.append((T, yT, K, xg, xg - 1.96 * se, xg + 1.96 * se, Kp, xp))
    print("T %3d yT %.4f K %.3f Gumbel %.0f (%.0f to %.0f) | Kz %.3f LP3 %.0f" % res[-1])
print("risk 25y design 50y %.3f" % (1 - (1 - 1 / 50) ** 25))
try:
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    plt.rcParams.update({"font.family": "Times New Roman", "font.size": 10})
    f, a = plt.subplots(figsize=(6.5, 3.8))
    a.plot([(N + 1) / i for i in range(1, N + 1)], srt, "ko", ms=3, label="observed (Weibull)")
    T = [1.05 * (200 / 1.05) ** (i / 120) for i in range(121)]
    a.plot(T, [m + (-math.log(-math.log(1 - 1 / t)) - yn) / sn * s for t in T], "C0", label="Gumbel")
    a.plot(T, [10 ** (zm + 2 / g * ((1 + g * st.NormalDist().inv_cdf(1 - 1 / t) / 6 - g * g / 36) ** 3 - 1) * zs) for t in T], "C3--", label="Log-Pearson III")
    a.set_xscale("log"); a.set_xticks([2, 5, 10, 25, 50, 100, 200]); a.set_xticklabels([2, 5, 10, 25, 50, 100, 200]); a.set_xlim(1, 200)
    a.set_xlabel("Return period (years)"); a.set_ylabel("Peak daily discharge (m$^3$/s)"); a.grid(alpha=.3); a.legend()
    f.tight_layout(); f.savefig(os.path.join(out, "L21_frequency_curve.png"), dpi=150)
    print("plot written")
except ImportError:
    print("matplotlib not available, no plot")
