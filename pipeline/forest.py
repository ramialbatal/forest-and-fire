"""Which fires burned forest, what kind of forest, and how much CO₂ they released.

"Forest" here means: a natural forest region (RESOLVE Ecoregions), and, outside the northern and temperate conifer
forests, a place that also looks like forest from space: dark, and greener than it is red.
"""

import gzip
import json
from dataclasses import dataclass, fields
from datetime import date
from functools import cache

import numpy as np
from PIL import Image

from common import FIRST_YEAR, INPUTS, MEDITERRANEAN, NORTHERN, TEMPERATE, TROPICAL, YEARS, biome_grid, cell

RESOLUTION = 20  # squares per degree of the forest map, about 5.6 km

# Kinds of forest on the website. 0 is reserved for land that burns almost every year (see frequent.py).
TROPICAL_KIND, TEMPERATE_KIND, MEDITERRANEAN_KIND, NORTHERN_KIND, NORTH_AMERICA_KIND, EAST_SIBERIA_KIND = range(1, 7)
# Tonnes of CO₂ released per hectare burned, by kind. Sources and conversions: docs/method.md, section 3.
# The same numbers live in js/model/carbon.js.
RELEASED = np.array([0, 34, 95, 46, 52, 113, 102])


@dataclass
class Fires:
    """One array per property, one entry per fire."""

    lon: np.ndarray
    lat: np.ndarray
    start: np.ndarray  # days since 1 January 2002
    end: np.ndarray
    hectares: np.ndarray
    country: np.ndarray  # two-letter code
    year: np.ndarray

    def __getitem__(self, chosen):
        return Fires(*(getattr(self, field.name)[chosen] for field in fields(self)))

    def __len__(self):
        return len(self.lon)


def _read(path):
    raw = path.read_bytes()
    return gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw


@cache
def all_fires():
    """Every GlobFire event from 2002 to 2025, about 12.6 million, on any kind of land."""
    fireline = INPUTS / "fireline" / "data" / "processed"
    codes = np.array(json.loads((fireline / "geography" / "countries.json").read_text()))
    record = np.dtype([("id", "<u4"), ("ha", "<u4"), ("start", "<u2"), ("end", "<u2"), ("x", "<u2"), ("y", "<u2")])
    years = []
    for year in range(FIRST_YEAR, FIRST_YEAR + YEARS):
        points = np.frombuffer(_read(INPUTS / "fires" / f"{year}.bin"), record)
        country = np.frombuffer(_read(INPUTS / "countries" / f"{year}.bin"), np.uint8)
        # Points are stored as offsets inside one-degree squares; "grid" lists each square and how many points it has.
        grid = np.array(json.loads((fireline / "global-atlas" / f"{year}.json").read_text())["grid"])
        count = grid[:, 2].astype(int)
        lon = np.repeat(grid[:, 0], count) - 0.5 + points["x"] / 65535
        lat = np.repeat(grid[:, 1], count) - 0.5 + points["y"] / 65535
        assert len(lon) == len(points) == len(country), f"{year}: the three files do not match"
        offset = (date(year, 1, 1) - date(FIRST_YEAR, 1, 1)).days
        start, end = points["start"].astype(int) + offset, points["end"].astype(int) + offset
        years.append((lon, lat, start, end, points["ha"].astype(float), codes[country], np.full(len(points), year)))
    return Fires(*(np.concatenate(column) for column in zip(*years, strict=True)))


@cache
def forest_map():
    """True where we call the land forest."""
    always = biome_grid(dict.fromkeys(NORTHERN | {5}, 1)) > 0  # northern forest and temperate conifers
    if_green = biome_grid(dict.fromkeys(TROPICAL | {4} | MEDITERRANEAN, 1)) > 0
    picture = Image.open(INPUTS / "blue-marble" / "package" / "example" / "img" / "earth-blue-marble.jpg")
    size = (360 * RESOLUTION, 180 * RESOLUTION)
    pixels = np.asarray(picture.convert("RGB").resize(size, Image.BOX)).astype(float)
    red, green = pixels[..., 0], pixels[..., 1]
    brightness = pixels @ [0.30, 0.59, 0.11]
    return always | (if_green & (brightness < 60) & (green > red))


@cache
def forest_fires():
    """The fires that burned forest, and the kind of forest for each."""
    fires = all_fires()
    fires = fires[forest_map()[cell(fires.lon, fires.lat, RESOLUTION)]]
    kinds = dict.fromkeys(TROPICAL, TROPICAL_KIND) | dict.fromkeys(TEMPERATE, TEMPERATE_KIND)
    kinds |= dict.fromkeys(MEDITERRANEAN, MEDITERRANEAN_KIND) | dict.fromkeys(NORTHERN, NORTHERN_KIND)
    kind = biome_grid(kinds)[cell(fires.lon, fires.lat, RESOLUTION)]
    # Northern forests differ: North America and eastern Siberia lose far more carbon from their deep soils.
    kind[(kind == NORTHERN_KIND) & (fires.lon < -30)] = NORTH_AMERICA_KIND
    kind[(kind == NORTHERN_KIND) & (fires.lon > 100)] = EAST_SIBERIA_KIND
    return fires, kind
