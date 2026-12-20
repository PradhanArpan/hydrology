# CE633 Hydrology and Water Resources Engineering — Course Portal

A modern, static course delivery portal (GitHub Pages) for **CE633 Hydrology and Water Resources Engineering**, Department of Civil Engineering, CHRIST (Deemed to be University), Kengeri Campus, Bengaluru. Instructor: **Dr Arpan Pradhan**.

Repository: [https://github.com/PradhanArpan/hydrology](https://github.com/PradhanArpan/hydrology)  
Live Site: [https://pradhanarpan.github.io/hydrology/](https://pradhanarpan.github.io/hydrology/)

---

## Key Highlights & UI/UX Features

- **Modern Academic LMS Aesthetic**: Calm, high-contrast typography, clear hierarchy, responsive layout (optimized across 390px mobile, 1366px laptop, and 1920px desktop).
- **Light & Dark Mode**: Persistent theme toggle with seamless switching between ivory paper and dark slate palettes.
- **Global Instant Search (`/` or `Ctrl+K`)**: Rapid indexed search across all 45 sessions and 28 software labs by title, day number, keywords, and syllabus concepts.
- **Zero-Login Progress Tracking**: Browser-local storage safely tracks visited theory sessions and completed lab steps with visual progress indicators.
- **Lesson-Oriented Theory Pages**: "Key ideas" summary at the top, collapsible solutions, interactive calculation widgets, and single-click print-ready lecture notes.
- **Interactive Lab Stepper**: Step-by-step guidance with zoomable screenshots, checklists, "What you should see", and troubleshooting callouts.

---

## Course Curriculum & Release Structure

- **Unit I: Introduction & Precipitation (S01–S09, L01–L10, L17)**: Hydrologic cycle, water budget, rain gauge networks, consistency (DMC), mean precipitation (Thiessen, Isohyetal), missing data, IDF curves, DAD, and HEC-HMS catchment delineation via QGIS DEM. *(Complete & Released)*.
- **Unit II: Abstractions from Precipitation (S10–S18, L11–L16)**: Evaporation physics, Dalton's law, Meyer's formula, IS Class A pan, energy balance, Penman method, Blaney-Criddle, infiltration dynamics, Horton's equation, $\phi$-index, $W$-index, SCS Curve Number, and HEC-HMS loss method modeling. *(Complete & Released)*.
- **Unit III: Hydrographs & Streamflow Synthesis (S19–S27)**: Hydrograph components, baseflow separation techniques, Unit Hydrograph theory, deconvolution from complex storms, S-curve duration conversion, Snyder's synthetic UH, SCS dimensionless UH, Instantaneous Unit Hydrograph (Clark & Nash models), and flood routing (Modified Puls & Muskingum channel routing). *(Complete & Released)*.
- **Unit IV: Streamflow Measurement & Flood Frequency (S28–S36, L18–L19, L21, L24–L28)**: Stage measurement devices (staff, bubbler, radar), area-velocity method (mid-section, two-point current meter), slope-area peak discharge, calibrated rating curves, unsteady Jones formula loop rating curves, chemical dilution gauging, ADCP transects, flood risk, Gumbel EV-I, Log-Pearson Type III, and Brune reservoir sedimentation. *(Complete & Released)*.
- **Unit V: Groundwater Hydrology & Rainwater Harvesting (S37–S45, L20, L22–L23)**: Aquifer classification, Darcy's law and seepage velocity, equivalent $K_h/K_v$ for layered soils, Dupuit-Thiem unconfined wells, Thiem confined equilibrium, Theis non-equilibrium equation, Cooper-Jacob semi-log method, open well recuperation tests, rooftop rainwater harvesting design, and Central Ground Water Board (CGWB) artificial recharge structures. *(Complete & Released)*.

---

## Interactive Widgets & Visualizations

The course portal includes 29 custom interactive widgets and SVG illustrations:
- **Precipitation & Networks**: `precip`, `gauges`, `tipping`, `stormnet`, `network`, `thiessen`, `dmc`, `missing`, `movavg`, `risk`, `idf`, `dad`, `d8`.
- **Losses & Abstractions**: `hortonfit` (interactive Horton infiltration curve fitter), `phiindex` (hyetograph $\phi$-index and runoff finder), `scscn` (SCS-CN calculator with AMC adjustment), `pencalc` (Penman daily potential evapotranspiration energy-aerodynamic calculator).
- **Physical Schematics & Tours**: `cycle`, `horton`, `catchment`, `indiawater`, `globalwater`, `waterbudget`, `threemethods`, `hmstour`, `hmselements`, `qgistour`, `rasconcept`.

---

## Directory Layout

```
index.html          the hub (loads assets/app.js and assets/style.css)
sessions.json       course info, units, theory sessions, software labs, links
sessions/Sxx.md     theory sessions (tabs: Theory, In class, Software lab, Practice)
labs/Lxx.md         software labs (step-by-step with real screenshots)
software/           quick start guides for HEC-HMS, QGIS, HEC-RAS, HEC-SSP
pages/              course pages (software setup, PBL guide, assessment, references)
data/               synthetic teaching datasets
data/atlas/         real-data layers of the Water atlas (states, basins, rainfall, dams); rebuilt by tools/build_water_atlas.py
assets/img/labs/    real software screenshots and diagrams
assets/app.js       built bundle (React 18 single-page application)
assets/style.css    custom CSS theme variables, print rules, search modal, responsive layouts
src/                React source code: app.jsx, widgets.jsx, illos.jsx, md.js, charts.jsx
tools/              build scripts (build.js, build.sh), verification suite (verify_all.py)
```

---

## Development & Verification

To make changes to UI components in `src/`:
1. Edit files in `src/`.
2. Build the bundle:
   ```bash
   node tools/build.js
   ```
3. Run the full verification test suite:
   ```bash
   python tools/verify_all.py
   ```
4. Verify all tests pass with 0 errors and commit both source and `assets/app.js`.
