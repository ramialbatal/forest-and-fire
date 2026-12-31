"""How likely is a place to burn in the next 30 years?

The yearly risk of a 25 km square is a blend of how much of it burned, and how much of its close and wider surroundings
burned. The weights are learned on early years and tested on later ones.
"""

from functools import cache

import numpy as np
from scipy.optimize import nnls

from common import FIRST_YEAR, TROPICAL, YEARS, biome_grid, cell, cell_area, shrink, smooth, spread
from forest import all_fires

RESOLUTION = 4  # squares per degree, about 28 km at the equator
LARGE_FIRE = 8000  # hectares: fires above this are spread over the squares they cover
FLOOR = 1e-4  # nowhere is completely safe


@cache
def burned_share():
    """Share of each square that burned, per year."""
    fires = all_fires()
    large = fires.hectares >= LARGE_FIRE
    big = fires[large]
    fire, lon, lat, hectares = spread(big.lon, big.lat, big.hectares, per_point=2000)
    burned = np.zeros((YEARS, 180 * RESOLUTION, 360 * RESOLUTION))
    small = fires[~large]
    np.add.at(burned, (small.year - FIRST_YEAR, *cell(small.lon, small.lat, RESOLUTION)), small.hectares)
    np.add.at(burned, (big.year[fire] - FIRST_YEAR, *cell(lon, lat, RESOLUTION)), hectares)
    return np.minimum(burned / cell_area(RESOLUTION), 1).astype("f4")


def _around(share, size):
    """Average over size x size squares, weighted by their real area."""
    area = cell_area(RESOLUTION)
    return smooth(share * area, size) / smooth(area, size)


def _signals(first, last):
    """The three things the forecast looks at: the square itself, 3x3 squares, 11x11 squares."""
    own = burned_share()[first - FIRST_YEAR : last - FIRST_YEAR + 1].mean(0)
    return np.stack([own, _around(own, 3), _around(own, 11)])


@cache
def tropical_share():
    """Share of each square that lies in a tropical forest region."""
    return shrink((biome_grid(dict.fromkeys(TROPICAL, 1)) > 0).astype(float), 20 // RESOLUTION)


@cache
def weights():
    """Learned once: signals from 2002 to 2008 against what burned from 2009 to 2015."""
    tropics = tropical_share() > 0.5
    signals = _signals(2002, 2008)
    happened = burned_share()[2009 - FIRST_YEAR : 2016 - FIRST_YEAR].mean(0)
    balance = 1 / np.sqrt(signals[1][tropics] + 0.002)  # stop the few places that burn a lot from drowning the rest
    found, _ = nnls((signals[:, tropics] * balance).T, happened[tropics] * balance)
    return found


def yearly_risk():
    """Expected share of each square that burns in a year, using all years."""
    return np.tensordot(weights(), _signals(FIRST_YEAR, FIRST_YEAR + YEARS - 1), 1) + FLOOR


def chance_30_years(yearly):
    """Chance that a given spot burns at least once in 30 years."""
    return 1 - (1 - np.asarray(yearly)) ** 30


def check(chosen):
    """Predict 2016 to 2025 from 2002 to 2015.

    Run it on every suitable square, not only on those that passed the fire limit: that limit was set with all years,
    so using it here would let the test peek at the answer.
    """
    predicted = chance_30_years(np.tensordot(weights(), _signals(2002, 2015), 1) + FLOOR)
    happened = burned_share()[2016 - FIRST_YEAR :].mean(0)
    for name, low, high in (("Strong", 0, 0.05), ("Good", 0.05, 0.1), ("Fair", 0.1, 0.2)):
        band = chosen & (predicted >= low) & (predicted < high)
        rate = chance_30_years(happened[band].mean())
        over = (chance_30_years(happened[band]) > 0.2).mean()
        print(f"{name}: predicted {predicted[band].mean():.0%} in 30 years, really burned at a rate of {rate:.0%}")
        print(f"  squares that ended up above 20%: {over:.0%}")
