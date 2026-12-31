"""Writes data/fires.csv, data/places.json and data/series.json: the lights, their names, and the yearly bars."""

from datetime import date, timedelta

import numpy as np

import forest
import frequent
from common import DATA, FIRST_YEAR, SOUTH_AMERICA, TROPICAL_WET, YEARS, biome_grid, cell, write_csv, write_json
from places import closest_town, province

MIN_HECTARES = 1000  # smaller fires count in the totals but get no light of their own
MONTHS = YEARS * 12


def in_amazon(fires):
    """The Amazon here means its rainforest regions, across all countries."""
    wet = biome_grid(dict.fromkeys(TROPICAL_WET, 1))[cell(fires.lon, fires.lat, 20)] > 0
    box = (fires.lon > -79) & (fires.lon < -44) & (fires.lat > -17) & (fires.lat < 9)
    return wet & box & np.isin(fires.country, SOUTH_AMERICA)


def regions(fires):
    """The regions with their own view on the map. Their keys match js/regions.js."""
    return {
        "world": np.ones(len(fires), bool),
        "south-america": np.isin(fires.country, SOUTH_AMERICA),
        "canada": fires.country == "CA",
        "australia": fires.country == "AU",
        "siberia": (fires.country == "RU") & (fires.lon > 60),
        "indonesia": fires.country == "ID",
        "amazon": in_amazon(fires),
    }


def month_of(days):
    """Month number (0 is January 2002) for each day number."""
    first = date(FIRST_YEAR, 1, 1)
    calendar = [first + timedelta(d) for d in range(int(days.max()) + 1)]
    lookup = np.array([(d.year - FIRST_YEAR) * 12 + d.month - 1 for d in calendar])
    return np.minimum(lookup[days], MONTHS - 1)


def write():
    fires, kind = forest.forest_fires()
    often = frequent.is_frequent(fires.lon, fires.lat)
    co2 = forest.RELEASED[kind] * fires.hectares
    month = month_of(fires.start)

    series = {}
    for name, inside in regions(fires).items():
        counted = inside & ~often
        area = np.bincount(month[counted], fires.hectares[counted], MONTHS) / 1e3
        released = np.bincount(month[counted], co2[counted], MONTHS) / 1e3
        series[name] = {"area": np.rint(area).astype(int).tolist(), "co2": np.rint(released).astype(int).tolist()}
    write_json(DATA / "series.json", series)

    lights = fires.hectares >= MIN_HECTARES
    order = np.flatnonzero(lights)[np.argsort(fires.start[lights], kind="stable")]
    shown, shown_kind = fires[order], np.where(often[order], 0, kind[order])
    towns = closest_town(shown.lon, shown.lat)
    areas = province(shown.lon, shown.lat, shown.country)
    area_names, town_names = sorted(set(areas) - {""}), sorted({town[0] for town in towns})
    area_index = {name: i for i, name in enumerate(area_names)}
    town_index = {name: i for i, name in enumerate(town_names)}
    write_json(DATA / "places.json", {"areas": area_names, "towns": town_names})
    write_csv(
        DATA / "fires.csv",
        "lon100 lat100 start days hectares country area town town_km town_direction kind amazon".split(),
        zip(
            np.rint(shown.lon * 100).astype(int),
            np.rint(shown.lat * 100).astype(int),
            shown.start,
            shown.end - shown.start + 1,
            shown.hectares.astype(int),
            shown.country,
            (area_index.get(area, "") for area in areas),
            (town_index[town[0]] for town in towns),
            (town[1] for town in towns),
            (town[2] for town in towns),
            shown_kind,
            in_amazon(shown).astype(int),
            strict=True,
        ),
    )

    counted = ~often
    area, released = fires.hectares[counted].sum(), co2[counted].sum()
    light_share = fires.hectares[lights & counted].sum() / area
    print(f"Forest fires counted: {counted.sum():,}")
    print(f"  shown as lights: {(lights & counted).sum():,} ({light_share:.0%} of the area)")
    print(f"  average year: {area / YEARS / 1e6:.1f} million ha, {released / YEARS / 1e9:.2f} billion t CO₂")
    print(f"Lights on land that burns almost every year: {(lights & often).sum():,}")
    print(f"  left out of the totals: {fires.hectares[often].sum() / YEARS / 1e6:.1f} million ha a year")
