<p align="center">
  <a href="https://ramialbatal.github.io/forest-and-fire/"><img src="img/preview.webp" width="100%" alt="The Earth turns once while forest fires glow and fade, from 2002 to 2025"></a>
</p>

<h1 align="center">Forest and Fire</h1>

<p align="center"><b><a href="https://ramialbatal.github.io/forest-and-fire/">Open the live globe</a></b></p>

24 years of forest fires on one globe, and the places where forest could return. It opens with a one-minute story that
asks a simple question: are we on the right track?

- **Fires:** 90,626 forest fires since 2002. Play the years, tap a light for its story, or open a famous season such as
  Canada 2023 with its own numbers.
- **Replant ideas:** 3,120 squares of tropical grazing land where forest could return with a low chance of burning, each
  with its reasons, its CO₂ and its doubts.

Every number on the page explains what it means, how it was worked out, where it comes from, and how sure we are.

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
places, sizes and dates of fires are fairly reliable. CO₂ is a rough estimate, and a single fire could easily be half or
double. Replant ideas are a first filter, never a decision to plant.

## Contributing

Ideas, corrections and better data are very welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Part of
[AI for things that matter](https://ramialbatal.github.io/).

## Licence

Code: [MIT](LICENSE). The data comes from others and keeps their licences, mostly CC BY 4.0, which means you may reuse it
if you name them: see [data/README.md](data/README.md).
