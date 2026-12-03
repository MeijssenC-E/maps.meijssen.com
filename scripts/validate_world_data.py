#!/usr/bin/env python3
"""
Validatiescript voor alle statische /wereld- en /vlaggen-datasets (maps.meijssen.com).
Controleert exact 197 landen, 197 SVG-vlaggen, 197 Tier 1 hoofdsteden, geometrieën via topojson-client,
unieke IDs, geldige Nederlandse namen en afwezigheid van corrupte strings.
"""

import gzip
import json
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
FLAGS_DIR = ROOT_DIR / "assets" / "flags"

ALLOWED_CONTINENTS = {"Europa", "Azië", "Afrika", "Noord-Amerika", "Zuid-Amerika", "Oceanië"}
ALLOWED_WATER_SUBS = {"Oceaan", "Zee", "Meer", "Zeestraat"}
ALLOWED_LANDMARK_SUBS = {"Monument", "Wereldwonder", "Gebouw", "Historische plaats"}


import re


def decode_topojson(path: Path, layer: str) -> dict:
    """Decode a specific named object from a TopoJSON file back to GeoJSON via mapshaper."""
    topo = json.loads(path.read_text(encoding="utf-8"))
    if layer not in topo.get("objects", {}):
        raise RuntimeError(f"TopoJSON laag '{layer}' ontbreekt in {path.name} (aanwezig: {list(topo.get('objects', {}).keys())})")
    cmd = ["npx", "mapshaper", str(path), "-o", "format=geojson", f"target={layer}", "-"]
    res = subprocess.run(cmd, cwd=str(ROOT_DIR), capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"mapshaper fout voor {path} ({layer}): {res.stderr}")
    return json.loads(res.stdout)


def has_valid_coords(geom: dict) -> bool:
    if not geom or not geom.get("type"):
        return False
    coords = geom.get("coordinates")
    if not coords:
        return False

    def count_points(obj) -> int:
        if isinstance(obj, list) and len(obj) >= 2 and isinstance(obj[0], (int, float)) and isinstance(obj[1], (int, float)):
            lon, lat = obj[0], obj[1]
            if not (-180.5 <= lon <= 180.5 and -90.5 <= lat <= 90.5):
                raise ValueError(f"Ongeldige coördinaat: [{lon}, {lat}]")
            return 1
        if isinstance(obj, list):
            return sum(count_points(x) for x in obj)
        return 0

    return count_points(coords) > 0


def check_clean_text(text: str, ctx: str, errors: list):
    if not isinstance(text, str) or not text.strip():
        errors.append(f"Lege tekst bij {ctx}")
        return
    low = text.lower()
    if "whoop" in low or re.search(r"\b(undefined|nan|null)\b", low):
        errors.append(f"Verdachte string in {ctx}: {text!r}")


def main():
    errors = []
    all_ids = set()

    def register_id(fid: str, ctx: str):
        if not fid:
            errors.append(f"Leeg ID bij {ctx}")
        elif fid in all_ids:
            errors.append(f"Dubbel ID '{fid}' bij {ctx}")
        else:
            all_ids.add(fid)

    # 1. Valideer world_countries.topo.json
    countries_path = DATA_DIR / "world_countries.topo.json"
    countries_fc = decode_topojson(countries_path, "countries")
    countries = countries_fc["features"]
    if len(countries) != 197:
        errors.append(f"Verwacht 197 landen in world_countries.topo.json, gevonden: {len(countries)}")

    country_ids = set()
    for f in countries:
        p = f.get("properties") or {}
        cid = p.get("id")
        register_id(cid, f"land {p.get('name')}")
        country_ids.add(cid)

        check_clean_text(p.get("name", ""), f"land.name ({cid})", errors)
        check_clean_text(p.get("capital", ""), f"land.capital ({cid})", errors)

        if p.get("continent") not in ALLOWED_CONTINENTS:
            errors.append(f"Ongeldig continent voor {cid}: {p.get('continent')!r}")

        if not isinstance(p.get("aliases"), list):
            errors.append(f"Ontbrekende aliases-array voor {cid}")

        area = p.get("areaKm2")
        if not isinstance(area, (int, float)) or area <= 0:
            errors.append(f"Ongeldige areaKm2 voor {cid}: {area!r}")
        elif p.get("isMicrostate") != (area < 1000.0):
            errors.append(f"isMicrostate mismatch voor {cid}: area={area}, isMicrostate={p.get('isMicrostate')}")

        lp = p.get("labelPoint")
        if not (isinstance(lp, list) and len(lp) == 2 and -180 <= lp[0] <= 180 and -90 <= lp[1] <= 90):
            errors.append(f"Ongeldig labelPoint voor {cid}: {lp!r}")

        sim = p.get("similarFlags")
        if not isinstance(sim, list):
            errors.append(f"Ontbrekende similarFlags-array voor {cid}")
        else:
            if cid in sim:
                errors.append(f"Land {cid} staat in eigen similarFlags")
            excl = set(p.get("excludeFromDistractors", []))
            if excl & set(sim):
                errors.append(f"Land {cid} heeft uitgesloten vlag in similarFlags: {excl & set(sim)}")

        try:
            if not has_valid_coords(f.get("geometry")):
                errors.append(f"Lege of ongeldige geometrie voor land {cid}")
        except ValueError as e:
            errors.append(f"Land {cid}: {e}")

    # Check specifieke near-identical uitsluitingen
    countries_by_id = {f["properties"]["id"]: f["properties"] for f in countries}
    for a, b in (("ro", "td"), ("td", "ro"), ("id", "mc"), ("mc", "id")):
        if b in countries_by_id.get(a, {}).get("similarFlags", []):
            errors.append(f"{b} mag niet in similarFlags van {a} staan")
        if b not in countries_by_id.get(a, {}).get("excludeFromDistractors", []):
            errors.append(f"{b} moet in excludeFromDistractors van {a} staan")

    # 2. Valideer 197 SVG-vlaggen
    svg_files = sorted(FLAGS_DIR.glob("*.svg"))
    if len(svg_files) != 197:
        errors.append(f"Verwacht 197 SVG-bestanden in assets/flags/, gevonden: {len(svg_files)}")
    for cid in sorted(country_ids):
        svg_path = FLAGS_DIR / f"{cid}.svg"
        if not svg_path.exists():
            errors.append(f"Ontbrekende vlag-SVG voor {cid}: {svg_path}")
        else:
            txt = svg_path.read_text(encoding="utf-8", errors="ignore")
            if "<svg" not in txt or "</svg>" not in txt:
                errors.append(f"Ongeldige SVG-structuur in {svg_path.name}")
            if "viewBox" not in txt and "width=" not in txt:
                errors.append(f"SVG zonder viewBox of width in {svg_path.name}")

    # 3. Valideer world_cities.json
    cities_fc = json.loads((DATA_DIR / "world_cities.json").read_text(encoding="utf-8"))
    cities = cities_fc["features"]
    capitals_by_country = {}
    city_names = set()
    for f in cities:
        p = f["properties"]
        register_id(p["id"], f"stad {p.get('name')}")
        check_clean_text(p.get("name", ""), f"stad.name ({p['id']})", errors)
        check_clean_text(p.get("details", ""), f"stad.details ({p['id']})", errors)

        if p["name"] in city_names:
            errors.append(f"Dubbele stadsnaam zonder disambiguatie: {p['name']}")
        city_names.add(p["name"])

        if p.get("category") != "stad":
            errors.append(f"Verkeerde category bij {p['id']}: {p.get('category')}")
        if p.get("subcategory") not in ("Hoofdstad", "Stad"):
            errors.append(f"Verkeerde subcategory bij {p['id']}: {p.get('subcategory')}")
        if p.get("tier") not in (1, 2, 3):
            errors.append(f"Verkeerde tier bij {p['id']}: {p.get('tier')}")
        if p.get("countryId") not in country_ids:
            errors.append(f"Onbekende countryId bij {p['id']}: {p.get('countryId')}")
        if p.get("continent") not in ALLOWED_CONTINENTS:
            errors.append(f"Ongeldig continent bij {p['id']}: {p.get('continent')}")
        if not has_valid_coords(f.get("geometry")) or f["geometry"]["type"] != "Point":
            errors.append(f"Ongeldige Point-geometrie bij {p['id']}")

        if p.get("tier") == 1 and p.get("subcategory") == "Hoofdstad":
            capitals_by_country[p["countryId"]] = p["name"]

    missing_caps = sorted(country_ids - set(capitals_by_country.keys()))
    if missing_caps:
        errors.append(f"Landen zonder Tier 1 Hoofdstad: {missing_caps}")

    expected_modern_caps = {
        "kz": "Astana",
        "bi": "Gitega",
        "tz": "Dodoma",
        "bj": "Porto-Novo",
        "lk": "Sri Jayewardenepura Kotte",
        "nr": "Yaren",
        "ps": "Ramallah",
    }
    for code, expected in expected_modern_caps.items():
        actual = capitals_by_country.get(code)
        if actual != expected:
            errors.append(f"Hoofdstad van {code} is {actual!r}, verwacht {expected!r}")

    # 4. Valideer world_water_features.topo.json (lagen: rivers + waters)
    rivers_fc = decode_topojson(DATA_DIR / "world_water_features.topo.json", "rivers")
    waters_fc = decode_topojson(DATA_DIR / "world_water_features.topo.json", "waters")
    water_feats = rivers_fc["features"] + waters_fc["features"]
    water_names = set()
    river_count = 0
    water_count = 0
    for f in water_feats:
        p = f["properties"]
        register_id(p["id"], f"water/rivier {p.get('name')}")
        check_clean_text(p.get("name", ""), f"water.name ({p['id']})", errors)
        check_clean_text(p.get("details", ""), f"water.details ({p['id']})", errors)
        water_names.add(p["name"])

        cat = p.get("category")
        gtype = (f.get("geometry") or {}).get("type")
        if cat == "rivier":
            river_count += 1
            if gtype not in ("LineString", "MultiLineString") or not has_valid_coords(f.get("geometry")):
                errors.append(f"Ongeldige riviergeometrie voor {p['id']}: {gtype}")
        elif cat == "water":
            water_count += 1
            if p.get("subcategory") not in ALLOWED_WATER_SUBS:
                errors.append(f"Ongeldige water-subcategory voor {p['id']}: {p.get('subcategory')}")
            if gtype not in ("Polygon", "MultiPolygon") or not has_valid_coords(f.get("geometry")):
                errors.append(f"Ongeldige watergeometrie voor {p['id']}: {gtype}")
        else:
            errors.append(f"Onbekende categorie in world_water_features: {cat} ({p['id']})")

        if p.get("tier") not in (1, 2, 3):
            errors.append(f"Ongeldige tier voor {p['id']}: {p.get('tier')}")

    for ocean in ("Atlantische Oceaan", "Grote Oceaan", "Indische Oceaan", "Noordelijke IJszee", "Zuidelijke Oceaan"):
        if ocean not in water_names:
            errors.append(f"Ontbrekende oceaan: {ocean}")

    # 5. Valideer world_landmarks.json
    landmarks_fc = json.loads((DATA_DIR / "world_landmarks.json").read_text(encoding="utf-8"))
    landmarks = landmarks_fc["features"]
    landmark_names = set()
    for f in landmarks:
        p = f["properties"]
        register_id(p["id"], f"landmark {p.get('name')}")
        check_clean_text(p.get("name", ""), f"landmark.name ({p['id']})", errors)
        check_clean_text(p.get("details", ""), f"landmark.details ({p['id']})", errors)
        landmark_names.add(p["name"])

        if p.get("category") != "gebouw":
            errors.append(f"Verkeerde category bij {p['id']}: {p.get('category')}")
        if p.get("subcategory") not in ALLOWED_LANDMARK_SUBS:
            errors.append(f"Verkeerde subcategory bij {p['id']}: {p.get('subcategory')}")
        if p.get("tier") not in (1, 2, 3):
            errors.append(f"Verkeerde tier bij {p['id']}: {p.get('tier')}")
        if p.get("countryId") not in country_ids:
            errors.append(f"Onbekende countryId bij {p['id']}: {p.get('countryId')}")
        if p.get("continent") not in ALLOWED_CONTINENTS:
            errors.append(f"Ongeldig continent bij {p['id']}: {p.get('continent')}")
        if not has_valid_coords(f.get("geometry")) or f["geometry"]["type"] != "Point":
            errors.append(f"Ongeldige Point-geometrie bij {p['id']}")

    if "Alexandrië" not in landmark_names:
        errors.append("Alexandrië ontbreekt in world_landmarks.json")

    # 6. Check totale bestandsgroottes
    total_raw = sum(
        (DATA_DIR / fn).stat().st_size
        for fn in ("world_countries.topo.json", "world_cities.json", "world_water_features.topo.json", "world_landmarks.json")
    )
    total_gz = sum(
        len(gzip.compress((DATA_DIR / fn).read_bytes(), compresslevel=9))
        for fn in ("world_countries.topo.json", "world_cities.json", "world_water_features.topo.json", "world_landmarks.json")
    )
    if total_gz > 500 * 1024:
        errors.append(f"Totale gzip-grootte te groot: {total_gz / 1024:.1f} KB (> 500 KB)")

    if errors:
        print(f"VALIDATIE GEFAALD ({len(errors)} fouten):", file=sys.stderr)
        for e in errors[:50]:
            print(f"  - {e}", file=sys.stderr)
        sys.exit(1)

    print("VALIDATIE GESLAAGD!")
    print(f"  Landen:      {len(countries)} (197/197 met geldige geometrie, NL-naam, hoofdstad & SVG-vlag)")
    print(f"  Steden:      {len(cities)} (waarvan {len(capitals_by_country)} Tier 1 hoofdsteden)")
    print(f"  Rivieren:    {river_count}")
    print(f"  Wateren:     {water_count}")
    print(f"  Landmarks:   {len(landmarks)} (incl. Alexandrië)")
    print(f"  Totaal data: {total_raw / 1024:.1f} KB raw / {total_gz / 1024:.1f} KB gzipped")


if __name__ == "__main__":
    main()
