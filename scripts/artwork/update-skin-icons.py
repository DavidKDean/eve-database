"""Bundle SKIN icons from an installed EVE client. Pass its shared cache path."""

import json
from pathlib import Path
import shutil
import sqlite3
import sys


def read_client_table(file):
    with sqlite3.connect(file.as_uri() + "?mode=ro", uri=True) as database:
        return {
            int(key): json.loads(value)
            for key, value in database.execute("SELECT key, value FROM cache")
        }


def main(cache):
    root = Path(__file__).resolve().parents[2]
    resources = cache / "ResFiles"
    index = {}
    for line in (cache / "tq/resfileindex.txt").read_text(encoding="utf-8").splitlines():
        fields = line.split(",", 2)
        if len(fields) > 1:
            index[fields[0].lower()] = resources / fields[1]

    licenses = read_client_table(index["res:/staticdata/skinlicenses.static"])
    skins = read_client_table(index["res:/staticdata/skins.static"])
    directory = root / "assets/icons/skins"
    directory.mkdir(parents=True, exist_ok=True)
    materials = {skin["skinMaterialID"] for skin in skins.values()}
    bundled = set()
    for material in sorted(materials):
        icon = index.get(f"res:/ui/texture/classes/skins/icons/{material}.png")
        if (directory / f"{material}.webp").is_file():
            bundled.add(material)
        elif icon is not None and icon.is_file():
            shutil.copyfile(icon, directory / f"{material}.png")
            bundled.add(material)

    icons = {}
    for type_id, license_row in sorted(licenses.items()):
        skin = skins.get(license_row["skinID"])
        if skin and skin["skinMaterialID"] in bundled:
            icons[type_id] = skin["skinMaterialID"]
    payload = json.dumps(icons, separators=(",", ":"))
    (root / "data/skin-icons.js").write_text(
        f"window.eveSkinIcons = {payload};\n", encoding="utf-8"
    )
    print(f"Bundled {len(bundled)} icons for {len(icons)} SKIN licenses.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/artwork/update-skin-icons.py <EVE shared cache>")
    main(Path(sys.argv[1]).resolve())
