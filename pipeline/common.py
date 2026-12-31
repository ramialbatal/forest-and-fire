"""Shared pieces: where files live, how the world is cut into squares, and the forest types.

Every grid in this project is a plain latitude/longitude grid that starts at the north pole and 180° west.
"Resolution" always means squares per degree, so resolution 4 is a 0.25 degree grid (about 28 km at the equator).
"""

import csv
import json
from functools import cache
from pathlib import Path

import cairocffi as cairo
import numpy as np
from scipy.ndimage import uniform_filter
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
INPUTS = ROOT / "pipeline" / "inputs"  # downloads, never committed
DATA = ROOT / "data"  # what the website loads

FIRST_YEAR, YEARS = 2002, 24
KM_PER_DEGREE = 111.32
EARTH_RADIUS_KM = 6371

# Biome numbers in RESOLVE Ecoregions 2017.
TROPICAL_WET = {1}
TROPICAL = {1, 2, 3, 14}  # wet, dry, conifer, mangrove
TEMPERATE = {4, 5}  # broadleaf, conifer
MEDITERRANEAN = {12}
NORTHERN = {6}

SOUTH_AMERICA = "AR BO BR CL CO EC GF GY PE PY SR UY VE".split()


# ---------------------------------------------------------------- grids


def cell(lon, lat, resolution):
    """Row and column of each point on a grid with this many squares per degree."""
    rows, cols = 180 * resolution, 360 * resolution
    row = np.clip(((90 - np.asarray(lat)) * resolution).astype(int), 0, rows - 1)
    col = ((np.asarray(lon) + 180) * resolution).astype(int) % cols
    return row, col


def cell_area(resolution):
    """Hectares in every square. Squares shrink towards the poles."""
    lat = 90 - (np.arange(180 * resolution) + 0.5) / resolution
    hectares = np.cos(np.radians(lat)) * (KM_PER_DEGREE / resolution) ** 2 * 100
    return np.repeat(hectares[:, None], 360 * resolution, axis=1)


def shrink(grid, factor):
    """Average blocks of factor x factor squares into one."""
    rows, cols = grid.shape
    return grid.reshape(rows // factor, factor, cols // factor, factor).mean((1, 3))


def smooth(grid, size):
    """Moving average over size x size squares, wrapping around the date line."""
    return uniform_filter(grid, size, mode=("nearest", "wrap"))


def spread(lon, lat, hectares, per_point, seed=0):
    """Turn each fire into several points inside a circle of the same area.

    A large fire covers many squares, but the data gives only its centre. Returns the index of the fire each point
    belongs to, the point's position, and the hectares it stands for.
    """
    rng = np.random.default_rng(seed)
    count = np.minimum(400, (hectares / per_point).astype(int) + 1)
    fire = np.repeat(np.arange(len(hectares)), count)
    radius_km = np.sqrt(hectares[fire] * 0.01 / np.pi) * np.sqrt(rng.random(len(fire)))
    angle = rng.random(len(fire)) * 2 * np.pi
    point_lat = lat[fire] + radius_km * np.sin(angle) / KM_PER_DEGREE
    point_lon = lon[fire] + radius_km * np.cos(angle) / (KM_PER_DEGREE * np.cos(np.radians(lat[fire])))
    return fire, point_lon, point_lat, (hectares / count)[fire]


# ---------------------------------------------------------------- drawing shapes onto grids


def trace(ctx, geometry, scale, x0=0.0, y0=0.0):
    """Add a GeoJSON polygon or multipolygon to a cairo path."""
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    for polygon in polygons:
        for ring in polygon:
            for i, point in enumerate(ring):
                (ctx.line_to if i else ctx.move_to)((point[0] + 180) * scale - x0, (90 - point[1]) * scale - y0)
            ctx.close_path()


@cache
def ecoregions():
    """Every ecoregion polygon as (biome number, geometry)."""
    found = []
    for path in sorted((INPUTS / "ecoregions" / "data").glob("*/*.json")):
        for feature in json.loads(path.read_text())["features"]:
            _, dot, biome = feature["properties"]["ID"].partition(".")
            if dot and feature["geometry"]:
                found.append((int(biome), feature["geometry"]))
    return found


def biome_grid(values, resolution=20):
    """Grid with values[biome] inside each listed biome and 0 elsewhere (whole numbers up to 255)."""
    rows, cols = 180 * resolution, 360 * resolution
    surface = cairo.ImageSurface(cairo.FORMAT_A8, cols, rows)
    ctx = cairo.Context(surface)
    ctx.set_antialias(cairo.ANTIALIAS_NONE)
    ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    ctx.set_operator(cairo.OPERATOR_SOURCE)
    for biome, geometry in ecoregions():
        if biome in values:
            ctx.set_source_rgba(0, 0, 0, values[biome] / 255)
            trace(ctx, geometry, resolution)
            ctx.fill()
    return np.frombuffer(surface.get_data(), np.uint8).reshape(rows, -1)[:, :cols].copy()


def natural_earth(layer):
    """Features of one Natural Earth 1:10m layer."""
    return json.loads((INPUTS / "natural-earth" / f"ne_10m_{layer}.geojson").read_text())["features"]


# ---------------------------------------------------------------- distances


def unit_vectors(lon, lat):
    """Points on a sphere of radius 1, so that straight-line neighbours are also neighbours on Earth."""
    lon, lat = np.radians(lon), np.radians(lat)
    return np.column_stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def nearest(tree: cKDTree, lon, lat, k=1):
    """Distance in km and index of the k closest places in the tree."""
    chord, index = tree.query(unit_vectors(lon, lat), k=k)
    return 2 * np.arcsin(chord / 2) * EARTH_RADIUS_KM, index


# ---------------------------------------------------------------- output


def write_csv(path, header, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf8") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(header)
        writer.writerows(rows)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(",", ":"), ensure_ascii=False), encoding="utf8")
