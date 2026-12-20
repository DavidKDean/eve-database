"""Read exact ship graphics IDs with the installed EVE client data loaders."""

import ctypes
import json
import re
import sys
from pathlib import Path


def client_index(cache):
    index = {}
    for name in ("resfileindex_prefetch.txt", "resfileindex_Windows.txt", "resfileindex.txt"):
        for line in (cache / "tq" / name).read_text(encoding="utf-8").splitlines():
            resource, key, *_ = line.split(",")
            index[resource.lower().removeprefix("res:/")] = key
    return index


def native_graphics(cache, index, ids, output):
    binaries = cache / "tq/bin64"
    types = cache / "ResFiles" / index["staticdata/types.fsdbinary"]
    graphics = cache / "ResFiles" / index["staticdata/graphicids.fsdbinary"]
    material_sets = cache / "ResFiles" / index["staticdata/graphicmaterialsets.fsdbinary"]
    runtime = ctypes.PyDLL(str(binaries / "python27.dll"))
    ctypes.c_int.in_dll(runtime, "Py_NoSiteFlag").value = 1
    runtime.Py_InitializeEx(0)
    runtime.PyRun_SimpleString.argtypes = [ctypes.c_char_p]
    source = f"""
import sys
sys.path.insert(0, {str(binaries)!r})
import typesLoader, graphicIDsLoader, graphicMaterialSetsLoader
types = typesLoader.load({str(types)!r})
graphics = graphicIDsLoader.load({str(graphics)!r})
materials = graphicMaterialSetsLoader.load({str(material_sets)!r})
with open({str(output)!r}, 'w') as output:
    for type_id in {ids!r}:
        ship = types.get(type_id)
        graphic_id = getattr(ship, 'graphicID', None)
        graphic = graphics.get(graphic_id) if graphic_id is not None else None
        if graphic is None:
            continue
        hull = getattr(graphic, 'sofHullName', '')
        faction = getattr(graphic, 'sofFactionName', '')
        race = getattr(graphic, 'sofRaceName', '')
        if hull and faction and race:
            material_id = getattr(graphic, 'sofMaterialSetID', None) or 0
            material = materials.get(material_id)
            dna = [hull, getattr(material, 'sofFactionName', None) or faction, race]
            mesh = [(getattr(material, 'material' + str(i), None) or 'none').lower() for i in range(1, 5)]
            pattern = [(getattr(material, field, None) or 'none').lower()
                       for field in ('sofPatternName', 'custommaterial1', 'custommaterial2')]
            insert = (getattr(material, 'resPathInsert', None) or 'none').lower()
            if any(part != 'none' for part in mesh):
                dna.append('mesh?' + ';'.join(mesh))
            if any(part != 'none' for part in pattern):
                dna.append('pattern?' + ';'.join(pattern))
            if insert != 'none':
                dna.append('respathinsert?' + insert)
            output.write('%s,%s,%s,%s,%s\\n' % (type_id, graphic_id, hull, material_id, ':'.join(dna)))
"""
    if runtime.PyRun_SimpleString(source.encode("utf-8")):
        raise RuntimeError("The client graphics loader failed.")


def main(cache, destination):
    root = Path(__file__).resolve().parents[2]
    source = (root / "data/ship-data.js").read_text(encoding="utf-8")
    records = [json.loads(line.rstrip(",")) for line in source.splitlines()
               if line.strip().startswith('{"id":')]
    index = client_index(cache)
    destination.mkdir(parents=True, exist_ok=True)
    native_output = destination / "client-graphics.csv"
    native_graphics(cache, index, [ship["typeId"] for ship in records], native_output)
    graphics = {}
    for line in native_output.read_text(encoding="ascii").splitlines():
        type_id, graphic_id, hull, material_id, dna = line.split(",")
        graphics[int(type_id)] = (int(graphic_id), hull, int(material_id), dna)

    ships = {}
    for ship in records:
        if ship["typeId"] not in graphics:
            continue
        graphic_id, hull, material_id, dna = graphics[ship["typeId"]]
        hull_key = f"dx9/model/spaceobjectfactory/hulls/{hull.lower()}.black"
        key = index.get(hull_key)
        local = cache / "ResFiles" / key if key else None
        if not local or not local.is_file():
            print(f'{ship["name"]}: indexed hull is missing from the installed cache')
            continue
        binary = local.read_bytes()
        geometry = re.search(rb"(?i)(?:res|r):/[^\x00]+?\.gr2\x00", binary)
        if not geometry:
            print(f'{ship["name"]}: no geometry path in {hull_key}')
            continue
        resource = geometry[0][:-1].decode("ascii").lower().replace("r:/", "res:/", 1)
        texture_prefix = resource[5:-4]
        channels = [channel for channel in ("a", "d", "g", "m", "n", "p3", "r")
                    if f"{texture_prefix}_{channel}.dds" in index]
        ships[ship["id"]] = {
            "name": ship["name"],
            "typeId": ship["typeId"],
            "clientGraphicId": graphic_id,
            **({"clientMaterialSetId": material_id} if material_id else {}),
            "dna": dna,
            "shaders": [],
            "starfield": True,
            "geometry": {"resource": resource, "textures": channels},
        }
    (destination / "client-ships.json").write_text(json.dumps(ships, indent=2) + "\n", encoding="utf-8")
    (destination / "client-index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")
    print(f"Indexed {len(ships)} client hulls from {len(records)} catalogue records.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python scripts/artwork/index-client-ships.py <EVE cache> <output folder>")
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
