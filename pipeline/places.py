"""Town and village names: which ones the map shows, and which one each light is named after."""

import json
import re
import shutil
import unicodedata
from collections import defaultdict
from functools import cache

import numpy as np
from scipy.spatial import cKDTree
from shapely import STRtree, points
from shapely.geometry import shape

from common import DATA, INPUTS, natural_earth, nearest, unit_vectors, write_json

SETTLEMENTS = {"PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5", "PPLC", "PPLG", "PPLL", "PPLS", "PPLF", "PPLR"}
MIN_TOWN = 500  # people; smaller places count as villages
VILLAGE_GAP_KM = 9  # a village is shown only if nothing else is this close
UNTIDY_NAME = re.compile(r"\d|\(|^.{1,2}$|^.{23,}$")
KNOWN_TOWN, KNOWN_WITHIN_KM = 5000, 30  # lights prefer a town people may have heard of

SQUARE = 15  # degrees per file of towns
OWN_FILE_BYTES = 60_000  # squares with fewer bytes share a file with others


def _plain(name):
    """Lower-case letters and digits only, without accents, to compare spellings."""
    return "".join(c for c in unicodedata.normalize("NFKD", name.lower()) if c.isalnum())


@cache
def cities():
    """The 7,342 best known places (Natural Earth): name, longitude, latitude, rank (0 is best known)."""
    found = []
    for feature in natural_earth("populated_places_simple"):
        lon, lat = feature["geometry"]["coordinates"][:2]
        found.append((feature["properties"]["name"], round(lon, 2), round(lat, 2), feature["properties"]["scalerank"]))
    return sorted(found, key=lambda city: city[3])


def _geonames():
    """Populated places from GeoNames: name, longitude, latitude, people, length of its alternative names, type."""
    with (INPUTS / "geonames" / "allCountries.txt").open(encoding="utf8") as lines:
        for line in lines:
            f = line.rstrip("\n").split("\t")
            if f[6] == "P" and f[7] in SETTLEMENTS:
                yield f[1], float(f[5]), float(f[4]), int(f[14] or 0), len(f[3]), f[7]


def _tree(places):
    return cKDTree(unit_vectors([p[1] for p in places], [p[2] for p in places]))


@cache
def towns():
    """Every other town of 500 people or more, plus villages where the map would otherwise be empty."""
    large, small = [], []
    for place in _geonames():
        (large if place[3] >= MIN_TOWN else small).append(place)

    # Towns: skip those already in the list of cities under the same or a similar name.
    known = [_plain(city[0]) for city in cities()]
    km, index = nearest(_tree(cities()), [p[1] for p in large], [p[2] for p in large], k=4)
    chosen, taken = [], defaultdict(list)
    order = sorted(range(len(large)), key=lambda i: -large[i][3])
    for i in order:
        place, name = large[i], _plain(large[i][0])
        if km[i, 0] < 3 or any(d < 38 and known[j][:6] == name[:6] for d, j in zip(km[i], index[i], strict=True)):
            continue
        near = taken[name[:7]]
        if name and any(abs(place[1] - x) < 0.25 and abs(place[2] - y) < 0.25 for x, y in near):
            continue
        near.append(place[1:3])
        chosen.append(place)

    # Villages: best documented first, each at least VILLAGE_GAP_KM from everything already shown.
    small = [p for p in small if not UNTIDY_NAME.search(p[0])]
    km, _ = nearest(_tree(cities() + chosen), [p[1] for p in small], [p[2] for p in small])
    small = [p for p, d in zip(small, km, strict=True) if d >= VILLAGE_GAP_KM]
    small.sort(key=lambda p: (not p[5].startswith("PPLA"), -p[3], -min(p[4], 60)))
    position = unit_vectors([p[1] for p in small], [p[2] for p in small]) * 6371
    boxes = defaultdict(list)  # 9 km boxes, so only close neighbours are compared
    around = [(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1)]
    for village, here in zip(small, position, strict=True):
        box = tuple((here // VILLAGE_GAP_KM).astype(int))
        neighbours = (p for step in around for p in boxes.get(tuple(np.add(box, step)), ()))
        if all(((here - p) ** 2).sum() >= VILLAGE_GAP_KM**2 for p in neighbours):
            boxes[box].append(here)
            chosen.append(village)
    return [place[:4] for place in chosen]


def write_towns():
    """Save the towns in 15 degree squares, largest first. Returns which file holds which square."""
    shutil.rmtree(DATA / "towns", ignore_errors=True)
    squares = defaultdict(list)
    for name, lon, lat, people in towns():
        col, row = min(23, int((lon + 180) // SQUARE)), min(11, int((90 - lat) // SQUARE))
        squares[f"{col}-{row}"].append([name, round(lon * 100), round(lat * 100), people])
    files = defaultdict(dict)
    for square, places in squares.items():
        places.sort(key=lambda p: -p[3])
        size = len(json.dumps(places, separators=(",", ":"), ensure_ascii=False).encode())
        col = int(square.split("-")[0])
        shared = "west" if col < 8 else "middle" if col < 16 else "east"
        files[square if size >= OWN_FILE_BYTES else shared][square] = places
    for name, content in files.items():
        write_json(DATA / "towns" / f"{name}.json", content)
    return {square: name for name, content in files.items() for square in content}


def closest_town(lon, lat):
    """For each point: the town it is named after, the distance in km, and the direction (0 north, 2 east, ...)."""
    everything = [(*city[:3], 1e9) for city in cities()] + towns()
    known = [p for p in everything if p[3] >= KNOWN_TOWN]
    known_km, known_index = nearest(_tree(known), lon, lat)
    any_km, any_index = nearest(_tree(everything), lon, lat)
    result = []
    for x, y, d1, i1, d2, i2 in zip(lon, lat, known_km, known_index, any_km, any_index, strict=True):
        town, km = (known[i1], d1) if d1 <= KNOWN_WITHIN_KM else (everything[i2], d2)
        east = ((x - town[1] + 540) % 360 - 180) * np.cos(np.radians(y))
        direction = round(np.degrees(np.arctan2(east, y - town[2])) / 45) % 8
        result.append((" ".join(town[0].replace(",", " ").split()), round(km), direction))
    return result


@cache
def _provinces():
    features = [f for f in natural_earth("admin_1_states_provinces") if f["geometry"]]
    shapes = [shape(f["geometry"]) for f in features]
    names = [(f["properties"].get("name_en") or f["properties"].get("name") or "").strip() for f in features]
    return shapes, names, [f["properties"]["iso_a2"] for f in features], STRtree(shapes)


def province(lon, lat, country):
    """Province of each point, in the given country. Points just off the coast get the closest one."""
    shapes, names, countries, tree = _provinces()
    here = points(lon, lat)
    found = [""] * len(here)
    settled = np.zeros(len(here), bool)
    for point, i in tree.query(here, predicate="within").T:
        if countries[i] == country[point]:
            found[point], settled[point] = names[i], True
    by_country = defaultdict(list)
    for i, code in enumerate(countries):
        by_country[code].append(i)
    for point in np.flatnonzero(~settled):
        distances = [(shapes[i].distance(here[point]), i) for i in by_country.get(country[point], ())]
        if distances and min(distances)[0] < 0.5:
            found[point] = names[min(distances)[1]]
    return found


def closest_province(lon, lat):
    """Country code and province closest to each point."""
    _, names, countries, tree = _provinces()
    index = tree.query_nearest(points(lon, lat), all_matches=False)[1]
    return [(countries[i], names[i].replace(",", " ")) for i in index]
