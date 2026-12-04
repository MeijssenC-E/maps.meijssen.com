#!/usr/bin/env python3
"""
Genereert alle statische wereld-datasets voor /wereld en /vlaggen (maps.meijssen.com):
  1. data/world_countries.topo.json      (197 standaardlanden uit Natural Earth 1:50m)
  2. data/world_cities.json              (Tier 1 hoofdsteden + Tier 2/3 top 3/5 steden per land)
  3. data/world_water_features.topo.json (70 grote rivieren + 107 zeeën, oceanen, meren & zeestraten)
  4. data/world_landmarks.json           (142 monumenten, wereldwonderen, gebouwen & historische plaatsen)
  5. data/world_summary.json             (samenvatting aantallen en bestandsgroottes)
"""

import argparse
import gzip
import json
import math
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT_DIR / "scripts"
DATA_DIR = ROOT_DIR / "data"

SOURCES = {
    "ne_50m_admin_0_countries.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
    "ne_50m_populated_places.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places.geojson",
    "ne_10m_populated_places_simple.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson",
    "ne_50m_rivers_lake_centerlines.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_rivers_lake_centerlines.geojson",
    "ne_50m_lakes.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson",
    "ne_50m_geography_marine_polys.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_geography_marine_polys.geojson",
    "ne_10m_geography_marine_polys.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_geography_marine_polys.geojson",
    "cldr_nl_territories.json": "https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-localenames-full/main/nl/territories.json",
    "mledoze_countries.json": "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
}

NE_CONTINENT_TO_NL = {
    "Europe": "Europa",
    "Asia": "Azië",
    "Africa": "Afrika",
    "North America": "Noord-Amerika",
    "South America": "Zuid-Amerika",
    "Oceania": "Oceanië",
}


def ensure_source(cache_dir: Path, filename: str) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    target = cache_dir / filename
    if not target.exists():
        url = SOURCES[filename]
        print(f"  Downloaden {filename}...")
        req = urllib.request.Request(url, headers={"User-Agent": "TopografieTrainer/1.0 (https://maps.meijssen.com)"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            target.write_bytes(resp.read())
    return target


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def normalize_key(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower().strip())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "", s)
    return s


def slugify(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower().strip())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s


def haversine_km(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, a)))


def format_population_nl(pop: int) -> str:
    if pop >= 1_000_000:
        mln = pop / 1_000_000
        return f"ca. {mln:.1f} mln inwoners".replace(".", ",")
    if pop >= 10_000:
        rounded = int(round(pop, -3))
        return f"ca. {rounded:,} inwoners".replace(",", ".")
    if pop > 0:
        return f"ca. {pop:,} inwoners".replace(",", ".")
    return ""


def gzip_size_kb(path: Path) -> float:
    raw = path.read_bytes()
    return round(len(gzip.compress(raw, compresslevel=9)) / 1024.0, 1)


def run_mapshaper(in_files: list[tuple[Path, str]], out_topojson: Path, simplify_pct: str):
    cmd = ["npx", "mapshaper", "-i"]
    for path, _ in in_files:
        cmd.append(str(path))
    if len(in_files) == 1:
        cmd.extend(["-rename-layers", in_files[0][1]])
    else:
        cmd.append("combine-files")
        cmd.extend(["-rename-layers", ",".join(name for _, name in in_files), "target=*"])
    cmd.extend([
        "-simplify",
        simplify_pct,
        "keep-shapes",
        "target=*",
        "-o",
        "format=topojson",
        "quantization=100000",
        "id-field=id",
        "target=*",
        str(out_topojson),
    ])
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"Fout bij mapshaper:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}", file=sys.stderr)
        sys.exit(res.returncode)


def build_similar_flags_map(config: dict) -> dict:
    groups = config["similar_groups"]
    excludes = config["exclude_from_distractors"]
    sim = defaultdict(set)
    for grp in groups:
        for code in grp:
            for other in grp:
                if other != code:
                    sim[code].add(other)
    result = {}
    for code, others in sim.items():
        excl = set(excludes.get(code, []))
        cleaned = sorted(others - excl)
        if cleaned:
            result[code] = cleaned
    return result


def build_countries_and_cities(cache_dir: Path, config: dict):
    print("Stap 1: Opbouwen van 197 standaardlanden en Tier 1–3 steden...")
    ne_countries = load_json(ensure_source(cache_dir, "ne_50m_admin_0_countries.geojson"))["features"]
    ne_pop50 = load_json(ensure_source(cache_dir, "ne_50m_populated_places.geojson"))["features"]
    ne_pop10 = load_json(ensure_source(cache_dir, "ne_10m_populated_places_simple.geojson"))["features"]
    cldr_raw = load_json(ensure_source(cache_dir, "cldr_nl_territories.json"))
    mledoze = load_json(ensure_source(cache_dir, "mledoze_countries.json"))

    territories = cldr_raw["main"]["nl"]["localeDisplayNames"]["territories"]
    mledoze_by_iso2 = {c["cca2"].lower(): c for c in mledoze}
    ne_by_a3 = {f["properties"]["ADM0_A3"]: f for f in ne_countries}

    # Build lookup of Dutch city names from ne_50m_populated_places
    nl_city_lookup = {}
    pop50_by_a3 = defaultdict(list)
    for f in ne_pop50:
        p = f["properties"]
        a3 = p.get("ADM0_A3")
        if a3:
            pop50_by_a3[a3].append(p)
        en_name = (p.get("NAME") or "").strip()
        nl_name = (p.get("NAME_NL") or "").strip()
        if en_name and nl_name and "whoop" not in nl_name.lower():
            nl_city_lookup[(a3, normalize_key(en_name))] = nl_name

    pop10_by_a3 = defaultdict(list)
    for f in ne_pop10:
        p = f["properties"]
        a3 = p.get("adm0_a3")
        if a3:
            pop10_by_a3[a3].append(p)

    city_exonyms = config["city_exonyms"]
    capital_overrides = config["capital_overrides"]
    adm0_overrides = config["adm0_a3_overrides"]
    cities_a3_overrides = config["cities_adm0_a3_overrides"]
    continent_overrides = config["continent_overrides"]
    name_overrides = config["name_overrides"]
    aliases_cfg = config["aliases"]
    excludes_cfg = config["exclude_from_distractors"]
    similar_map = build_similar_flags_map(config)

    def translate_city_name(raw_name: str, a3: str) -> str:
        raw_name = raw_name.strip()
        if raw_name in city_exonyms:
            return city_exonyms[raw_name]
        nl_50 = nl_city_lookup.get((a3, normalize_key(raw_name)))
        if nl_50:
            if nl_50 in city_exonyms:
                return city_exonyms[nl_50]
            return nl_50
        return raw_name

    country_features = []
    raw_city_entries = []

    for iso2 in config["iso2_list"]:
        iso2_upper = iso2.upper()
        mc = mledoze_by_iso2[iso2]
        a3 = adm0_overrides.get(iso2, mc["cca3"])
        ne_feat = ne_by_a3[a3]
        ne_props = ne_feat["properties"]

        # Canonical Dutch country name
        if iso2 in name_overrides:
            nl_name = name_overrides[iso2]
        else:
            nl_name = territories.get(f"{iso2_upper}-alt-short") or territories.get(iso2_upper) or mc["name"]["common"]
            nl_name = nl_name.replace("’", "'")

        # Continent
        if iso2 in continent_overrides:
            continent = continent_overrides[iso2]
        else:
            continent = NE_CONTINENT_TO_NL[ne_props["CONTINENT"]]

        # Aliases
        alias_list = []
        seen_alias_keys = {normalize_key(nl_name)}

        def add_alias(val: str):
            if not val:
                return
            val = val.strip().replace("’", "'")
            k = normalize_key(val)
            if k and k not in seen_alias_keys:
                seen_alias_keys.add(k)
                alias_list.append(val)

        for a in aliases_cfg.get(iso2, []):
            add_alias(a)
        for suffix in ("-alt-short", "-alt-variant", ""):
            cldr_v = territories.get(f"{iso2_upper}{suffix}")
            if cldr_v:
                add_alias(cldr_v)
        add_alias(mc["name"]["common"])

        # Area, population & microstate
        area_km2 = round(float(mc.get("area") or 0), 1)
        population = int(round(float(ne_props.get("POP_EST") or 0)))
        is_microstate = area_km2 < 1000.0
        label_point = [round(float(ne_props["LABEL_X"]), 4), round(float(ne_props["LABEL_Y"]), 4)]

        # Resolve cities for this country
        cities_a3 = cities_a3_overrides.get(iso2, a3)
        p10_list = pop10_by_a3.get(cities_a3, [])
        p50_list = pop50_by_a3.get(a3, [])

        # --- Tier 1: Primary capital ---
        if iso2 in capital_overrides:
            ov = capital_overrides[iso2]
            cap_name = ov["name"]
            cap_lon = round(float(ov["lon"]), 4)
            cap_lat = round(float(ov["lat"]), 4)
            cap_pop = int(ov.get("population") or 0)
            cap_details = ov["details"]
        else:
            # Prefer ADM0CAP==1 in ne_50m, then ne_10m
            cap_candidates = [p for p in p50_list if p.get("ADM0CAP") == 1]
            if cap_candidates:
                cap_candidates.sort(key=lambda p: p.get("POP_MAX") or 0, reverse=True)
                cp = cap_candidates[0]
                cap_name = translate_city_name(cp["NAME"], a3)
                cap_lon = round(float(cp["LONGITUDE"]), 4)
                cap_lat = round(float(cp["LATITUDE"]), 4)
                cap_pop = int(cp.get("POP_MAX") or 0)
            else:
                cap10 = [p for p in p10_list if p.get("adm0cap") == 1]
                if not cap10:
                    cap10 = sorted(p10_list, key=lambda p: p.get("pop_max") or 0, reverse=True)
                if cap10:
                    cp = cap10[0]
                    cap_name = translate_city_name(cp["name"], a3)
                    cap_lon = round(float(cp["longitude"]), 4)
                    cap_lat = round(float(cp["latitude"]), 4)
                    cap_pop = int(cp.get("pop_max") or 0)
                else:
                    # Fallback to mledoze capital name + country label point
                    cap_name = (mc.get("capital") or [nl_name])[0]
                    cap_lon, cap_lat = label_point
                    cap_pop = 0
            pop_str = format_population_nl(cap_pop)
            cap_details = f"Hoofdstad van {nl_name}" + (f" · {pop_str}" if pop_str else "")

        raw_city_entries.append(
            {
                "base_name": cap_name,
                "subcategory": "Hoofdstad",
                "tier": 1,
                "countryId": iso2,
                "countryName": nl_name,
                "continent": continent,
                "population": cap_pop,
                "details": cap_details,
                "lon": cap_lon,
                "lat": cap_lat,
            }
        )

        # --- Tier 2 (top 3 non-capital) & Tier 3 (next 2 non-capital) ---
        seen_cities = [(normalize_key(cap_name), cap_lon, cap_lat)]
        sorted_p10 = sorted(p10_list, key=lambda p: int(p.get("pop_max") or 0), reverse=True)
        extra_cities = []
        for p in sorted_p10:
            raw_n = (p.get("name") or "").strip()
            if not raw_n:
                continue
            cname = translate_city_name(raw_n, a3)
            ckey = normalize_key(cname)
            clon = round(float(p["longitude"]), 4)
            clat = round(float(p["latitude"]), 4)
            cpop = int(p.get("pop_max") or 0)

            # Skip if already added (same normalized name or within 8 km of existing city in same country)
            is_dup = False
            for skey, slon, slat in seen_cities:
                if ckey == skey or haversine_km(clon, clat, slon, slat) < 8.0:
                    is_dup = True
                    break
            if is_dup:
                continue

            seen_cities.append((ckey, clon, clat))
            extra_cities.append((cname, clon, clat, cpop))
            if len(extra_cities) >= 5:
                break

        for idx, (cname, clon, clat, cpop) in enumerate(extra_cities):
            tier = 2 if idx < 3 else 3
            pop_str = format_population_nl(cpop)
            details = f"Grote stad in {nl_name}" + (f" · {pop_str}" if pop_str else "")
            raw_city_entries.append(
                {
                    "base_name": cname,
                    "subcategory": "Stad",
                    "tier": tier,
                    "countryId": iso2,
                    "countryName": nl_name,
                    "continent": continent,
                    "population": cpop,
                    "details": details,
                    "lon": clon,
                    "lat": clat,
                }
            )

        # Country properties
        props = {
            "id": iso2,
            "iso3": a3,
            "name": nl_name,
            "category": "land",
            "subcategory": "Land",
            "aliases": alias_list,
            "continent": continent,
            "capital": cap_name,
            "areaKm2": area_km2,
            "population": population,
            "isMicrostate": is_microstate,
            "labelPoint": label_point,
            "similarFlags": similar_map.get(iso2, []),
        }
        if iso2 in excludes_cfg:
            props["excludeFromDistractors"] = excludes_cfg[iso2]

        country_features.append(
            {
                "type": "Feature",
                "id": iso2,
                "properties": props,
                "geometry": ne_feat["geometry"],
            }
        )

    # Disambiguate duplicate city names across different countries
    name_counts = Counter(c["base_name"] for c in raw_city_entries)
    city_features = []
    seen_ids = set()
    for c in raw_city_entries:
        display_name = c["base_name"]
        if name_counts[display_name] > 1:
            display_name = f"{display_name} ({c['countryName']})"
        cid = f"WC_{c['countryId']}_{slugify(c['base_name'])}"
        if cid in seen_ids:
            suffix = 2
            while f"{cid}_{suffix}" in seen_ids:
                suffix += 1
            cid = f"{cid}_{suffix}"
        seen_ids.add(cid)

        city_features.append(
            {
                "type": "Feature",
                "id": cid,
                "properties": {
                    "id": cid,
                    "name": display_name,
                    "category": "stad",
                    "subcategory": c["subcategory"],
                    "tier": c["tier"],
                    "countryId": c["countryId"],
                    "countryName": c["countryName"],
                    "continent": c["continent"],
                    "population": c["population"],
                    "details": c["details"],
                },
                "geometry": {
                    "type": "Point",
                    "coordinates": [c["lon"], c["lat"]],
                },
            }
        )

    # Sort countries alphabetically by Dutch name; cities by tier then name
    country_features.sort(key=lambda f: f["properties"]["name"])
    city_features.sort(key=lambda f: (f["properties"]["tier"], f["properties"]["name"]))

    # Save world_countries.topo.json via mapshaper
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    countries_topo = DATA_DIR / "world_countries.topo.json"
    with tempfile.NamedTemporaryFile(mode="w", suffix=".geojson", delete=False, encoding="utf-8") as tmp:
        json.dump({"type": "FeatureCollection", "features": country_features}, tmp, ensure_ascii=False)
        tmp_path = Path(tmp.name)
    try:
        run_mapshaper([(tmp_path, "countries")], countries_topo, "30%")
    finally:
        tmp_path.unlink(missing_ok=True)

    # Save world_cities.json (compact GeoJSON)
    cities_out = DATA_DIR / "world_cities.json"
    cities_out.write_text(
        json.dumps({"type": "FeatureCollection", "features": city_features}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    print(
        f"  {len(country_features)} landen → {countries_topo.name} "
        f"({countries_topo.stat().st_size / 1024:.1f} KB / {gzip_size_kb(countries_topo)} KB gz)"
    )
    print(
        f"  {len(city_features)} steden → {cities_out.name} "
        f"({cities_out.stat().st_size / 1024:.1f} KB / {gzip_size_kb(cities_out)} KB gz)"
    )
    return country_features, city_features


def extract_lines(geom):
    if not geom:
        return []
    t = geom["type"]
    if t == "LineString":
        return [geom["coordinates"]]
    if t == "MultiLineString":
        return list(geom["coordinates"])
    return []


def extract_polygons(geom):
    if not geom:
        return []
    t = geom["type"]
    if t == "Polygon":
        return [geom["coordinates"]]
    if t == "MultiPolygon":
        return list(geom["coordinates"])
    return []


def build_water_features(cache_dir: Path):
    print("Stap 2: Opbouwen van grote rivieren en zeeën, oceanen, meren & zeestraten...")
    rivers_cfg = load_json(SCRIPTS_DIR / "world_rivers_config.json")
    waters_cfg = load_json(SCRIPTS_DIR / "world_waters_config.json")

    ne_rivers = load_json(ensure_source(cache_dir, "ne_50m_rivers_lake_centerlines.geojson"))["features"]
    ne_marine50 = load_json(ensure_source(cache_dir, "ne_50m_geography_marine_polys.geojson"))["features"]
    ne_marine10 = load_json(ensure_source(cache_dir, "ne_10m_geography_marine_polys.geojson"))["features"]
    ne_lakes50 = load_json(ensure_source(cache_dir, "ne_50m_lakes.geojson"))["features"]

    rivers_by_name = defaultdict(list)
    for f in ne_rivers:
        n = f["properties"].get("name")
        if n:
            rivers_by_name[n].extend(extract_lines(f["geometry"]))

    sources_polys = {
        "marine_50m": defaultdict(list),
        "marine_10m": defaultdict(list),
        "lakes_50m": defaultdict(list),
    }
    for src_key, feats in (
        ("marine_50m", ne_marine50),
        ("marine_10m", ne_marine10),
        ("lakes_50m", ne_lakes50),
    ):
        for f in feats:
            n = f["properties"].get("name")
            if n:
                sources_polys[src_key][n].extend(extract_polygons(f["geometry"]))

    combined_features = []
    river_count = 0
    water_count = 0

    for r in rivers_cfg:
        lines = []
        for ne_n in r["ne_names"]:
            lines.extend(rivers_by_name.get(ne_n, []))
        if not lines:
            print(f"  FOUT: Geen segmenten gevonden voor rivier {r['name']} ({r['ne_names']})", file=sys.stderr)
            sys.exit(1)
        geom = {"type": "MultiLineString", "coordinates": lines}
        combined_features.append(
            {
                "type": "Feature",
                "id": r["id"],
                "properties": {
                    "id": r["id"],
                    "name": r["name"],
                    "category": "rivier",
                    "subcategory": "Rivier",
                    "tier": r["tier"],
                    "continent": r["continent"],
                    "continents": r["continents"],
                    "details": r["details"],
                },
                "geometry": geom,
            }
        )
        river_count += 1

    for w in waters_cfg:
        if w["source"] == "custom":
            polys = [w["custom_polygon"]]
        else:
            polys = []
            src_map = sources_polys[w["source"]]
            for ne_n in w["ne_names"]:
                polys.extend(src_map.get(ne_n, []))
        if not polys:
            print(f"  FOUT: Geen polygonen gevonden voor water {w['name']} ({w['source']})", file=sys.stderr)
            sys.exit(1)
        geom = (
            {"type": "Polygon", "coordinates": polys[0]}
            if len(polys) == 1
            else {"type": "MultiPolygon", "coordinates": polys}
        )
        combined_features.append(
            {
                "type": "Feature",
                "id": w["id"],
                "properties": {
                    "id": w["id"],
                    "name": w["name"],
                    "category": "water",
                    "subcategory": w["subcategory"],
                    "tier": w["tier"],
                    "continent": w["continent"],
                    "continents": w["continents"],
                    "details": w["details"],
                },
                "geometry": geom,
            }
        )
        water_count += 1

    river_features = [f for f in combined_features if f["properties"]["category"] == "rivier"]
    water_poly_features = [f for f in combined_features if f["properties"]["category"] == "water"]

    water_topo = DATA_DIR / "world_water_features.topo.json"
    with tempfile.TemporaryDirectory() as tmpdir:
        rivers_tmp = Path(tmpdir) / "rivers.geojson"
        waters_tmp = Path(tmpdir) / "waters.geojson"
        rivers_tmp.write_text(json.dumps({"type": "FeatureCollection", "features": river_features}, ensure_ascii=False), encoding="utf-8")
        waters_tmp.write_text(json.dumps({"type": "FeatureCollection", "features": water_poly_features}, ensure_ascii=False), encoding="utf-8")
        run_mapshaper([(rivers_tmp, "rivers"), (waters_tmp, "waters")], water_topo, "40%")

    print(
        f"  {river_count} rivieren + {water_count} wateren → {water_topo.name} "
        f"({water_topo.stat().st_size / 1024:.1f} KB / {gzip_size_kb(water_topo)} KB gz)"
    )
    return combined_features


def build_landmarks():
    print("Stap 3: Opbouwen van belangrijke plaatsen, monumenten, wereldwonderen & gebouwen...")
    raw_landmarks = load_json(SCRIPTS_DIR / "world_landmarks.json")
    features = []
    for lm in raw_landmarks:
        features.append(
            {
                "type": "Feature",
                "id": lm["id"],
                "properties": {
                    "id": lm["id"],
                    "name": lm["name"],
                    "category": "gebouw",
                    "subcategory": lm["subcategory"],
                    "tier": lm["tier"],
                    "countryId": lm["countryId"],
                    "countryName": lm["countryName"],
                    "continent": lm["continent"],
                    "details": lm["details"],
                },
                "geometry": {
                    "type": "Point",
                    "coordinates": [round(float(lm["lon"]), 4), round(float(lm["lat"]), 4)],
                },
            }
        )
    features.sort(key=lambda f: (f["properties"]["tier"], f["properties"]["name"]))
    out_path = DATA_DIR / "world_landmarks.json"
    out_path.write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"  {len(features)} landmarks → {out_path.name} "
        f"({out_path.stat().st_size / 1024:.1f} KB / {gzip_size_kb(out_path)} KB gz)"
    )
    return features


def save_summary(country_features, city_features, water_features, landmark_features):
    print("Stap 4: Genereren van data/world_summary.json...")
    rivers = [f for f in water_features if f["properties"]["category"] == "rivier"]
    waters = [f for f in water_features if f["properties"]["category"] == "water"]

    def tier_counts(feats):
        t1 = sum(1 for f in feats if f["properties"]["tier"] == 1)
        t2 = sum(1 for f in feats if f["properties"]["tier"] <= 2)
        t3 = len(feats)
        return {"tier_1": t1, "tier_2_cumulatief": t2, "tier_3_cumulatief": t3}

    files = [
        "world_countries.topo.json",
        "world_cities.json",
        "world_water_features.topo.json",
        "world_landmarks.json",
    ]
    sizes = {}
    total_raw_kb = 0.0
    total_gz_kb = 0.0
    for fn in files:
        p = DATA_DIR / fn
        raw_kb = round(p.stat().st_size / 1024.0, 1)
        gz_kb = gzip_size_kb(p)
        sizes[fn] = {"raw_kb": raw_kb, "gzipped_kb": gz_kb}
        total_raw_kb += raw_kb
        total_gz_kb += gz_kb

    summary = {
        "landen": {
            "totaal": len(country_features),
            "microstaten_lt_1000_km2": sum(1 for f in country_features if f["properties"]["isMicrostate"]),
            "per_continent": dict(sorted(Counter(f["properties"]["continent"] for f in country_features).items())),
        },
        "steden": {
            **tier_counts(city_features),
            "hoofdsteden": sum(1 for f in city_features if f["properties"]["subcategory"] == "Hoofdstad"),
            "per_continent": dict(sorted(Counter(f["properties"]["continent"] for f in city_features).items())),
        },
        "rivieren": {
            **tier_counts(rivers),
            "per_continent": dict(sorted(Counter(f["properties"]["continent"] for f in rivers).items())),
        },
        "wateren": {
            **tier_counts(waters),
            "per_subcategorie": dict(sorted(Counter(f["properties"]["subcategory"] for f in waters).items())),
            "per_continent": dict(sorted(Counter(f["properties"]["continent"] for f in waters).items())),
        },
        "gebouwen_en_plaatsen": {
            **tier_counts(landmark_features),
            "per_subcategorie": dict(sorted(Counter(f["properties"]["subcategory"] for f in landmark_features).items())),
            "per_continent": dict(sorted(Counter(f["properties"]["continent"] for f in landmark_features).items())),
        },
        "bestandsgroottes": {
            **sizes,
            "totaal_raw_kb": round(total_raw_kb, 1),
            "totaal_gzipped_kb": round(total_gz_kb, 1),
        },
    }

    summary_path = DATA_DIR / "world_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"  Samenvatting opgeslagen in {summary_path} (totaal: {total_raw_kb:.1f} KB raw / {total_gz_kb:.1f} KB gz)")


def main():
    parser = argparse.ArgumentParser(description="Genereer statische wereld-datasets voor maps.meijssen.com")
    parser.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("/tmp/maps_meijssen_world_cache"),
        help="Map voor het cachen van gedownloade bronbestanden",
    )
    args = parser.parse_args()

    config = load_json(SCRIPTS_DIR / "world_countries_config.json")
    country_features, city_features = build_countries_and_cities(args.cache_dir, config)
    water_features = build_water_features(args.cache_dir)
    landmark_features = build_landmarks()
    save_summary(country_features, city_features, water_features, landmark_features)


if __name__ == "__main__":
    main()
