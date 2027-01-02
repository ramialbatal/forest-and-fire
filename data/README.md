# The data

Everything here is built by the scripts in `pipeline/`. Please change the scripts, not these files.

Coordinates are in hundredths of a degree (`lon100`, `lat100`), about 1 km. Days count from 1 January 2002 (day 0).

| File | What it holds |
|---|---|
| `fires.csv` | One line per forest fire of 1,000 hectares or more |
| `places.json` | The names that `fires.csv` points to: `areas` (provinces) and `towns` |
| `series.json` | Per month, for the world and each region: thousand hectares burned, and thousand tonnes of CO₂ |
| `replant.csv` | One line per 25 km square where tropical forest could return |
| `basemap.json` | Coasts, borders and the best known cities. Loaded when you zoom in |
| `index.json` | Which satellite tiles exist, and which file holds the towns of each 15 degree square |
| `towns/` | Names, positions and people of 470,258 towns and villages |
| `earth/` | The recoloured satellite picture: whole globe, `coarse` tiles (45 degrees) and `fine` tiles (11.25 degrees) |

**`fires.csv`:** `start` day, `days` it lasted, `hectares`, `country` (two letters, `ZZ` for coastal areas without one),
`area` and `town` (positions in `places.json`), `town_km` and `town_direction` (0 north, 1 northeast, up to 7 northwest),
`kind` of forest (position in `FOREST_KINDS` in `js/model/carbon.js`; 0 means the land burns almost every year and is not
counted), `amazon` (1 if inside the Amazon rainforest).

**`replant.csv`:** `burn_ppm_per_year` (expected share that burns each year, in millionths), `serious_fire_years` (years
with at least 1% burned), `worst_permille` and `worst_year`, `pasture_ha`, `pasture_pct`, `crop_pct`, then the place as
above, and `growth` (position in `GROWTH` in `js/model/carbon.js`).

## Sources and licences

The MIT licence of this repository covers the code. The data below keeps its own licence. If you reuse a file, please
credit the sources in its row.

| Source | Used in | Licence |
|---|---|---|
| [GlobFire](https://doi.org/10.1038/s41597-019-0312-2), Artés et al. 2019, European Commission JRC (GWIS), from NASA MODIS. Packaged by [Fireline Atlas](https://github.com/aleetreny/fireline-atlas) | `fires.csv`, `series.json`, `replant.csv` | CC BY 4.0 |
| [RESOLVE Ecoregions 2017](https://ecoregions.appspot.com/), Dinerstein et al. 2017, as [GeoJSON](https://github.com/gentopia/ecoregions-geojson) | `fires.csv`, `series.json`, `replant.csv` | CC BY 4.0 |
| [HYDE 3.5](https://doi.org/10.24416/UU01-F45D44) grazing land, Klein Goldewijk 2023, prepared by [ERW Atlas](https://github.com/hausfath/erw-map) | `replant.csv` | CC BY 4.0 |
| [Global cropland](https://glad.umd.edu/dataset/croplands), Potapov et al. 2022, prepared by [ERW Atlas](https://github.com/hausfath/erw-map) | `replant.csv` | Free to use with citation |
| [GeoNames](https://www.geonames.org), December 2026 | `towns/`, `places.json`, `replant.csv` | CC BY 4.0 |
| [Natural Earth](https://www.naturalearthdata.com) | `basemap.json`, `places.json`, `replant.csv` | Public domain |
| [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), NASA Earth Observatory, Reto Stöckli, August 2004. Tiled by [Hydrotempo](https://github.com/LimpidMaja/hydrotempo-tiles), recoloured by us | `earth/` | Public domain |

What we changed: we selected, combined, rounded and renamed. The scripts show every step.
