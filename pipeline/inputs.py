"""Step 1: download the raw data, pinned to exact versions wherever the publisher allows it.

    python pipeline/inputs.py

About 3 GB on disk, once. Everything lands in pipeline/inputs, which git ignores.
"""

import hashlib
import subprocess
import tarfile
import urllib.request
import zipfile

from common import INPUTS

# Git repositories: folder, address, commit, and the only paths we need from it.
REPOSITORIES = [
    (
        "ecoregions",
        "https://github.com/gentopia/ecoregions-geojson",
        "096d88dfafa9392cca7e21c7d68d0d10b1b9313d",
        ["data"],
    ),
    (
        "fireline",
        "https://github.com/aleetreny/fireline-atlas",
        "68c58e7eb1e0d292b752f13ae7b1fdb1eb27f1ce",
        ["data/processed/geography", "data/processed/global-atlas"],
    ),
    (
        "erw",
        "https://github.com/hausfath/erw-map",
        "d772d0580744b579664aa5e04c7e42d6e0c38964",
        ["data/interim", "src/textures"],
    ),
    ("tiles", "https://github.com/LimpidMaja/hydrotempo-tiles", "2c4d078785768202105d19fd34cb887b37b56b14", ["earth"]),
]

FIRELINE_RELEASE = "https://github.com/aleetreny/fireline-atlas/releases/download/atlas-data-v1/"
# Archives: folder, address, SHA-256 (None where the publisher updates the file in place).
ARCHIVES = [
    (
        "fires",
        FIRELINE_RELEASE + "globfire-points.zip",
        "3bcc611abeffb0fa76fd5f674250248ea947870a58e65ea88bcebecd802b297e",
    ),
    (
        "countries",
        FIRELINE_RELEASE + "countries.zip",
        "4d8e71c9349d9e5412dea79ed06879a3eec37499b473f888d7b2e36c9179c6bb",
    ),
    ("blue-marble", "https://registry.npmjs.org/three-globe/-/three-globe-2.45.7.tgz", None),
    ("geonames", "https://download.geonames.org/export/dump/allCountries.zip", None),
]

NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
LAYERS = [
    "land",
    "lakes",
    "coastline",
    "admin_0_boundary_lines_land",
    "admin_1_states_provinces",
    "admin_1_states_provinces_lines",
    "populated_places_simple",
]


def clone(folder, address, commit, paths):
    """Fetch one commit of a repository, and only the folders we use."""
    target = INPUTS / folder
    if target.exists():
        return
    git = ["git", "-C", str(target)]
    subprocess.run(["git", "init", "-q", str(target)], check=True)
    subprocess.run([*git, "remote", "add", "origin", address], check=True)
    subprocess.run([*git, "sparse-checkout", "set", *paths], check=True)
    subprocess.run([*git, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", commit], check=True)
    subprocess.run([*git, "checkout", "-q", "FETCH_HEAD"], check=True)


def download(address, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        partial = path.with_name(path.name + ".part")
        urllib.request.urlretrieve(address, partial)
        partial.rename(path)
    return path


def unpack(folder, address, sha256):
    """Download an archive, check its fingerprint, and unpack it."""
    target = INPUTS / folder
    if target.exists():
        return
    archive = download(address, INPUTS / "archives" / address.rsplit("/", 1)[-1])
    if sha256:
        with archive.open("rb") as file:
            found = hashlib.file_digest(file, "sha256").hexdigest()
        if found != sha256:
            raise SystemExit(f"{archive.name} is not the file we expect (SHA-256 {found})")
    if archive.suffix == ".zip":
        with zipfile.ZipFile(archive) as packed:
            packed.extractall(target)
    else:
        with tarfile.open(archive) as packed:
            packed.extractall(target, filter="data")


def main():
    INPUTS.mkdir(parents=True, exist_ok=True)
    for repository in REPOSITORIES:
        clone(*repository)
    for archive in ARCHIVES:
        unpack(*archive)
    for layer in LAYERS:
        download(f"{NATURAL_EARTH}ne_10m_{layer}.geojson", INPUTS / "natural-earth" / f"ne_10m_{layer}.geojson")
    print("All inputs are in", INPUTS)


if __name__ == "__main__":
    main()
