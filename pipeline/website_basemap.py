"""Writes the background: borders and city names (data/basemap.json) and the recoloured satellite picture."""

import shutil
from functools import partial
from multiprocessing import Pool

import cairocffi as cairo
import numpy as np
from PIL import Image, ImageFilter
from shapely.geometry import shape

from common import DATA, INPUTS, natural_earth, trace, write_json
from places import cities, write_towns

TILE = 512  # pixels per side of the source tiles
EARTH = DATA / "earth"

# Satellite brightness and the colour it becomes: dark forest turns deep green, bright open land turns slate.
BRIGHTNESS = [0, 0.07, 0.13, 0.18, 0.24, 0.34, 0.6, 1]
COLOURS = np.array(
    [
        [0.020, 0.110, 0.120],
        [0.032, 0.165, 0.170],
        [0.046, 0.215, 0.212],
        [0.105, 0.200, 0.226],
        [0.205, 0.232, 0.300],
        [0.240, 0.260, 0.330],
        [0.285, 0.300, 0.370],
        [0.420, 0.450, 0.530],
    ]
)
SEA = np.array([0.030, 0.043, 0.094])


def lines(layer, tolerance):
    """Border lines as [start x, start y, then steps], in hundredths of a degree (about 1 km)."""
    packed = []
    for feature in natural_earth(layer):
        if not feature["geometry"]:
            continue
        simple = shape(feature["geometry"]).simplify(tolerance)
        for line in getattr(simple, "geoms", [simple]):
            points = [(round(x * 100), round(y * 100)) for x, y in line.coords]
            steps = [*points[0]]
            for a, b in zip(points, points[1:], strict=False):
                if a != b:
                    steps += [b[0] - a[0], b[1] - a[1]]
            if len(steps) > 2:
                packed.append(steps)
    return packed


def source(level, col, row, count):
    """count x count satellite tiles, joined into one picture."""
    joined = Image.new("RGB", (TILE * count, TILE * count))
    for x in range(count):
        for y in range(count):
            path = INPUTS / "tiles" / "earth" / str(level) / f"{col + x}_{row + y}.webp"
            if path.exists():
                joined.paste(Image.open(path).convert("RGB"), (TILE * x, TILE * y))
    return joined


def cover(shapes, col, row, size, world_width):
    """How much of each pixel the shapes cover (0 to 1), for one tile of a world this many pixels wide."""
    scale = world_width / 360
    west, north = col * size / scale - 180, 90 - row * size / scale
    east, south = west + size / scale, north - size / scale
    surface = cairo.ImageSurface(cairo.FORMAT_A8, size, size)
    ctx = cairo.Context(surface)
    ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    for geometry, (left, bottom, right, top) in shapes:
        if right > west and left < east and top > south and bottom < north:
            trace(ctx, geometry, scale, col * size, row * size)
            ctx.fill()
    return np.frombuffer(surface.get_data(), np.uint8).reshape(size, -1)[:, :size] / 255


def _shapes(layer, max_rank=None):
    found = []
    for feature in natural_earth(layer):
        if feature["geometry"] and (max_rank is None or (feature["properties"].get("scalerank") or 0) <= max_rank):
            found.append((feature["geometry"], shape(feature["geometry"]).bounds))
    return found


def water(col, row, size, world_width, land, lakes):
    return 1 - cover(land, col, row, size, world_width) * (1 - cover(lakes, col, row, size, world_width))


def recolour(picture, wet):
    """Night-map colours, and how much of the picture is land."""
    picture = picture.filter(ImageFilter.UnsharpMask(2, 110, 1))
    pixels = np.asarray(picture).astype("f4") / 255
    red, green, blue = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    brightness = 0.30 * red + 0.59 * green + 0.11 * blue
    greenness = np.clip((green - (red + blue) / 2) / (brightness + 0.04) * 2.2, 0, 1)
    value = brightness - 0.055 * greenness
    colour = np.dstack([np.interp(value, BRIGHTNESS, COLOURS[:, c]) for c in range(3)])
    blue_water = np.clip((blue - np.maximum(red * 1.25, green * 1.12) - 0.03) / 0.07, 0, 1)
    sea = np.maximum(blue_water, wet)[..., None]
    return Image.fromarray(((colour * (1 - sea) + SEA * sea) * 255).clip(0, 255).astype("u1")), 1 - sea.mean()


def tile(job, land, lakes):
    """One close-up tile, built from 4 x 4 source tiles. Tiles that are only sea are skipped."""
    folder, level, quality, col, row = job
    size = TILE * 4
    wet = water(col, row, size, TILE * 2 ** (level + 1), land, lakes)
    picture, share = recolour(source(level, col * 4, row * 4, 4), wet)
    if share < 0.002:
        return None
    picture.save(EARTH / folder / f"{col}-{row}.webp", quality=quality, method=6)
    return f"{col}-{row}"


def write():
    write_json(
        DATA / "basemap.json",
        {
            "coasts": lines("coastline", 0.015),
            "countries": lines("admin_0_boundary_lines_land", 0.01),
            "provinces": lines("admin_1_states_provinces_lines", 0.015),
            "cities": [[name, round(lon * 100), round(lat * 100), rank] for name, lon, lat, rank in cities()],
        },
    )

    # Two sets of close-up tiles: 45 degrees wide, then 11.25 degrees wide (about 600 m per pixel).
    jobs = [("coarse", 4, 82, col, row) for col in range(8) for row in range(4)]
    # The fine set stops at 56 degrees south: beyond that there is only Antarctica.
    jobs += [("fine", 6, 74, col, row) for col in range(32) for row in range(1, 13)]
    land, lakes = _shapes("land"), _shapes("lakes", max_rank=6)
    for folder in ("coarse", "fine"):
        shutil.rmtree(EARTH / folder, ignore_errors=True)
        (EARTH / folder).mkdir(parents=True)
    with Pool() as pool:
        made = pool.map(partial(tile, land=land, lakes=lakes), jobs, chunksize=2)
    index = {"coarse": [], "fine": []}
    for (folder, *_), name in zip(jobs, made, strict=True):
        if name:
            index[folder].append(name)
    write_json(DATA / "index.json", {"tiles": index, "towns": write_towns()})

    # The whole globe in one picture, 4096 pixels wide.
    world = source(3, 0, 0, 16).crop((0, 0, 8192, 4096)).resize((4096, 2048), Image.LANCZOS)
    wet = np.hstack([water(half, 0, 2048, 4096, land, lakes) for half in range(2)])
    recolour(world, wet)[0].save(EARTH / "globe.jpg", quality=82)
