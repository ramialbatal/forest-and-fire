// The map of replant ideas: grazing land where tropical forest could return with a low chance of burning.

import { CO2_PER_WOOD, GROWTH, HORIZON, MAX_CHANCE, carsFor, chanceOfFire, regrowth } from "../model/carbon.js";
import { describeArea, describePlace, formatChance, formatCount, formatTonnes, withCommas } from "../model/words.js";
import { Lights, makeLightData, uniforms } from "../scene/lights.js";

export const MORE_FIRE = 1.3; // our what-if, inspired by the UN Environment Programme: up to 30% more extreme fires by 2050

/** From strongest to weakest: the highest chance of fire in 30 years, and how we speak about it. */
const GRADES = [
  { below: 0.05, name: "Strong suggestion", fire: "Fire is rare here." },
  { below: 0.1, name: "Good suggestion", fire: "Fire is fairly rare here." },
  { below: MAX_CHANCE, name: "Fair suggestion", fire: "Fire is a risk to watch here." },
  { below: Infinity, name: "Burns too often in this scenario", fire: "It would burn too often in this scenario." },
];
/** @param {number} chance */
const gradeOf = (chance) => GRADES.findIndex(({ below }) => chance < below);

/** look.x is the share of the land that burns in a year. */
const COLOUR_RULE = `
  float chance = 1.0 - pow(1.0 - look.x * fireFactor, ${HORIZON}.0);
  if (chance > ${MAX_CHANCE}) { hide(); return; }
  vAlpha = mix(0.17, 0.85, vClose);
  vColor = chance < ${GRADES[0].below} ? vec3(0.36, 1.0, 0.62) : chance < ${GRADES[1].below} ? vec3(0.06, 0.66, 0.50) : vec3(0.84, 0.80, 0.22);`;

/** What an idea promises when fires are this much more frequent. @param {import("../data.js").Idea} idea @param {number} factor */
const outlook = (idea, factor) => ({
  chance: chanceOfFire(idea.yearly * factor),
  ...regrowth(idea.growth, idea.yearly * factor),
});

/** All ideas that stay under the limit: million hectares, and billion tonnes of CO₂ in 30 years.
 * @param {import("../data.js").Idea[]} ideas @param {number} factor */
export function totals(ideas, factor) {
  let [area, co2] = [0, 0];
  for (const idea of ideas) {
    const { chance, expected } = outlook(idea, factor);
    if (chance > MAX_CHANCE) continue;
    area += idea.hectares / 1e6;
    co2 += (idea.hectares * expected) / 1e9;
  }
  return { area, co2 };
}

/** @param {import("../data.js").Idea} idea @param {number} factor @returns {import("../ui/card.js").CardContent} */
function ideaCard(idea, factor) {
  const now = outlook(idea, factor);
  const grade = GRADES[gradeOf(now.chance)];
  const total = now.expected * idea.hectares;
  const hectares = `${withCommas(Math.round(idea.hectares / 1000) * 1000)} hectares`;
  const burns = idea.yearly * factor * 100;
  const [young, older] = GROWTH[idea.growth].map((wood) => (wood * CO2_PER_WOOD).toFixed(1));
  const worst = `${idea.worstShare < 10 ? idea.worstShare.toFixed(1) : Math.round(idea.worstShare)}% burned`;
  const past = idea.seriousYears === 0
    ? "Past: no serious fire year since 2002"
    : `Past: ${idea.seriousYears} serious fire ${idea.seriousYears === 1 ? "year" : "years"} in 24. The worst was ${idea.worstYear} (${worst})`;
  const [today, worse] = [1, MORE_FIRE].map((f) => formatChance(chanceOfFire(idea.yearly * f)));

  return {
    title: describePlace(idea.town, idea.townKm, idea.townDirection),
    place: describeArea(idea.area, idea.country),
    note: grade.name + (now.chance > MAX_CHANCE ? "" : ", not a real project"),
    size: hectares,
    sentence: `If this grazing land became forest, it could absorb the yearly CO₂ of about ${formatCount(carsFor(total / HORIZON))} cars, on average, every year for 30 years. ${grade.fire}`,
    numbers: [
      { value: `~${formatTonnes(total)} CO₂`, label: "absorbed in 30 years", sheet: "tip-idea-absorbed" },
      { value: now.chance < 0.01 ? "Under 1%" : `~${Math.round(now.chance * 100)}%`, label: "burn chance in 30 years", sheet: "tip-idea-chance" },
    ],
    reasons: [
      { text: "Tropical forest is the natural landscape", mark: "yes" },
      { text: `${idea.pasture}% is estimated to be grazing land`, mark: "yes" },
      { text: past, mark: "yes" },
      { text: `Next 30 years: ${today} chance that a given spot burns, or ${worse} with 30% more fire`, mark: now.chance >= 0.1 ? "careful" : "yes" },
      { text: "No snow: in the humid tropics, new trees almost always cool the planet", mark: "yes" },
      { text: `Not checked: who owns or lives here, water, soil, laws${idea.crops >= 10 ? `. Crops cover ${idea.crops}%` : ""}`, mark: "unknown" },
    ],
    sections: [
      {
        title: "How the chance is worked out",
        text: [
          `1. On average, ${burns.toFixed(2)}% of the land here burns each year${factor > 1 ? " in this scenario" : ""}. This uses 24 years of satellite records for the square, plus a little from its surroundings.`,
          `2. So each spot has a ${(100 - burns).toFixed(2)}% chance of escaping fire in any one year.`,
          `3. Multiply that by itself 30 times, once per year, and what is left is the chance of never burning. The rest, ${formatChance(now.chance)}, is the chance of burning at least once. A "serious fire year" means at least 1% of the square burned.`,
        ].join("\n"),
      },
      {
        title: "How the CO₂ is worked out",
        text: [
          `1. Forest returning on this kind of land absorbs about ${young} tonnes of CO₂ per hectare a year for 20 years, then about ${older}. That is ${Math.round(now.undisturbed)} tonnes per hectare after 30 years without fire.`,
          "2. Each year the share above burns. We assume it loses everything and starts again from zero.",
          `3. That leaves about ${Math.round(now.expected)} tonnes per hectare, so fire takes back ${formatChance(now.lostToFire)}.`,
          `4. Multiply by the ${hectares} of grazing land. This is what would happen if all of it became forest, which is unlikely in practice.`,
        ].join("\n"),
      },
      {
        title: "How sure are we?",
        text: "Not very. The CO₂ could easily be half, and nobody has checked the land itself. This is a place to look at more closely, not a decision to plant.",
      },
    ],
  };
}

export class ReplantMap {
  id = "replant";
  word = "idea";
  title = "Where could forests return?";
  view = { lon: -62, lat: -4, zoom: 1 };
  /** 1 for fire as today, MORE_FIRE for the other scenario. */
  factor = 1;
  /** @type {Lights | null} */
  lights = null;
  /** @type {import("../data.js").Idea[]} */
  #ideas = [];
  #view;
  #load;

  /** @param {import("../scene/view.js").View} view @param {() => Promise<import("../data.js").Idea[]>} load */
  constructor(view, load) {
    this.#view = view;
    this.#load = load;
  }

  async load() {
    this.#ideas = await this.#load();
    this.lights = new Lights(this.#view, makeLightData(this.#ideas, (idea) => ({ ...idea, look: [idea.yearly, 0] })), COLOUR_RULE);
  }

  /** @param {number} factor */
  setFactor(factor) {
    this.factor = uniforms.fireFactor.value = factor;
  }

  get totals() {
    return totals(this.#ideas, this.factor);
  }

  /** Which lights can be tapped: see Lights.under. @param {number} i */
  tier = (i) => (chanceOfFire(this.#ideas[i].yearly * this.factor) > MAX_CHANCE ? -1 : 0);

  /** @param {number} i */
  card(i) {
    return ideaCard(this.#ideas[i], this.factor);
  }
}
