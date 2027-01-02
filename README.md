<p align="center">
  <a href="https://ramialbatal.github.io/forest-and-fire/"><img src="img/preview.webp" width="100%" alt="The Earth turns once while forest fires glow and fade, from 2002 to 2025"></a>
</p>

<h1 align="center">Forest and Fire</h1>

<p align="center">
  <a href="https://ramialbatal.github.io/forest-and-fire/"><img alt="Live globe: open it" src="https://img.shields.io/badge/live_globe-open_it-ff7a3c?style=flat-square"></a>
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-2563eb?style=flat-square"></a>
  <a href="https://github.com/ramialbatal/forest-and-fire/actions/workflows/checks.yml"><img alt="Result of the automatic checks" src="https://img.shields.io/github/actions/workflow/status/ramialbatal/forest-and-fire/checks.yml?branch=main&style=flat-square&label=checks"></a>
  <a href="#data-sources"><img alt="Data: open sources" src="https://img.shields.io/badge/data-open_sources-0e9384?style=flat-square"></a>
  <a href="https://threejs.org"><img alt="Built with three.js" src="https://img.shields.io/badge/built_with-three.js-7c3aed?style=flat-square&logo=threedotjs&logoColor=white"></a>
</p>

24 years of forest fires on one globe, and the places where forest could return. It opens with a one-minute story that
asks a simple question: are we on the right track?

- **Fires:** 90,626 forest fires since 2002. Play the years, tap a light for its story, or open a famous season such as
  Canada 2023 with its own numbers.
- **Replant ideas:** 3,120 squares of tropical grazing land where forest could return with a low chance of burning, each
  with its reasons, its CO₂ and its doubts.

Every number on the page explains what it means, how it was worked out, where it comes from, and how sure we are.

## Data sources

| What | Source |
|---|---|
| Fires, 2002 to 2025 | [GlobFire](https://doi.org/10.1038/s41597-019-0312-2), European Commission JRC, from NASA MODIS satellites, packaged by [Fireline Atlas](https://github.com/aleetreny/fireline-atlas) |
| Forest regions | [RESOLVE Ecoregions 2017](https://ecoregions.appspot.com/), and NASA Blue Marble to see where the land is green |
| Grazing land and cropland | [HYDE 3.5](https://doi.org/10.24416/UU01-F45D44) (Klein Goldewijk) and [Potapov et al. 2022](https://glad.umd.edu/dataset/croplands), prepared by [ERW Atlas](https://github.com/hausfath/erw-map) |
| CO₂ released and absorbed | Published field and satellite studies, [listed by forest type](docs/method.md) |
| How fast forest returns | Requena Suarez et al. 2019 |
| Satellite picture | [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), August 2004, tiled by [Hydrotempo](https://github.com/LimpidMaja/hydrotempo-tiles) |
| Borders, towns and villages | [Natural Earth](https://www.naturalearthdata.com) and [GeoNames](https://www.geonames.org) |

Licences and every column are in [data/README.md](data/README.md). Links for every number on the page
are in "Where do these numbers come from?": https://ramialbatal.github.io/forest-and-fire/#sources

## Run it

There is nothing to build. Serve the folder and open it:

```sh
npm run serve        # then open http://localhost:8000
```

Checks, for contributors:

```sh
npm install          # development tools only; the page itself has no dependencies to install
npm run check        # house style, types, unit tests, and whether the page's words match its data
npx playwright install chromium   # once, for the browser test
npm run smoke        # uses the page like a visitor would, on a phone and a desktop screen
```

## How it is organised

| Folder | What is in it |
|---|---|
| `index.html` | All fixed text: the story, the questions, the explanations |
| `js/model/` | Calculations and wording. Knows nothing about the page, so it is easy to test |
| `js/scene/` | Everything drawn on the globe: camera, Earth, lights, close-up detail, gestures |
| `js/maps/` | The two maps: how their lights look, and what their cards say |
| `js/ui/` | The panel around the globe: timeline, card, windows, story, hint |
| `js/app.js` | Connects the parts |
| `data/` | What the page loads. [Every column explained](data/README.md) |
| `pipeline/` | Python scripts that build `data/` from the raw sources |
| `vendor/` | three.js (only the parts used) and the Outfit font, rebuilt with `npm run vendor` |

**To add a map:** write a colour rule and a class like the ones in `js/maps/`, then add its panel and button to
`index.html` and one line to `maps` in `js/app.js`. Glow, zoom, tapping, outlines and cards work by themselves.

**To add a famous season:** add an entry to `js/regions.js`, the same region to `regions()` in
`pipeline/website_fires.py`, and a `<template>` with its story to `index.html`. The tests tell you if one is missing.

## How it stays fast and safe

- **Little to download at first:** detailed satellite pictures, borders and town names load only when you zoom in, and
  only for the place you look at. Old ones are released again.
- **The graphics card does the work:** all lights are drawn in one go, and playing 24 years only changes one number.
- **No outside servers:** the library, font and data are all in this repository. No cookies, no tracking.
- **Strict security policy:** the browser only accepts files from this site and refuses any script that tries to insert
  HTML.

## Method and limits

[docs/method.md](docs/method.md) explains every step, the checks we ran, and what the numbers cannot tell you. In short:
places and dates of big fires are fairly reliable, sizes are rougher, and small fires are often missing. CO₂ is a rough estimate, and a single fire could easily be half or
double. Replant ideas are a first filter, never a decision to plant.

## Contributing

Ideas, corrections and better data are very welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Part of
[AI for things that matter](https://ramialbatal.github.io/).

## Licence

Code: [MIT](LICENSE). The data comes from others and keeps their licences, mostly CC BY 4.0, which means you may reuse it
if you name them: see [data/README.md](data/README.md).
