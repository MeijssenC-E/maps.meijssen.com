# Onderzoeksrapport: Open datasets voor `/wereld` en `/vlaggen` (Issue #9)

**Repository:** `MeijssenC-E/maps.meijssen.com`  
**Issue:** [#9 — Onderzoek open datasets voor 197 landen, hoofdsteden, rivieren, zeeën/meren en gebouwen (NL)](https://github.com/MeijssenC-E/maps.meijssen.com/issues/9)  
**Datum onderzoek:** 2026-12-03  
**Doel:** Selectie van open, vrij herbruikbare datasets met schone, compacte geometrieën en Nederlandse namen voor statische TopoJSON-bundeling op GitHub Pages, aansluitend op de bestaande Python + `mapshaper` pipeline ([`scripts/generate_dataset.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_dataset.py), [`scripts/generate_extra_features.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_extra_features.py)) en de domeintermen in [`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md).

---

## Overzicht aanbevolen bronnen & licenties

| Domein | Primaire bron | Versie / peildatum | Licentie | Doelbestand (voorstel) |
| --- | --- | --- | --- | --- |
| **197 Landen (polygonen)** | Natural Earth `ne_50m_admin_0_countries.geojson` ([GitHub](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson)) | v5.1.2 | Public Domain | `data/world_countries.topo.json` |
| **Landmetadata & NL-namen** | Unicode CLDR `nl/territories.json` ([GitHub](https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-localenames-full/main/nl/territories.json)) + `mledoze/countries` ([GitHub](https://github.com/mledoze/countries/blob/master/countries.json)) + kleine NL-override-tabel | CLDR v43+ / mledoze `5d15c0ff` | Unicode-3.0 / ODbL | Geïntegreerd in `world_countries.topo.json` |
| **197 Hoofdsteden (punten)** | Natural Earth `ne_50m_populated_places.geojson` ([GitHub](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_populated_places.geojson)) + gecureerde NL/override-tabel (Wikidata Q-IDs) | v5.1.2 + Wikidata | Public Domain / CC0 | `data/world_features.topo.json` (of `world_capitals.json`) |
| **Grote rivieren (`MultiLineString`)** | Natural Earth `ne_50m_rivers_lake_centerlines.geojson` ([GitHub](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_rivers_lake_centerlines.geojson)) | v5.1.2 | Public Domain | `data/world_features.topo.json` |
| **Zeeën, oceanen & meren (`Polygon`)** | Natural Earth `ne_50m_geography_marine_polys.geojson` ([GitHub](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_geography_marine_polys.geojson)) + `ne_50m_lakes.geojson` ([GitHub](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_lakes.geojson)) | v5.1.2 | Public Domain | `data/world_features.topo.json` |
| **Wereldsteden & iconische gebouwen** | Gecureerde bronbestanden in `scripts/` (met Wikidata Q-IDs, geverifieerde WGS84-coördinaten, NL-namen, continent en tier), optioneel gevalideerd via Wikidata SPARQL | Gecureerd in repo | CC0 (Wikidata) | `data/world_features.topo.json` |

---

## 1. 197 Standaardlanden (geometrie, resolutie, microstaten & NL-namen)

Conform [`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md#L15-L17) bestaat de canonieke lijst uit **197 standaardlanden**: de 193 VN-lidstaten plus **Vaticaanstad (`VA`)**, **Palestina (`PS`)**, **Taiwan (`TW`)** en **Kosovo (`XK`)**.

### 1.1 Vergelijking Natural Earth resoluties en `topojson/world-atlas`

Alle drie de Natural Earth-resoluties (v5.1.2, direct uit [`nvkelso/natural-earth-vector`](https://github.com/nvkelso/natural-earth-vector/tree/master/geojson)) zijn empirisch getoetst tegen de 197 standaardlanden:

| Dataset | Bron-URL | Totaal features | Dekking 197 landen | Ontbrekende landen | Raw GeoJSON | Beoordeling |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `ne_110m_admin_0_countries` | [ne_110m_admin_0_countries.geojson](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson) | 177 | **168 / 197** | **29 ontbrekend** | 820 KB | **Ongeschikt** — mist alle microstaten en kleine eilandstaten |
| `ne_50m_admin_0_countries` | [ne_50m_admin_0_countries.geojson](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson) | 242 | **197 / 197** | **0 ontbrekend** | 3,0 MB | **Aanbevolen** — volledig, compact, direct klaar voor `mapshaper` |
| `ne_10m_admin_0_countries` | [ne_10m_admin_0_countries.geojson](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson) | 258 | **197 / 197** | **0 ontbrekend** | 13,3 MB | **Overkill** als basis; alleen nuttig als optionele detailbron |
| `topojson/world-atlas` v2.0.2 | [`world-atlas/prepublish`](https://github.com/topojson/world-atlas/blob/master/prepublish) | 241 (`50m`) / 177 (`110m`) | 197 (`50m`) / 168 (`110m`) | 0 (`50m`) / 29 (`110m`) | Pre-built TopoJSON | **Afgeraden** als drop-in (zie redenen hieronder) |

**Exacte 29 landen die ontbreken in `ne_110m_admin_0_countries`:**
- **Europa (6):** Andorra (`AD`), Liechtenstein (`LI`), Malta (`MT`), Monaco (`MC`), San Marino (`SM`), Vaticaanstad (`VA`).
- **Azië (3):** Bahrein (`BH`), Maldiven (`MV`), Singapore (`SG`).
- **Afrika (5):** Comoren (`KM`), Kaapverdië (`CV`), Mauritius (`MU`), Sao Tomé en Principe (`ST`), Seychellen (`SC`).
- **Caribisch gebied (7):** Antigua en Barbuda (`AG`), Barbados (`BB`), Dominica (`DM`), Grenada (`GD`), Saint Kitts en Nevis (`KN`), Saint Lucia (`LC`), Saint Vincent en de Grenadines (`VC`).
- **Oceanië (8):** Kiribati (`KI`), Marshalleilanden (`MH`), Micronesië (`FM`), Nauru (`NR`), Palau (`PW`), Samoa (`WS`), Tonga (`TO`), Tuvalu (`TV`).

**Waarom geen `topojson/world-atlas` v2.0.2?**  
Uit [`topojson/world-atlas/prepublish`](https://github.com/topojson/world-atlas/blob/master/prepublish) blijkt dat `world-atlas` v2.0.2:
1. Gebaseerd is op een oudere Natural Earth-versie (v4.1.0), terwijl `nvkelso/natural-earth-vector` op v5.1.2 staat.
2. Alle eigenschappen behalve Engelse `NAME` verwijdert en `ISO_N3 == "-99"` op `undefined` zet (alleen Noorwegen wordt handmatig naar `"578"` gepatcht), waardoor o.a. Kosovo geen `id` heeft.
3. Alle ~241 polygonen inclusief Antarctica en niet-soevereine gebieden meestuurt.  
Omdat de repo al `mapshaper ^0.7.101` in [`package.json`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/package.json#L10) heeft, is zelf filteren en converteren vanuit `ne_50m_admin_0_countries.geojson` schoner, kleiner en 100% reproduceerbaar.

### 1.2 Microstaten in `ne_50m_admin_0_countries` & TopoJSON-groottebenchmark

Alle microstaten zijn in `ne_50m_admin_0_countries.geojson` al aanwezig als geldige `Polygon`/`MultiPolygon`-geometrieën (geen `10m`-patch of synthetische cirkel nodig voor datacompleetheid):
- **Vaticaanstad (`VA`):** `Polygon`, 6 vertices (`Δlon=0.0116°`, `Δlat=0.0086°`)
- **Monaco (`MC`):** `Polygon`, 7 vertices (`Δlon=0.0609°`, `Δlat=0.0392°`)
- **San Marino (`SM`):** `Polygon`, 7 vertices (`Δlon=0.1178°`, `Δlat=0.0957°`)
- **Nauru (`NR`):** `Polygon`, 8 vertices (`Δlon=0.0514°`, `Δlat=0.0614°`)
- **Tuvalu (`TV`):** `Polygon`, 10 vertices (`Δlon=0.0209°`, `Δlat=0.0687°`)
- **Liechtenstein (`LI`):** `Polygon`, 15 vertices (`Δlon=0.1311°`, `Δlat=0.2134°`)
- **Singapore (`SG`):** `Polygon`, 9 vertices; **Malta (`MT`):** `MultiPolygon`, 16 vertices; **Maldiven (`MV`):** `MultiPolygon`, 22 vertices; **Bahrein (`BH`):** `Polygon`, 13 vertices; **Andorra (`AD`):** `Polygon`, 19 vertices.

**Gemeten TopoJSON-groottes** voor de gefilterde 197 landen uit `ne_50m_admin_0_countries.geojson` (2.210 KB gefilterde GeoJSON, uitgevoerd met `npx mapshaper` uit deze repo):

| `mapshaper`-profiel | Ongecomprimeerd | Gzip (`-9`) | Overlevende landen | Opmerking |
| --- | ---: | ---: | :---: | --- |
| Geen simplify, `quantization=100000` | 670,3 KB | 205,7 KB | 197 / 197 | Maximale 50m-detailgraad |
| `-simplify 50% keep-shapes`, `q=100000` | 386,5 KB | 125,2 KB | 197 / 197 | Zeer scherp bij inzoomen op Europa/Cariben |
| **`-simplify 30% keep-shapes`, `q=100000`** | **261,1 KB** | **86,2 KB** | **197 / 197** | **Aanbevolen balans** tussen detail en grootte |
| `-simplify 20% keep-shapes`, `q=10000` | 167,3 KB | 46,3 KB | 197 / 197 | Zeer klein, maar ruwere kustlijnen/microstaten |

Ter vergelijking: [`data/woonplaatsen.topo.json`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/data/woonplaatsen.topo.json) is 1,1 MB en [`data/extra_features.topo.json`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/data/extra_features.topo.json) is 1.004 KB ongecomprimeerd. Met **86–125 KB gzipped** past `world_countries.topo.json` ruim binnen het statische budget voor GitHub Pages.

> **Aandachtspunt microstaten (UX & `Foutafstand`):** Hoewel `keep-shapes` alle 197 polygonen behoudt, zijn Vaticaanstad, Monaco, San Marino, Nauru en Tuvalu op wereldniveau kleiner dan een paar pixels. Voor de quiz (`Foutafstand` tot polygoonrand) werkt de echte polygoon prima, maar voor visueel aanklikken (en *Vlag → Wijs land aan op de kaart*) verdient het aanbeveling om in de frontend bij microstaten (oppervlakte < ~1.000 km²) een subtiele klikbare cirkel/marker-halo te tonen of mee te nemen als visuele indicator, zonder de onderliggende landpolygoon te vervangen.

### 1.3 Kritieke implementatie-valkuilen bij koppelen (ISO-codes & NL-namen)

Uit onze inspectie van `ne_50m_admin_0_countries.geojson` en `mledoze/countries` kwamen **vier concrete valkuilen** naar voren:

1. **Match op `ADM0_A3`, NIET op `ISO_A2`:**  
   In Natural Earth v5.1.2 staat `ISO_A2 == "-99"` voor **Frankrijk (`FR`)**, **Noorwegen (`NO`)** en **Kosovo (`XK`)**, en `ISO_A2 == "CN-TW"` voor **Taiwan (`TW`)**. Gebruik je `ISO_A2_EH`, dan matchen Australische overzeese gebieden (`Indian Ocean Territories` `ADM0_A3=IOA` en `Ashmore and Cartier Islands` `ADM0_A3=ATC`) ook op `AU`.  
   **Oplossing:** Koppel 1-op-1 op `ADM0_A3` met drie expliciete uitzonderingen t.o.v. ISO-3 (`cca3`): `XK → KOS`, `PS → PSX`, `SS → SDS`. Dit levert exact **197/197** unieke polygonen op.
2. **Bug in `mledoze/countries` bij `unMember`:**  
   In [`mledoze/countries/countries.json`](https://raw.githubusercontent.com/mledoze/countries/master/countries.json) (commit `5d15c0ff`) staat **Vatican City (`VA`)** foutief gemarkeerd als `"unMember": true` (waardoor `unMember == true` 194 landen oplevert i.p.v. 193). Filter daarom tegen een expliciete canonieke ISO-2-lijst van de 197 landen.
3. **Continent-indeling (6 werelddelen):**  
   [`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md#L19-L21) definieert exact 6 continenten: *Europa, Azië, Afrika, Noord-Amerika, Zuid-Amerika, Oceanië*. `mledoze/countries` gebruikt `region: "Americas"` (met `subregion` voor Noord-/Zuid-Amerika), terwijl Natural Earth `CONTINENT` direct de 6 werelddelen onderscheidt (plus `Seven seas (open ocean)` voor eilandstaten zoals Maldiven/Seychellen/Mauritius — die moeten in het generatiescript expliciet aan Azië resp. Afrika worden toegewezen).
4. **Nederlandse landnamen (CLDR vs Natural Earth vs `mledoze`):**  
   Tussen `ne_50m` (`NAME_NL`), `mledoze` (`translations.nld.common`) en Unicode CLDR [`nl/territories.json`](https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-localenames-full/main/nl/territories.json) verschillen slechts **10 van de 197** landen:

| ISO-2 | Natural Earth `NAME_NL` | `mledoze` `nld.common` | Unicode CLDR `nl` (`-alt-short`) | Aanbevolen NL-naam (+ synoniemen) |
| --- | --- | --- | --- | --- |
| `BS` | `Bahama's` | `Bahama’s` | `Bahama’s` | `Bahama's` (normaliseer apostrof) |
| `BY` | `Wit-Rusland` | `Wit-Rusland` | `Belarus` | `Wit-Rusland` (synoniem: `Belarus`) |
| `CD` | `Congo-Kinshasa` | `Congo (DRC)` | `Congo-Kinshasa` | `Congo-Kinshasa` (synoniem: `DR Congo`, `Democratische Republiek Congo`) |
| `CG` | `Congo-Brazzaville` | `Congo` | `Congo-Brazzaville` | `Congo-Brazzaville` (synoniem: `Republiek Congo`) |
| `CN` | `Volksrepubliek China` | `China` | `China` | `China` (synoniem: `Volksrepubliek China`) |
| `FM` | `Micronesia` | `Micronesië` | `Micronesia` | `Micronesië` (synoniem: `Micronesia`) |
| `MM` | `Myanmar` | `Myanmar` | `Myanmar (Birma)` | `Myanmar` (synoniem: `Birma`) |
| `PS` | `Palestina` | `Palestijnse gebieden` | `Palestijnse gebieden` (`Palestina`) | `Palestina` (conform `GLOSSARY.md`) |
| `SZ` | `Swaziland` | `Swaziland` | `Eswatini` | `Eswatini` (synoniem: `Swaziland`) |
| `US` | `Verenigde Staten van Amerika` | `Verenigde Staten` | `Verenigde Staten` (`VS`) | `Verenigde Staten` (synoniem: `VS`, `Amerika`, `Verenigde Staten van Amerika`) |

**Advies:** Gebruik **Unicode CLDR `nl/territories.json`** (met `-alt-short` waar gangbaar, zoals `Palestina`) als basis voor moderne Nederlandse namen (incl. `Eswatini`, `Noord-Macedonië`, `Tsjechië`), gecombineerd met een kleine, expliciete NL-override- en synoniemenlijst in `scripts/` (voor o.a. `Wit-Rusland`/`Belarus`, `Myanmar`/`Birma`, `VS`, `VK`).

---

## 2. Hoofdsteden (197 landen)

### 2.1 Bronvergelijking

1. **Natural Earth `ne_50m_populated_places.geojson`** ([GitHub](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places.geojson), 1.251 plaatsen, v5.1.2, Public Domain):
   - Bevat **203** `Admin-0 capital`-entries (`ADM0CAP == 1` of `FEATURECLA == "Admin-0 capital"`), waarmee **195 van de 197** standaardlanden direct gedekt zijn met exacte coördinaten (`LATITUDE`, `LONGITUDE`), `NAME_NL` (**195/195** ingevuld, met 53 Nederlandse exoniemen zoals `Vaticaanstad`, `Kaapstad`, `Praag`, `Luxemburg`, `Panama-Stad`, `Masqat`) en `WIKIDATAID` (**195/195** ingevuld).
   - **Ontbrekend in `ne_50m_populated_places` (2 landen):**
     - **Nauru (`NR`):** *Yaren* (de facto bestuurszetel, `-0.5477, 166.9209`, Wikidata `Q131083`).
     - **Palestina (`PS`):** *Ramallah* (`Q158119`) en *Gaza* (`Q47492`) staan wel in `ne_50m_populated_places`, maar met `FEATURECLA = "Admin-0 region capital"` en `ADM0CAP = 0`.
2. **`mledoze/countries`** ([GitHub](https://raw.githubusercontent.com/mledoze/countries/master/countries.json)):
   - Bevat voor alle 197 landen een `capital`-array (alleen Engelstalige namen, géén eigen hoofdstad-coördinaten — `latlng` is het landmiddelpunt).
3. **Wikidata SPARQL** ([query.wikidata.org](https://query.wikidata.org/), CC0):
   - Ideaal als verificatie- en verrijkingsbron voor actuele Nederlandse labels (`rdfs:label` met `lang="nl"`) en coördinaten (`P625`) via de `WIKIDATAID`s uit Natural Earth.

### 2.2 Gevonden verouderde/afwijkende hoofdsteden in Natural Earth v5.1.2

Uit onze audit blijkt dat `ne_50m_populated_places` op enkele punten verouderd of inconsistent is en dus een kleine gecureerde override-tabel vereist:
- **Kazachstan (`KZ`):** staat nog als **`Nur-Sultan`** (`Q1520`) — moet **Astana** zijn (herbenoemd in september 2022).
- **Burundi (`BI`):** heeft nog **`Bujumbura`** (`ADM0CAP=1`) — officiële politieke hoofdstad sinds 2019 is **Gitega** (`Q244684`).
- **Tanzania (`TZ`):** heeft `Dar es Salaam` als `ADM0CAP=1` en **Dodoma** (officiële hoofdstad) als `CAPALT=1`.
- **Benin (`BJ`):** heeft `Cotonou` als `ADM0CAP=1` en **Porto-Novo** (officiële hoofdstad) als `CAPALT=1`.
- **Sri Lanka (`LK`):** heeft `Colombo` als `ADM0CAP=1` en **Sri Jayewardenepura Kotte** (officiële wetgevende hoofdstad) als `CAPALT=1`.
- **Zuid-Afrika (`ZA`):** heeft `Pretoria`, `Bloemfontein` én `Kaapstad` als `ADM0CAP=1`, plus `Johannesburg` foutief als `FEATURECLA="Admin-0 capital"` (`ADM0CAP=0`).

### 2.3 Aanpak voor landen met meerdere hoofdsteden

Voor een kaart-quiz (`/wereld`, punt aanwijzen) is een **1-op-1 model met primaire hoofdstad + expliciete secundaire hoofdsteden** het duidelijkst en didactisch eerlijk:
- **Landen met 1 duidelijke grondwettelijke hoofdstad + aparte regeringszetel** → neem de officiële hoofdstad als `hoofdstad`-GeoFeature en vermeld de regeringszetel in `details`:
  - **Nederland (`NL`):** *Amsterdam* (`details`: "Hoofdstad van Nederland; regeringszetel is Den Haag").
  - **Maleisië (`MY`):** *Kuala Lumpur* (`details`: "Officiële hoofdstad; bestuurlijk centrum is Putrajaya").
  - **Ivoorkust (`CI`):** *Yamoussoukro* (`details`: "Officiële hoofdstad; economisch centrum is Abidjan").
  - **Tanzania (`TZ`):** *Dodoma* (`details`: "Officiële hoofdstad; grootste stad is Dar es Salaam").
  - **Benin (`BJ`):** *Porto-Novo* (`details`: "Officiële hoofdstad; regeringszetel is Cotonou").
  - **Eswatini (`SZ`):** *Mbabane* (`details`: "Bestuurlijke hoofdstad; koninklijke/wetgevende hoofdstad is Lobamba").
  - **Sri Lanka (`LK`):** *Sri Jayewardenepura Kotte* (of *Colombo*, liggen praktisch naast elkaar; op wereldschaal vrijwel identieke coördinaten, benoem beide in `details`).
- **Landen met meerdere officieel gescheiden hoofdsteden** → twee opties (voorkeur voor optie A):
  - **Zuid-Afrika (`ZA`):** *Pretoria* (bestuurlijk), *Kaapstad* (wetgevend) en *Bloemfontein* (rechterlijk). Optie A: sla **Pretoria** op als primaire hoofdstad (en optioneel een `MultiPoint` of alle drie als eigen hoofdstad-entry met duidelijke toevoeging zoals `"Pretoria (bestuurlijke hoofdstad Zuid-Afrika)"`, of laat `Foutafstand` bij de vraag *"Hoofdstad van Zuid-Afrika"* meten naar het dichtstbijzijnde punt van een `MultiPoint` `[Pretoria, Kaapstad, Bloemfontein]`). Als de vraag de **stadsnaam** toont (*"Waar ligt Pretoria?"*, *"Waar ligt Kaapstad?"*), is elk een gewoon `Point`-feature zonder ambiguïteit!
  - **Bolivia (`BO`):** *Sucre* (grondwettelijk) en *La Paz* (regeringszetel) — idem: bij stadsnaam-vraag eenduidig; bij land-vraag accepteren via `MultiPoint` of expliciete vermelding.
  - **Israël (`IL`) / Palestina (`PS`):** *Jeruzalem* (`IL`, betwiste status vermelden in `details`) en *Ramallah* (`PS`, bestuurlijk centrum; Oost-Jeruzalem als geclaimde hoofdstad vermelden in `details`).

---

## 3. Grote rivieren (`MultiLineString`) en Zeeën & meren (`Polygon`)

Alle drie de Natural Earth `1:50m` hydrografische lagen (v5.1.2, Public Domain) zijn volledig doorgelicht op dekking voor topografie-onderwijs, Nederlandse labels, Wikidata-IDs en TopoJSON-grootte.

### 3.1 Grote rivieren: `ne_50m_rivers_lake_centerlines.geojson`

- **Bron:** [`ne_50m_rivers_lake_centerlines.geojson`](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_rivers_lake_centerlines.geojson) (462 features, 808 KB GeoJSON; volledig geconverteerd naar TopoJSON met `mapshaper -simplify 50% keep-shapes quantization=100000`: **187,8 KB ongecomprimeerd / 53,4 KB gzipped**).
- **Dekking onderwijs-checklist:** **34 van de 35** getoetste wereldrivieren zijn aanwezig: Nijl, Amazone (`Amazonas`), Rijn (`Rhine`), Donau (`Danube`), Yangtze, Mississippi, Gele Rivier (`Huang`), Ganges, Indus, Mekong (`Mekong` + bovenloop `Lancang`), Wolga (`Volga`), Congo, Niger, Zambezi, Tigris, Eufraat (`Euphrates`), Elbe, Seine, Loire, Theems (`Thames`), Po, Ebro, Taag (`Tajo`), Colorado, Missouri, Rio Grande, Paraná, Orinoco, Murray, Ob, Jenisej (`Yenisey`), Lena, Amoer (`Amur`), Brahmaputra. Alleen de **Maas** (`Meuse`) ontbreekt op `1:50m` (zit wel in `ne_10m_rivers_lake_centerlines.geojson` van 7,3 MB, maar de Maas is al uitgebreid aanwezig op `/nl`).
- **Belangrijke technische bevindingen:**
  1. **Geen `name_nl` en geen `wikidataid`:** `ne_50m_rivers_lake_centerlines` heeft slechts 8 velden (`scalerank`, `featurecla`, `name`, `note`, `min_zoom`, `name_alt`, `name_en`, `min_label`) — **0 van de 462** features heeft een Nederlands label of Wikidata-ID.
  2. **Gesplitste segmenten:** Rivieren bestaan uit losse `River`- (359) en `Lake Centerline`-segmenten (103) én soms aparte namen voor boven-/benedenloop (bijv. Nijl = `Nile` + `Victoria Nile` + `Albert Nile` in 6 segmenten; Jenisej = `Yenisey` + `Verkhniy Yenisey` + `Malyy Yenisey` in 4 segmenten; Paraná = `Paraná` + `Paranaíba` in 4 segmenten; Mississippi = 2 segmenten).
- **Aanbevolen aanpak:** Gebruik een **gecureerde rivierentabel** in `scripts/` (bijv. 60–80 rivieren verdeeld over Tier 1/2/3, analoog aan `RIVERS_DATA` in [`scripts/generate_extra_features.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_extra_features.py#L532-L581)) die per Nederlandse riviernaam de bijbehorende Natural Earth `name`-segmenten groepeert en samenvoegt tot één `MultiLineString`, voorzien van `continent`, `tier` (1–3), `wikidataid` en `details`. Bij ~70 geselecteerde rivieren zakt de TopoJSON-grootte bovendien naar **~15–25 KB gzipped**.

### 3.2 Meren: `ne_50m_lakes.geojson`

- **Bron:** [`ne_50m_lakes.geojson`](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson) (412 `Polygon`-features, 856 KB GeoJSON; volledig als TopoJSON: **136,1 KB ongecomprimeerd / 36,0 KB gzipped**).
- **Dekking & metadata:** `name_nl` is ingevuld op **322/412** en `wikidataid` op **323/412** features. Van de 19 getoetste grote meren zijn er **18 aanwezig** (Victoriameer, Baikalmeer, Bovenmeer, Huronmeer, Michiganmeer, Eriemeer, Ontariomeer, Tanganyikameer, Malawimeer, Tsjaadmeer, Titicacameer, Dode Zee, Aralmeer/`South Aral Sea`, Balkasjmeer, Ladogameer, Meer van Genève, Bodenmeer, IJsselmeer).
- **Opvallend:** De **Kaspische Zee** zit **niet** in `ne_50m_lakes.geojson`, maar in `ne_50m_geography_marine_polys.geojson` (`Caspian Sea`). Daarnaast heeft `South Aral Sea` een Engelstalige `name_nl` en staat `IJsselmeer` foutief als `Alkaline Lake`.

### 3.3 Zeeën, oceanen, golven & straten: `ne_50m_geography_marine_polys.geojson`

- **Bron:** [`ne_50m_geography_marine_polys.geojson`](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_geography_marine_polys.geojson) (118 features: 109 `Polygon`, 9 `MultiPolygon`, 1,16 MB GeoJSON; volledig als TopoJSON: **237,2 KB ongecomprimeerd / 80,2 KB gzipped**).
- **Dekking & metadata:** `name_nl` en `wikidataid` zijn op **118/118** features ingevuld. Bevat **30 van de 31** getoetste wateren (alle 5 oceanen, Middellandse Zee, Noordzee, Oostzee, Zwarte Zee, Rode Zee, Caribische Zee, Golf van Mexico, Perzische Golf, Arabische Zee, Golf van Bengalen, Zuid- en Oost-Chinese Zee, Japanse Zee, Beringzee, Adriatische Zee, Egeïsche Zee, Ierse Zee, Het Kanaal, Straat van Gibraltar, Straat van Malakka, Hudsonbaai, Golf van Guinee, Golf van Biskaje, Tasmanzee, Koraalzee, én de Kaspische Zee). Alleen de **Straat van Hormuz** ontbreekt op `50m` (wel aanwezig in `ne_10m_geography_marine_polys.geojson`, 1,69 MB, dus eenvoudig als losse polygoon te patchen indien gewenst).
- **Kritieke datakwaliteit-bevindingen (bewezen uit primaire bron):**
  1. **Wikidata-vandalisme in Natural Earth v5.1.2:** `East China Sea` heeft letterlijk `'name_nl': 'Oost-Chinese Zee whoop whoop'`! Ook kleine inconsistenties zoals `'Egeïsche zee'` (kleine letter z) en `'Straat Malakka'` (zonder *van*). **Neem `name_nl` uit Natural Earth dus NOOIT ongefilterd over.**
  2. **Gesplitste oceanen:** `Atlantische Oceaan` (`Q97`) bestaat uit twee aparte features (`North Atlantic Ocean` en `South Atlantic Ocean`), en `Grote Oceaan` (`Q98`) bestaat uit `North Pacific Ocean` en `South Pacific Ocean`. Deze moeten in het generatiescript worden samengevoegd tot één `MultiPolygon` per oceaan (met als NL-naam `Grote Oceaan` en synoniem `Stille Oceaan`, of omgekeerd).

### 3.4 Reproduceerbare koppeling aan Nederlandse namen en moeilijkheidsgraden (tiers)

Net als `WATER_N2K_MAPPING` in [`scripts/generate_extra_features.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_extra_features.py#L256-L279) is een **expliciete gecureerde mappingtabel** (JSON in `scripts/`) de meest betrouwbare, onderhoudbare aanpak:
- **Sleutel:** `ne_names` (lijst van Natural Earth `name`-waarden om te mergen) of `wikidataid` (voor meren/zeeën).
- **Velden per item:** `id`, `naam` (geverifieerd Nederlands), `synoniemen` (bijv. `Stille Oceaan` / `Grote Oceaan`), `categorie` (`rivier`, `zee_oceaan`, `meer`), `subcategorie` (`oceaan`, `zee`, `golf`, `zeestraat`, `meer`), `continent` (of `continenten`-lijst voor grensoverschrijdende zeeën/rivieren), `tier` (`1` = basis/wereldberoemd, `2` = middelbaar/bekend, `3` = verdieping — waarbij Natural Earth `scalerank` als start-heuristiek kan dienen, maar handmatig op NL-schoolcurriculum wordt bijgesteld), en `details`.
- Door alleen de gecureerde selectie (bijv. ~60–80 rivieren + ~60–80 zeeën/oceanen/golven/straten + ~40–50 meren) op te nemen, blijft de gecombineerde hydrografie-TopoJSON zeer compact (**~70–100 KB gzipped**).

---

## 4. Belangrijke plaatsen & iconische gebouwen/monumenten

### 4.1 Aanbevolen reproduceerbare aanpak

Volg direct het bewezen patroon van `BUILDINGS_DATA` in [`scripts/generate_extra_features.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_extra_features.py#L851-L989), maar sla de gecureerde data op in overzichtelijke JSON-bestanden onder `scripts/` (bijv. `scripts/world_landmarks.json` en `scripts/world_cities.json`) in plaats van inline Python-tuples:

1. **Belangrijke wereldsteden (niet-hoofdsteden, bijv. New York, Sydney, Rio de Janeiro, Shanghai, Mumbai, Istanbul, Dubai, Los Angeles, Barcelona, Milaan, München, Sint-Petersburg, Toronto, Osaka, Lagos, Johannesburg, Kaapstad):**
   - **Geometrie & basisdata:** Haal coördinaten (`LATITUDE`, `LONGITUDE`) en `POP_MAX` uit `ne_50m_populated_places.geojson` (bevat 1.251 grote wereldsteden met `WIKIDATAID` en `NAME_NL`) op basis van een gecureerde lijst van Wikidata Q-IDs (bijv. 80–120 wereldsteden verdeeld over Tier 1/2/3 en alle 6 continenten).
   - **Geometrie-type:** `Point` (of kleine klikbare buffer-polygoon indien de UI voor alle features polygonen verwacht; op wereldschaal is een `Point`-GeoFeature met punt-afstand schoner en veel compacter).
2. **Iconische gebouwen & monumenten (bijv. Eiffeltoren, Colosseum, Sagrada Família, Acropolis, Big Ben, Brandenburger Tor, Piramides van Gizeh, Petra, Taj Mahal, Chinese Muur, Angkor Wat, Burj Khalifa, Vrijheidsbeeld, Golden Gate Bridge, Chichén Itzá, Machu Picchu, Christus de Verlosser, Sydney Opera House, Tafelberg/Moai Paaseiland):**
   - **Waarom geen live OSM/Overpass-scraping:** Overpass/Nominatim is traag, rate-limited en levert voor wereldmonumenten inconsistente NL-namen en onnodig gedetailleerde gebouwfoutprints die op wereldschaal toch sub-pixel zijn.
   - **Aanbevolen schema in `scripts/world_landmarks.json`:**
     ```json
     {
       "id": "WGB_eiffeltoren",
       "wikidataid": "Q243",
       "naam": "Eiffeltoren",
       "categorie": "gebouw",
       "subcategorie": "monument / toren",
       "land_code": "FR",
       "plaats": "Parijs",
       "continent": "Europa",
       "tier": 1,
       "lon": 2.2945,
       "lat": 48.8584,
       "details": "IJzeren toren uit 1889 (330 m) aan de Champ-de-Mars in Parijs, ontworpen door Gustave Eiffel"
     }
     ```
   - **Optionele Wikidata SPARQL-validatie:** Het Python-generatiescript kan (met `--verify-wikidata` vlag) via een enkele batch-SPARQL-query op [`https://query.wikidata.org/sparql`](https://query.wikidata.org/sparql) alle `wikidataid`s controleren op `rdfs:label` (`nl`) en `wdt:P625` (coördinaten) om typefouten of drift op te sporen, terwijl de standaard-build 100% offline/reproduceerbaar uit het JSON-bestand draait (zonder afhankelijkheid van externe API-rate-limits).

---

## 5. Samenvatting verwachte bundelgrootte voor GitHub Pages

| Bestand | Inhoud | Geschatte grootte (raw) | Geschatte grootte (gzip) |
| --- | --- | ---: | ---: |
| `data/world_countries.topo.json` | 197 landen (`ne_50m`, `-simplify 30% keep-shapes`, `q=100000`) + NL-namen, ISO-2/3, continent | ~261 KB | **~86 KB** |
| `data/world_features.topo.json` | 197 hoofdsteden + ~70 rivieren + ~110 zeeën/oceanen/meren + ~100 wereldsteden + ~80 gebouwen | ~280–350 KB | **~90–120 KB** |
| **Totaal `/wereld` + `/vlaggen` geodata** | **Alle wereld-GeoFeatures** | **~550–610 KB** | **~175–205 KB** |

Ter referentie: dit is lichter dan de huidige Nederlandse datasets in [`data/`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/data) (`woonplaatsen.topo.json` 1,1 MB + `extra_features.topo.json` 1,0 MB raw) en daarmee uitstekend geschikt voor snelle, statische levering via GitHub Pages.

---

## Primaire bronnen

- Natural Earth Vector v5.1.2 (Public Domain): [github.com/nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) (`ne_110m_admin_0_countries.geojson`, `ne_50m_admin_0_countries.geojson`, `ne_10m_admin_0_countries.geojson`, `ne_50m_populated_places.geojson`, `ne_50m_rivers_lake_centerlines.geojson`, `ne_50m_lakes.geojson`, `ne_50m_geography_marine_polys.geojson`)
- TopoJSON World Atlas v2.0.2: [github.com/topojson/world-atlas/blob/master/prepublish](https://github.com/topojson/world-atlas/blob/master/prepublish)
- Unicode CLDR Dutch Territories (`nl`): [github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-localenames-full/main/nl/territories.json](https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-localenames-full/main/nl/territories.json)
- World Countries (`mledoze/countries`): [github.com/mledoze/countries/blob/master/countries.json](https://github.com/mledoze/countries/blob/master/countries.json)
- Wikidata Query Service (CC0): [query.wikidata.org](https://query.wikidata.org/)
- Bestaande repo-pipeline & terminologie: [`scripts/generate_dataset.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_dataset.py), [`scripts/generate_extra_features.py`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/scripts/generate_extra_features.py), [`package.json`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/package.json), [`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md)
