"""Land that burns almost every year: probably grassland or open woodland, so it is shown but never counted.

The rule is the same everywhere: at least a fifth of the land burns in an average year, and fires come in most years.
Dense forest cannot grow back that fast. Grass can.
"""

from functools import cache

import numpy as np

from common import FIRST_YEAR, YEARS, cell, cell_area, smooth, spread
from forest import all_fires

RESOLUTION = 10  # squares per degree, about 11 km
MIN_BURNED_PER_YEAR = 0.20  # share of the land, averaged over the years
MIN_SHARE_OF_YEARS = 0.50  # years in which more than 5% burned


@cache
def burned_share():
    """Share of each square (with its eight neighbours) that burned, per year."""
    fires = all_fires()
    fire, lon, lat, hectares = spread(fires.lon, fires.lat, fires.hectares, per_point=400)
    year = fires.year[fire] - FIRST_YEAR
    row, col = cell(lon, lat, RESOLUTION)
    shape = (180 * RESOLUTION, 360 * RESOLUTION)
    area = smooth(cell_area(RESOLUTION), 3)
    share = np.zeros((YEARS, *shape), "f4")
    for y in range(YEARS):
        now = year == y
        burned = np.bincount(row[now] * shape[1] + col[now], hectares[now], shape[0] * shape[1]).reshape(shape)
        share[y] = np.minimum(smooth(burned, 3) / area, 1)
    return share


def burns_often(first=0, last=YEARS):
    """Grid of squares that burn almost every year, judged on years first to last (counted from 2002)."""
    share = burned_share()[first:last]
    return (share.mean(0) >= MIN_BURNED_PER_YEAR) & ((share > 0.05).mean(0) >= MIN_SHARE_OF_YEARS)


def is_frequent(lon, lat):
    """Whether each point lies on such land."""
    return burns_often()[cell(lon, lat, RESOLUTION)]


def check():
    """Does the label last? Choose places on 2002 to 2013 only, then see what 2014 to 2025 brought."""
    half = YEARS // 2
    chosen, later = burns_often(0, half), burned_share()[half:].mean(0)
    others = (burned_share()[:half].mean(0) > 0.01) & ~chosen
    print("Frequent-fire rule, places chosen on 2002 to 2013 and followed until 2025:")
    print(f"  burned per year later: {later[chosen].mean():.0%}, against {later[others].mean():.0%} elsewhere")
