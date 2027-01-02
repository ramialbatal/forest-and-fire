# Method, checks and limits

How the numbers on the page are made, in the order the scripts run. To rebuild everything:

```sh
pip install -r pipeline/requirements.txt
python pipeline/inputs.py     # about 3 GB on disk, once
python pipeline/build.py      # about 10 minutes, 8 GB of memory
```

Inputs are pinned to exact versions where the publisher allows it. GeoNames and Natural Earth change over time, so a
later rebuild may name a few places differently. The fire and CO₂ numbers do not depend on them.

## 1. Which fires burned forest (`forest.py`)

We start from all 12.6 million fires that GlobFire mapped from 2002 to 2025 (the July 2026 release, which groups burned
land less than 1.1 km and 3 days apart). A fire counts as a forest fire when its
centre lies in a natural forest region. Outside northern and conifer forests, the place must also look like forest in
NASA's Blue Marble picture: dark (brightness below 60 of 255) and greener than red. The threshold was chosen so that
yearly areas per country come close to the forest totals published by GWIS.

## 2. Land that burns almost every year (`frequent.py`)

Some places inside forest regions burn nearly every dry season. Dense forest cannot grow back that fast, so this is
probably grassland or open woodland. The rule: in a square of about 11 km and its neighbours, at least 20% of the land
burns in an average year, and more than 5% burns in at least half of all years. These fires are shown in blue and left
out of every total.

**Check.** Places picked on 2002 to 2013 alone went on to burn 32% of their land a year from 2014 to 2025, against 4% in
other places with fires. The rule marks nothing in Canada, Siberia or southeast Australia.

**Limit.** We have not compared these places with a land cover map. Some are open woodland that others do count as forest.

## 3. CO₂ from fires (`forest.py`, `js/model/carbon.js`)

Hectares burned × tonnes of CO₂ per hectare, one average for each kind of forest:

| Forest | Released, t CO₂ per hectare | Absorbed when healthy, t per hectare a year | Source of the first number |
|---|---|---|---|
| Tropical | 34 | 3.8 | Withey et al. 2018, Silva et al. 2020 |
| Temperate | 95 | 4.0 | van Leeuwen et al. 2014 |
| Mediterranean | 46 | 4.0 | van Leeuwen et al. 2014 |
| Northern, other | 52 | 2.2 | van Leeuwen et al. 2014 |
| Northern, North America | 113 | 2.2 | Veraverbeke et al. 2021, 3.55 kg of carbon per square metre (black spruce) |
| Northern, eastern Siberia | 102 | 2.2 | Delcourt et al. 2025, 3.20 kg of carbon per square metre |

**How they were converted.** The tropical number is CO₂ as published (33.6). van Leeuwen et al. report tonnes of dry plant
matter (58, 27 and 35), and 95, 46 and 52 correspond to 1.64, 1.71 and 1.49 tonnes of CO₂ for each of those. For the last
two rows, about 87% of the carbon is counted as CO₂; the rest leaves as carbon monoxide, methane and smoke. The tropical
number does not take off that part.

**What they stand for.** The spread between single fires is as large as the averages. The Mediterranean number was measured
in chaparral, a shrubland, in the southwestern United States. North America as a whole may be closer to 100 (Potter et al.
2023). The tropical number is only what burns on the day: trees that die later release more than twice as much again over
30 years (Silva et al. 2020).

Absorption is from Harris et al. 2021, spread over FAO forest areas (temperate: over temperate and subtropical forest
together; the newer Gibbs et al. 2025 gives 4.3). After a fire we assume uptake stops and returns evenly over 20 years,
which adds up to 10 lost years. The even return is our own simplification. Amiro et al. 2010 found most burned forests in
North America absorbing again after 10 to 20 years, but releasing CO₂ before that. In the Amazon, Silva et al. 2020 measured
a loss about 25% larger than ours, and Silva et al. 2018 found a quarter less wood even after 31 years. So this is a rough
estimate, not an upper limit.

**Check.** The total is 1.5 billion tonnes a year. Published estimates run from about 1.5 (Chinese Academy of Sciences,
on almost twice the area) to about 3 (van Wees et al. 2022, with deforestation fires), depending on what is counted.

**Limits.** We are at the low end. Peat is not included, so Indonesia 2015 is far too low. Canada 2023 comes out at 1.4
billion tonnes, while Byrne et al. 2024 found about 2.4 billion. Australia 2019-20 comes out at about 3 million hectares of
forest, while Boer et al. 2020 measured 5.8 million in New South Wales and Victoria alone. We have not found the cause yet.
Worldwide, the satellites map only about half of the area that burns, and far less of the low fires under tropical trees
(Boschetti et al. 2019).

## 4. The chance of fire (`risk.py`)

For each square of about 25 km we blend three signals: the share of the square that burned per year, the same for the 3 × 3
squares around it, and for 11 × 11 squares. The weights are learned from 2002 to 2008 against 2009 to 2015. A yearly share
*q* becomes a 30-year chance of 1 − (1 − *q*)³⁰.

**Check.** Predicting 2016 to 2025 from 2002 to 2015, for all suitable grazing land:

| Grade | Predicted chance in 30 years | Rate that really followed | Squares that ended up above 20% |
|---|---|---|---|
| Strong | 2% | 2% | 1% |
| Good | 7% | 7% | 7% |
| Fair | 14% | 12% | 17% |

**Limit.** This assumes the next 30 years resemble the past 24. It also counts only fires the
satellites can see, so the real chance may be higher. The "30% more fire" switch is our own what-if: the UN Environment
Programme expects up to 30% more extreme fires by 2050, and we apply 30% more fire everywhere, starting now.

## 5. Replant ideas (`website_replant.py`)

A square is shown when at least 60% lies in a tropical forest region, at least 20% is grazing land, at most 30% is
cropland, and the chance of fire is at most 20%. That gives 3,120 squares with 85 million hectares of grazing land.

CO₂ uses growth measured in real regrowing forests (Requena Suarez et al. 2019), plus 25% for roots (UN guidance
gives 24 to 27%), minus what fire
takes back: each year the expected share burns and starts again from zero. A unit test compares this formula with
following 40,000 patches of forest year by year.

**Limits.** The real figure could easily be half. In the eastern Amazon, regrowth has been measured at less than half the
speed of the west (Heinrich et al. 2021), and we use one rate for both. We have not checked who owns or lives on the land,
water, soil or laws. Grazing land is modelled (HYDE 3.5), and oil palm, coffee, cocoa and rubber are not in the cropland
map. Nothing is shown outside the tropics, because dark trees in snowy places can warm the planet.

The humid rows average rainforest and moist forest. The dry rate was measured in the Americas only, and the subtropical rate
in Asia only. Dry places with new trees can also warm the planet a little (Hasler et al. 2024), and about 22 of the 85 million
hectares are dry American forest land.

## 6. Names, borders and pictures (`places.py`, `website_basemap.py`)

Each light is named after the closest town of 5,000 people or more within 30 km, otherwise the closest place of any size.
The satellite picture is from August 2004 and recoloured, so forest cleared since then still looks green.

## Sources

Links to every study named here are on the page, under "Where do these numbers come from?":
https://ramialbatal.github.io/forest-and-fire/#sources. Only used here:
[Potter et al. 2023](https://doi.org/10.5194/bg-20-2785-2023).
