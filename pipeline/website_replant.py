"""Writes data/replant.csv: grazing land where tropical forest could return with a low chance of burning."""

from functools import cache

import numpy as np
import rasterio
from PIL import Image
from shapely import STRtree, points
from shapely.geometry import shape

import risk
from common import DATA, FIRST_YEAR, INPUTS, TROPICAL, cell_area, ecoregions, shrink, write_csv
from places import closest_province, closest_town

MIN_FOREST_REGION, MIN_PASTURE, MAX_CROPS = 0.6, 0.2, 0.3  # shares of the square
MAX_CHANCE = 0.25  # the website hides everything above 20%; a little more is kept for comparison
ROWS, COLS = 180 * risk.RESOLUTION, 360 * risk.RESOLUTION


@cache
def pasture():
    """Grazing land per 1/12 degree square, as a share (HYDE, prepared by ERW Atlas)."""
    with rasterio.open(INPUTS / "erw" / "data" / "interim" / "pasture_frac.tif") as grid:
        return grid.read(1) / 1e4


def crops():
    """Cropland per 0.25 degree square, as a share (Potapov et al. 2022, prepared by ERW Atlas)."""
    texture = np.asarray(Image.open(INPUTS / "erw" / "src" / "textures" / "tex2.png"))[..., 0] / 255
    with rasterio.open(INPUTS / "erw" / "data" / "interim" / "crop_mix.tif") as grid:
        place = grid.transform
    # The texture stops short of the poles, so look up the value at the centre of every 0.05 degree square.
    row = np.floor((90 - (np.arange(ROWS * 5) + 0.5) / 20 - place.f) / place.e).astype(int)
    col = np.floor((-180 + (np.arange(COLS * 5) + 0.5) / 20 - place.c) / place.a).astype(int)
    inside = (row >= 0) & (row < texture.shape[0])
    values = texture[np.clip(row, 0, texture.shape[0] - 1)][:, np.clip(col, 0, texture.shape[1] - 1)]
    return shrink(np.where(inside[:, None], values, 0), 5)


def position(row, col):
    """Where to draw the light: pulled towards the grazing land inside the square, with a small nudge.

    Without this, the lights would line up in a stiff grid.
    """
    inner = pasture()[row * 3 : row * 3 + 3, col * 3 : col * 3 + 3]
    seed = row * COLS + col
    tie_break = 1e-6 * np.random.default_rng(seed).random((3, 3))
    best_row, best_col = np.unravel_index(np.argmax(inner + tie_break), (3, 3))
    weight = inner / inner.sum()
    mean_col, mean_row = (weight * np.arange(3)[None]).sum(), (weight * np.arange(3)[:, None]).sum()
    nudge = np.random.default_rng(seed + 9).uniform(-0.03, 0.03, 2)
    lon = -180 + (col * 3 + 0.6 * mean_col + 0.4 * best_col + 0.5) / 12 + nudge[0]
    lat = 90 - (row * 3 + 0.6 * mean_row + 0.4 * best_row + 0.5) / 12 + nudge[1]
    return lon, lat


def growth_kind(lon, lat):
    """Which row of the growth table applies (GROWTH in js/model/carbon.js), by forest type and continent."""
    regions = [(biome, shape(geometry).buffer(0)) for biome, geometry in ecoregions() if biome in TROPICAL]
    index = STRtree([region for _, region in regions]).nearest(points(lon, lat))
    biome = np.array([biome for biome, _ in regions])[index]
    humid = np.select([lon < -30, lon < 60], [0, 1], 2)  # Americas, Africa, Asia-Pacific
    kind = np.select([biome == 2, biome == 3], [3, 4], humid)  # dry tropics, tropical conifers
    return np.where((np.abs(lat) > 23.5) & (biome != 2), 5, kind)  # subtropics


def write():
    grazing, farmed = shrink(pasture(), 3), crops()
    yearly = risk.yearly_risk()
    suitable = (risk.tropical_share() >= MIN_FOREST_REGION) & (grazing >= MIN_PASTURE) & (farmed <= MAX_CROPS)
    chance = risk.chance_30_years(yearly)
    rows, cols = np.where(suitable & (chance < MAX_CHANCE))
    lon, lat = np.array([position(r, c) for r, c in zip(rows, cols, strict=True)]).T
    area = cell_area(risk.RESOLUTION)

    lines = []
    columns = zip(
        rows, cols, lon, lat, closest_province(lon, lat), closest_town(lon, lat), growth_kind(lon, lat), strict=True
    )
    for row, col, x, y, (country, province), (town, km, direction), kind in columns:
        burned = risk.burned_share()[:, row, col]
        lines.append(
            [
                round(x * 100),
                round(y * 100),
                round(yearly[row, col] * 1e6),
                int((burned >= 0.01).sum()),
                round(float(burned.max()) * 1000),
                FIRST_YEAR + int(burned.argmax()),
                round(grazing[row, col] * area[row, col]),
                round(grazing[row, col] * 100),
                round(farmed[row, col] * 100),
                country,
                province,
                town,
                km,
                direction,
                kind,
            ]
        )
    header = (
        "lon100 lat100 burn_ppm_per_year serious_fire_years worst_permille worst_year pasture_ha pasture_pct crop_pct "
        "country area town town_km town_direction growth"
    )
    write_csv(DATA / "replant.csv", header.split(), lines)

    shown = suitable & (chance <= 0.2)
    print(
        f"Replant ideas: {shown.sum():,} squares, {(grazing * area)[shown].sum() / 1e6:.0f} million ha of grazing land"
    )
    risk.check(suitable)
