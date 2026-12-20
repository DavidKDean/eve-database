"""Bundle the Tranquility SKIN catalogue and its locally available SOF resources."""

import ctypes
import hashlib
import json
import pickle
import re
import runpy
import sys
from pathlib import Path


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SOF = "dx9/model/spaceobjectfactory/"
PREVIEW = ROOT / "assets/ships/ship_preview"
SOF_FILE_ALIASES = (
    ("patterns", "EveSOFDataPattern", "cny_2026_triglavian", "cny_2025_triglavian"),
    ("patterns", "EveSOFDataPattern", "igc_xx_edencomm", "igc_xx_edencom"),
    ("factions", "EveSOFDataFaction", "halloween_19_duvolle", "haloween_19_duvolle"),
)
SOF_PATTERN_VARIANTS = {
    "imperium_gallente": "imperium_gallente_b",
    "blackfriday_2023_minmatar_alt": "blackfriday_2023_minmatar",
    "blackfriday_2023_gallente_alt": "blackfriday_2023_gallente",
}
# Match the viewer's texture substitution for the native Center Grade mask.
SKIN_TEXTURE_ALIASES = {
    "texture/projection/skinr_texture_assets_published/cosm_gradient_04_2k.png":
        "texture/projection/cosm_gradient_04_2k.dds",
}
# Show Info comparisons confirm these paint finishes without the missing projection.
SOF_PAINT_ONLY_SKINS = {
    (8474, "cc2_t1"): "triglavian_darkness_01",
    (10493, "cf2_t2a"): "caldaripolice",
    (11382, "cf7_t1"): "hyasyoda_caldari",
    (11383, "cde2_t2"): "hyasyoda_caldari",
    (11384, "cc4_t1"): "hyasyoda_caldari",
    (11385, "cb3_t1"): "hyasyoda_caldari",
    (12174, "cdn1_fn"): "blackfriday_2023_caldari",
    (12547, "mc3_t2a"): "blackfriday_2023_minmatar",
    (12548, "mc3_t2c"): "blackfriday_2023_minmatar",
}
read_client_table = runpy.run_path(str(HERE / "update-skin-icons.py"))["read_client_table"]
client_index = runpy.run_path(str(HERE / "index-client-ships.py"))["client_index"]


class LocalizationReader(pickle.Unpickler):
    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"Unexpected localization object: {module}.{name}")


def material_sets(cache, file, ids, output):
    binaries = cache / "tq/bin64"
    runtime = ctypes.PyDLL(str(binaries / "python27.dll"))
    ctypes.c_int.in_dll(runtime, "Py_NoSiteFlag").value = 1
    runtime.Py_InitializeEx(0)
    runtime.PyRun_SimpleString.argtypes = [ctypes.c_char_p]
    fields = ("sofFactionName", "material1", "material2", "material3", "material4",
              "sofPatternName", "custommaterial1", "custommaterial2", "resPathInsert")
    source = f"""
import sys
sys.path.insert(0, {str(binaries)!r})
import graphicMaterialSetsLoader
sets = graphicMaterialSetsLoader.load({str(file)!r})
with open({str(output)!r}, 'w') as output:
    for id in {ids!r}:
        material = sets.get(id)
        if material is not None:
            output.write(str(id) + '\\t' + '\\t'.join(
                getattr(material, field, None) or '' for field in {fields!r}) + '\\n')
"""
    if runtime.PyRun_SimpleString(source.encode("utf-8")):
        raise RuntimeError("The installed client material loader failed.")
    result = {}
    for line in output.read_text(encoding="ascii").splitlines():
        key, *parts = line.split("\t")
        result[int(key)] = [part.lower() if part else "none" for part in parts]
    return result


def recipe_for(base, material):
    hull, faction, race, *commands = base.split(":")
    paint_faction, *extra = material
    mesh = extra[:4]
    pattern = extra[4:7]
    insert = extra[7]
    existing = dict(command.split("?", 1) for command in commands)
    dna = [hull, faction if paint_faction == "none" else paint_faction, race]
    if any(part != "none" for part in mesh):
        dna.append("mesh?" + ";".join(mesh))
    if any(part != "none" for part in pattern):
        dna.append("pattern?" + ";".join(pattern))
    if insert != "none":
        dna.append("respathinsert?" + insert)
    elif existing.get("respathinsert"):
        dna.append("respathinsert?" + existing["respathinsert"])
    return ":".join(dna)


def bundle_lightgray_sand(cache, index, manifest):
    directory = SOF + "materials/"
    alias = directory + "rock_lightgray_sand.black"
    original = directory + "rock_lightgrey_sand.black"
    for resource in (alias, original):
        key = index.get(resource)
        source = cache / "ResFiles" / key if key else None
        if source and source.is_file():
            break
    else:
        return

    content = source.read_bytes()
    if hashlib.md5(content).hexdigest() != key.split("_")[-1]:
        raise RuntimeError(f"Asset checksum differs: {resource}")
    if resource == original:
        # SOF looks up materials by their embedded name after loading the file.
        label = b"EveSOFDataMaterial\0name\0rock_lightgrey_sand\0"
        if content.count(label) != 1:
            raise RuntimeError(f"Unexpected material record: {resource}")
        content = content.replace(label, label.replace(b"grey", b"gray"))
        # Use the client path hash of the alias and the checksum of its bytes.
        key = f"03/03a1f108fbce1178_{hashlib.md5(content).hexdigest()}"

    destination = PREVIEW / "resources" / key
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(content)
    manifest[alias] = key


def main(cache, work):
    index = client_index(cache)
    # The native records store the material set names even when the indexed filenames differ.
    for folder, record, name, filename in SOF_FILE_ALIASES:
        key = index.get(f"{SOF}{folder}/{filename}.black")
        if key:
            file = cache / "ResFiles" / key
            label = f"{record}\0name\0{name}\0".encode("ascii")
            if file.is_file() and label in file.read_bytes():
                index.setdefault(f"{SOF}{folder}/{name}.black", key)
    resolve = lambda path: cache / "ResFiles" / index[path]
    ships = json.loads((PREVIEW / "ships.json").read_text(encoding="utf-8"))
    source = (ROOT / "data/ship-data.js").read_text(encoding="utf-8")
    types = {row["typeId"]: row["id"] for row in
             (json.loads(line.rstrip(",")) for line in source.splitlines() if line.strip().startswith('{"id":'))
             if row["id"] in ships}
    skins = read_client_table(resolve("staticdata/skins.static"))
    materials = read_client_table(resolve("staticdata/skinmaterials.static"))
    with resolve("localizationfsd/localization_fsd_en-us.pickle").open("rb") as file:
        _, names = LocalizationReader(file, encoding="utf-8").load()
    work.mkdir(parents=True, exist_ok=True)
    material_ids = sorted({row["materialSetID"] for row in materials.values()})
    sets = material_sets(cache, resolve("staticdata/graphicmaterialsets.fsdbinary"),
                         material_ids, work / "skin-materials.tsv")
    icons = ROOT / "assets/icons/skins"
    recipes_dir = PREVIEW / "skins"
    recipes_dir.mkdir(exist_ok=True)
    manifest_file = PREVIEW / "resources.json"
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    bundle_lightgray_sand(cache, index, manifest)

    issues = {}
    options = {}
    recipes = {}
    seen = {}
    know = {}

    def pattern_data(pattern):
        resource = f"{SOF}patterns/{pattern}.black"
        if resource in index:
            file = resolve(resource)
            if file.is_file():
                return file.read_bytes()
        return None

    def hull_pattern(pattern, hull, skin_id):
        variant = SOF_PATTERN_VARIANTS.get(pattern)
        paint_only = SOF_PAINT_ONLY_SKINS.get((skin_id, hull)) == pattern
        if not variant and not paint_only:
            return pattern
        source = pattern_data(pattern)
        label = f"\0{hull}\0".encode("ascii")
        if source is None or label in source:
            return pattern
        if variant:
            alternative = pattern_data(variant)
            masks = rb"res:/texture/projection/[^\0]+"
            source_masks = re.findall(masks, source)
            if alternative and label in alternative and source_masks and source_masks == re.findall(masks, alternative):
                return variant
        return "none" if paint_only else pattern

    def dependencies(resource, chain):
        if resource in know:
            return know[resource]
        if resource in chain:
            return set(), set()
        chain = chain | {resource}
        key = manifest.get(resource) or index.get(resource)
        bundled = PREVIEW / "resources" / key if key else None
        installed = cache / "ResFiles" / key if key else None
        path = bundled if bundled and bundled.is_file() else installed
        if not path or not path.is_file():
            return set(), {resource}
        found, missing = {resource}, set()
        if resource.endswith(".black"):
            for ref in re.findall(rb"(?:res|r):/([ -~]+?)\x00", path.read_bytes(), re.I):
                child = ref.decode("ascii").lower()
                child = SKIN_TEXTURE_ALIASES.get(child, child)
                if child.startswith("graphics/effect/") and child.endswith(".fx"):
                    child = child.replace("graphics/effect/", "graphics/effect.dx11/", 1)[:-3] + ".sm_hi"
                if child in index or child in manifest:
                    more, absent = dependencies(child, chain)
                    found |= more
                    missing |= absent
        know[resource] = found, missing
        return found, missing

    used = set()
    for skin_id, skin in sorted(skins.items()):
        if not skin.get("visibleTranquility"):
            continue
        row = materials.get(skin["skinMaterialID"]) or {}
        material = sets.get(row.get("materialSetID"))
        name = names.get(row.get("displayNameID"), ("",))[0] or skin["internalName"]
        icon = skin["skinMaterialID"]
        for type_id in skin["types"]:
            ship = types.get(type_id)
            if not ship:
                continue
            if not material:
                issues[f"{ship}/{name}"] = ["client material set unavailable"]
                continue
            base = ships[ship]["dna"]
            paint_faction, *extras = material
            # Some material sets point to another native file in the same pattern family.
            hull = base.split(":", 1)[0].split(";", 1)[0].lower()
            extras[4] = hull_pattern(extras[4], hull, skin_id)
            dna = recipe_for(base, [paint_faction, *extras])
            seeds = {f"{SOF}materials/{entry}.black" for entry in extras[:4] + extras[5:7] if entry != "none"}
            if paint_faction != "none":
                seeds.add(f"{SOF}factions/{paint_faction}.black")
            if extras[4] != "none":
                seeds.add(f"{SOF}patterns/{extras[4]}.black")
            blocked = set()
            for seed in seeds:
                found, missing = dependencies(seed, set())
                used |= found
                if seed in missing:
                    blocked.add(seed)
            if blocked:
                issues[f"{ship}/{name}"] = sorted(blocked)
            has_webp = (icons / f"{icon}.webp").is_file()
            if not has_webp and not (icons / f"{icon}.png").is_file():
                icon_file = index.get(f"ui/texture/classes/skins/icons/{icon}.png")
                if icon_file and (cache / "ResFiles" / icon_file).is_file():
                    (icons / f"{icon}.png").write_bytes((cache / "ResFiles" / icon_file).read_bytes())
            icon_available = has_webp or (icons / f"{icon}.png").is_file()
            entries = recipes.setdefault(ship, {})
            identity = (name.casefold(), dna)
            appearances = seen.setdefault(ship, set())
            if identity in appearances:
                continue
            appearances.add(identity)
            options.setdefault(ship, []).append([skin_id, name, icon if icon_available else None, bool(blocked)])
            if not blocked:
                entries[str(skin_id)] = dna

    # Faction effects can select a hull-local variant by name at runtime.
    hull_folders = {ships[ship]["geometry"]["resource"][5:].rsplit("/", 1)[0]
                    for ship in options if ships[ship].get("geometry")}
    for resource in index:
        folder = resource.rsplit("/", 1)[0]
        hull_folder, _, effect_folder = folder.rpartition("/")
        is_variant = (folder in hull_folders and resource.endswith(".dds")) or (
            effect_folder in ("effect", "effects") and hull_folder in hull_folders and resource.endswith(".black"))
        if is_variant:
            found, _ = dependencies(resource, set())
            used |= found

    for resource in sorted(used):
        if resource in manifest:
            continue
        key = index[resource]
        destination = PREVIEW / "resources" / key
        if not destination.is_file():
            content = (cache / "ResFiles" / key).read_bytes()
            if hashlib.md5(content).hexdigest() != key.split("_")[-1]:
                raise RuntimeError(f"Asset checksum differs: {resource}")
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(content)
        manifest[resource] = key
    for ship, rows in options.items():
        rows.sort(key=lambda row: (row[1].casefold(), row[0]))
        (recipes_dir / f"{ship}.json").write_text(json.dumps(recipes[ship], separators=(",", ":")) + "\n", encoding="utf-8")
    names = list(dict.fromkeys(name for rows in options.values() for _, name, _, _ in rows))
    name_indexes = {name: i for i, name in enumerate(names)}
    compact_options = {
        ship: [[skin_id, name_indexes[name], icon] + ([True] if unavailable else [])
               for skin_id, name, icon, unavailable in rows]
        for ship, rows in options.items()
    }
    (ROOT / "data/ship-skins.js").write_text(
        "window.eveShipSkinNames = " + json.dumps(names, separators=(",", ":")) + ";\n" +
        "window.eveShipSkins = " + json.dumps(compact_options, separators=(",", ":")) + ";\n", encoding="utf-8")
    manifest_file.write_text(json.dumps(dict(sorted(manifest.items())), indent=2) + "\n", encoding="utf-8")
    (work / "skin-issues.json").write_text(json.dumps(issues, indent=2) + "\n", encoding="utf-8")
    print(f"Indexed {sum(len(rows) for rows in options.values())} SKIN selections on {len(options)} hulls.")
    print(f"Bundled {len(used)} SKIN resource paths. {len(issues)} variants have missing material files.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python scripts/artwork/bundle-ship-skins.py <EVE cache> <audit folder>")
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
