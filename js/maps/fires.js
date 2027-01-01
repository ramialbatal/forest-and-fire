// The map of fires: how the lights look over time, and what a card says about a fire.

import { MONTHS, dateOf, formatDate } from "../model/calendar.js";
import { FOREST_KINDS, NOT_COUNTED, YEARS_LOST, carsFor } from "../model/carbon.js";
import {
  comparePlace, describeArea, describePlace, formatCount, formatHectares, formatTonnes, withCommas,
} from "../model/words.js";
import { FREQUENT, HIDDEN, Lights, NORMAL, makeLightData } from "../scene/lights.js";

/** look.x is the day a fire started, look.y how many days it lasted. */
const COLOUR_RULE = `
  bool frequent = flag == ${FREQUENT}.0;
  float age = day - look.x, since = age - look.y;
  if (age < 0.0 || flag == ${HIDDEN}.0 || (frequent && frequentShown < 0.5)) { hide(); return; }
  if (since <= 0.0) {                                    // burning now: cream
    float grown = clamp(age / max(look.y, 1.0), 0.0, 1.0);
    vColor = vec3(1.0, 0.744, 0.428); vAlpha = 0.8; vHot = 1.0; size *= (0.75 + 0.6 * grown) * 1.3;
  } else if (since < 60.0) {                             // just ended: orange
    float t = since / 60.0;
    vColor = mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.27, 0.30), t); vAlpha = mix(0.85, 0.55, t); size *= mix(1.4, 1.0, t);
  } else if (since < 365.0) {                            // past year: red to pink
    float t = (since - 60.0) / 305.0;
    vColor = mix(vec3(1.0, 0.20, 0.36), vec3(0.75, 0.14, 0.42), t); vAlpha = mix(0.5, 0.22, t);
  } else {                                               // older: fading purple
    vColor = vec3(0.62, 0.16, 0.42); vAlpha = max(0.045, 0.17 * exp(-(since - 365.0) / 900.0)); size *= 0.8;
  }
  if (frequent) { vColor = vec3(0.36, 0.45, 0.72); vAlpha = min(0.5, vAlpha) * mix(0.22, 0.6, vClose); vHot = 0.0; size *= 0.8; }`;

const MERGED = 300_000; // hectares; fires mapped this large are probably several that met

/** @param {import("../data.js").Fire} fire */
const flagOf = (fire) => (fire.kind === NOT_COUNTED ? FREQUENT : NORMAL);

/** How long ago the fire was, seen from the chosen day. @param {import("../data.js").Fire} fire @param {number} day */
function describeAge(fire, day) {
  const since = Math.round(day - (fire.start + fire.days - 1));
  if (since <= 0) return "Still burning on this date";
  if (since < 60) return `Ended ${since} ${since === 1 ? "day" : "days"} before this date`;
  if (since < 730) return `Ended ${Math.round(since / 30.4)} months before this date`;
  return `Ended ${Math.floor(since / 365.25)} years before this date`;
}

/** @param {import("../data.js").Fire} fire @param {number} day @returns {import("../ui/card.js").CardContent} */
function fireCard(fire, day) {
  const kind = FOREST_KINDS[fire.kind];
  const { month, year } = dateOf(fire.start);
  const story = `In ${MONTHS[month]} ${year}, this fire burned ${comparePlace(fire.hectares)}.`;
  const shared = {
    title: describePlace(fire.town, fire.townKm, fire.townDirection),
    place: describeArea(fire.area, fire.country),
    size: formatHectares(fire.hectares),
    dates: `${formatDate(fire.start)} to ${formatDate(fire.start + fire.days - 1)}`,
    duration: `(${fire.days} ${fire.days === 1 ? "day" : "days"})`,
    age: describeAge(fire, day),
  };

  if (fire.kind === NOT_COUNTED) {
    return {
      ...shared,
      note: "Burns almost every year",
      sentence: `${story} The land here burns almost every year, so it is probably grassland or open woodland, not dense forest.`,
      numbers: [{ value: "Not counted", label: "in the bars or the CO₂", sheet: "tip-frequent" }],
      sections: [
        {
          title: "Why we think so",
          text: "On average, at least a fifth of the land around here burned each year from 2002 to 2025, and fires came in most years. Dense forest cannot grow back that fast. Grass can.",
        },
        {
          title: "Why we do not count it",
          text: "What burns each year is mostly grass and dry leaves. That releases far less CO₂ than a forest fire, and much of it is taken in again when the grass regrows. Counting it as forest would make the totals too high.",
        },
        {
          title: "How sure are we?",
          text: "Fairly sure that it burns this often. Less sure what grows here, because we have not checked it on a land cover map. Some of these places are open woodland with real trees, where fire can still do harm.",
        },
      ],
    };
  }

  const released = fire.hectares * kind.released;
  const missed = fire.hectares * kind.absorbed * YEARS_LOST;
  const hectares = withCommas(fire.hectares);
  return {
    ...shared,
    sentence: `${story} It released as much CO₂ as ${formatCount(carsFor(released))} cars do in a year.`,
    remark: fire.hectares >= MERGED ? "Mapped as one fire, but probably many that merged." : undefined,
    numbers: [
      { value: `~${formatTonnes(released)}`, label: "CO₂ released", sheet: "tip-fire-released" },
      { value: `~${formatTonnes(missed)}`, label: "not absorbed while it recovers", sheet: "tip-fire-missed" },
    ],
    sections: [
      {
        title: "CO₂ released",
        text: `A fire in standing ${kind.name} forest releases about ${kind.released} tonnes of CO₂ per hectare on average${kind.name === "northern" ? ", much of it from the soil" : ""}. Times ${hectares} hectares, that is about ${formatTonnes(released)}. Felled or peat forest releases far more.`,
      },
      {
        title: "CO₂ not absorbed",
        text: [
          `1. Healthy forest like this absorbs about ${kind.absorbed} tonnes of CO₂ per hectare a year.`,
          `2. We assume that stops after the fire and comes back evenly over 20 years. That adds up to ${YEARS_LOST} full years lost. Some forests need much longer.`,
          `3. ${kind.absorbed} × ${YEARS_LOST} years × ${hectares} hectares is about ${formatTonnes(missed)}. It could be lower, because many trees survive, or higher, because dying trees keep releasing CO₂ for years.`,
          "Why is a new forest's number so much bigger? A young forest builds its trunks from nothing and grows fast. This is a pause in a forest that already stands. If it is cleared after the fire, the loss is far larger than shown.",
        ].join("\n"),
      },
      {
        title: "How sure are we?",
        text: "The place and dates come from satellites and are fairly reliable for big fires. The size is rougher. The CO₂ is a rough estimate and could easily be half or double.",
      },
    ],
  };
}

export class FiresMap {
  id = "fires";
  word = "fire";
  title = "Where are forests burning?";
  view = { lon: -59, lat: -13, zoom: 1 };
  /** @type {Lights | null} */
  lights = null;
  /** @type {import("../data.js").Fire[]} */
  #fires = [];
  #view;
  #day;
  #load;

  /** @param {import("../scene/view.js").View} view @param {() => number} day the chosen day @param {() => Promise<import("../data.js").Fire[]>} load */
  constructor(view, day, load) {
    this.#view = view;
    this.#day = day;
    this.#load = load;
  }

  async load() {
    this.#fires = await this.#load();
    const data = makeLightData(this.#fires, (fire) => ({ ...fire, look: [fire.start, fire.days], flag: flagOf(fire) }));
    this.lights = new Lights(this.#view, data, COLOUR_RULE);
  }

  /** Show one region only, or everything with null. @param {import("../regions.js").Region | null} region */
  showRegion(region) {
    this.lights?.setFlags((i) => (region && !region.contains(this.#fires[i]) ? HIDDEN : flagOf(this.#fires[i])));
  }

  /** Which lights can be tapped: see Lights.under. @param {number} i */
  tier = (i) => {
    const fire = this.#fires[i];
    const since = this.#day() - fire.start - fire.days;
    if (since < -fire.days || this.lights?.data.flags[i] === HIDDEN) return -1;
    if (since > 730 && this.#view.zoom < 4) return -1; // too faint to notice from far away
    return since > 365 || fire.kind === NOT_COUNTED ? 1 : 0;
  };

  /** @param {number} i */
  card(i) {
    return fireCard(this.#fires[i], this.#day());
  }
}
