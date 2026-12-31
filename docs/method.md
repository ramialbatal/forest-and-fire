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

We start from all 12.6 million fires that GlobFire mapped from 2002 to 2025. A fire counts as a forest fire when its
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
| Northern, North America | 113 | 2.2 | field averages, 3.55 kg of carbon per square metre |
| Northern, eastern Siberia | 102 | 2.2 | Delcourt et al. 2025 |

Absorption is from Harris et al. 2021, spread over FAO forest areas. After a fire we assume uptake stops and returns
evenly over 20 years (Amiro et al. 2010), which adds up to 10 lost years. That is an upper limit, because many trees
survive.

**Check.** The total is 1.5 billion tonnes a year. Published estimates for forest fires run from about 1.5 to 1.9.

**Limits.** We are at the low end. Peat is not included, so Indonesia 2015 is far too low. Canada 2023 comes out at 1.4
billion tonnes, while Byrne et al. 2024 found over 2 billion.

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

**Limit.** This assumes the next 30 years resemble the past 24. The "30% more fire" switch follows the UN Environment
Programme's outlook for 2050, applied evenly everywhere.

## 5. Replant ideas (`website_replant.py`)

A square is shown when at least 60% lies in a tropical forest region, at least 20% is grazing land, at most 30% is
cropland, and the chance of fire is at most 20%. That gives 3,120 squares with 85 million hectares of grazing land.

CO₂ uses growth measured in real regrowing forests (Requena Suarez et al. 2019), plus 25% for roots, minus what fire
takes back: each year the expected share burns and starts again from zero. A unit test compares this formula with
following 40,000 patches of forest year by year.

**Limits.** The real figure could easily be half. In the eastern Amazon, regrowth has been measured at less than half the
speed of the west (Heinrich et al. 2021), and we use one rate for both. We have not checked who owns or lives on the land,
water, soil or laws. Nothing is shown outside the tropics, because dark trees in snowy places can warm the planet.

## 6. Names, borders and pictures (`places.py`, `website_basemap.py`)

Each light is named after the closest town of 5,000 people or more within 30 km, otherwise the closest place of any size.
The satellite picture is from August 2004 and recoloured, so forest cleared since then still looks green.
