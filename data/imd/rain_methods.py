"""CE633 Lab L17: clean daily_rain.csv and apply the rainfall methods of Unit I.

    pip install numpy pandas matplotlib
    python rain_methods.py                      # run in the folder that holds daily_rain.csv
    python rain_methods.py --lat 12.97 --lon 77.59

daily_rain.csv comes from imd_rain_point.py (columns date, X, A, B, C, D, E in mm/day).
Tables (CSV) and figures (PNG) are written to rain_results/.
"""
import argparse
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

p = argparse.ArgumentParser()
p.add_argument("--file", default="daily_rain.csv")
p.add_argument("--lat", type=float, default=12.97)
p.add_argument("--lon", type=float, default=77.59)
a = p.parse_args()
OUT = "rain_results"
os.makedirs(OUT, exist_ok=True)
BASE = list("ABCDE")
ALL = ["X"] + BASE


def save(df, name):
    df.to_csv(os.path.join(OUT, name))
    print("\n==", name, "\n", df.to_string(max_rows=40))


def figure(name):
    plt.tight_layout()
    plt.savefig(os.path.join(OUT, name), dpi=150)
    plt.close()


# ---------------- 1. cleaning ----------------
d = pd.read_csv(a.file, parse_dates=["date"]).set_index("date").sort_index()
full = pd.date_range(f"{d.index.year.min()}-01-01", f"{d.index.year.max()}-12-31")
checks = pd.DataFrame({
    "rows": len(d), "duplicate_dates": int(d.index.duplicated().sum()),
    "absent_dates": len(full.difference(d.index)),
    "negative_values": (d[ALL] < 0).sum(), "blank_values": d[ALL].isna().sum(),
    "largest_mm": d[ALL].max(), "date_of_largest": d[ALL].idxmax().dt.date})
save(checks, "1_quality_checks.csv")
d = d[~d.index.duplicated()].reindex(full)
d[ALL] = d[ALL].mask(d[ALL] < 0)                  # a negative depth is a missing-data code

# annual totals: a year with more than 10 missing days at a station is left blank
year = d[ALL].groupby(d.index.year)
annual = year.sum(min_count=1).where(year.count().add(10).ge(year.size(), axis=0))
annual.index.name = "year"
save(annual.round(1), "2_annual_totals.csv")
normal = annual.mean()
save(normal.round(1).to_frame("normal_mm"), "3_normal_annual.csv")

# ---------------- 2. missing data: each year of X is hidden in turn and estimated from A-E ----------------
q = np.round(np.array([a.lat, a.lon]) * 4) / 4
s = 0.25
cells = {"X": q, "A": q + [s, 0], "B": q - [s, 0], "C": q - [0, s], "D": q + [0, s], "E": q + [-s, s]}
km = pd.Series({k: 111.32 * np.hypot(cells[k][0] - q[0], (cells[k][1] - q[1]) * np.cos(np.radians(q[0])))
                for k in BASE})
w = 1 / km ** 2
rows = []
for y in annual.dropna().index:
    obs, P = annual.at[y, "X"], annual.loc[y, BASE]
    rest = annual.dropna().drop(y)                  # the hidden year takes no part in the normals or the fit
    N = rest.mean()
    slope, icept = np.polyfit(rest[BASE].mean(axis=1), rest["X"], 1)
    rows.append({"year": y, "observed": obs, "arithmetic": P.mean(), "normal_ratio": N["X"] * (P / N[BASE]).mean(),
                 "inverse_distance": (P * w).sum() / w.sum(), "regression": icept + slope * P.mean()})
est = pd.DataFrame(rows).set_index("year")
save(est.round(1), "4_missing_estimates.csv")
err = est.drop(columns="observed").sub(est["observed"], axis=0)
score = pd.DataFrame({"mean_error_mm": err.mean(), "mean_abs_error_mm": err.abs().mean(),
                      "rmse_mm": np.sqrt((err ** 2).mean()),
                      "mean_abs_error_percent": err.abs().div(est["observed"], axis=0).mean() * 100})
save(score.round(1), "5_missing_method_errors.csv")
spread = ((normal[BASE] - normal["X"]) / normal["X"] * 100).round(1)
save(spread.to_frame("normal_differs_from_X_percent").assign(distance_km=km.round(1)), "6_station_normals.csv")

# ---------------- 3. consistency: double mass curve ----------------
ok = annual.dropna()
cum_base, cum_x = ok[BASE].mean(axis=1).cumsum(), ok["X"].cumsum()
dmc = pd.DataFrame({"cum_base_mm": cum_base, "cum_X_mm": cum_x, "running_slope": cum_x / cum_base})
save(dmc.round(3), "7_double_mass.csv")
plt.figure(figsize=(5, 4))
plt.plot(cum_base / 1000, cum_x / 1000, "o-", ms=3)
plt.xlabel("Cumulative mean of A to E (m)")
plt.ylabel("Cumulative X (m)")
figure("double_mass.png")

# ---------------- 4. presentation ----------------
pres = pd.DataFrame({"X_mm": ok["X"], "moving_3yr": ok["X"].rolling(3, center=True).mean(),
                     "moving_5yr": ok["X"].rolling(5, center=True).mean()})
save(pres.round(1), "8_moving_average.csv")
ax = pres.plot(figsize=(7, 4), marker="o", ms=3)
ax.axhline(ok["X"].mean(), color="grey", ls="--", lw=1)
ax.set_ylabel("Annual rainfall (mm)")
figure("annual_moving_average.png")

wettest = d["X"].idxmax()
storm = d.loc[wettest - pd.Timedelta(days=5): wettest + pd.Timedelta(days=5), "X"]
fig, (top, bot) = plt.subplots(2, 1, figsize=(7, 5), sharex=True)
top.bar(storm.index, storm.values)
top.set_ylabel("Daily rain (mm)")
bot.plot(storm.index, storm.cumsum(), marker="o", ms=3)
bot.set_ylabel("Mass curve (mm)")
fig.autofmt_xdate()
figure("hyetograph_and_mass_curve.png")

monthly = d["X"].resample("MS").sum(min_count=1)
save(monthly.groupby(monthly.index.month).mean().round(1).to_frame("mean_mm").rename_axis("month"),
     "9_monthly_mean.csv")

# ---------------- 5. annual maximum 1-day rainfall and Gumbel's method ----------------
amax = year["X"].max()[ok.index]
n = len(amax)
yi = -np.log(-np.log(np.arange(1, n + 1) / (n + 1)))      # reduced variates for a sample of n
yn, sn = yi.mean(), yi.std()
rows = []
for T in (2, 5, 10, 25, 50, 100):
    yT = -np.log(-np.log(1 - 1 / T))
    rows.append({"T_years": T, "reduced_variate": yT, "K": (yT - yn) / sn,
                 "one_day_rain_mm": amax.mean() + (yT - yn) / sn * amax.std(ddof=1)})
save(amax.round(1).to_frame("annual_max_1day_mm"), "10_annual_maxima.csv")
save(pd.DataFrame(rows).set_index("T_years").round(3), "11_gumbel.csv")
print(f"\nn = {n}, mean = {amax.mean():.1f} mm, standard deviation = {amax.std(ddof=1):.1f} mm, "
      f"yn = {yn:.4f}, Sn = {sn:.4f}")
