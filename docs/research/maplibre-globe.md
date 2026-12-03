# Onderzoeksrapport: MapLibre GL 3D-wereldbol, labelvrije basemaps en wereld-geometrieën (Issue #8)

**Repository:** `MeijssenC-E/maps.meijssen.com`  
**Onderzochte lokale bestanden:** `vendor/maplibre-gl.js` (v5.24.1), `js/geometry.js`, `js/app.js`, `index.html`, `GLOSSARY.md`  
**Doel:** Technische onderbouwing voor de 3D/2D-wereldbol op `/wereld` en `/vlaggen` (kaartmodus) zonder backend of verplichte betaalde API-keys op statische GitHub Pages (`maps.meijssen.com`).

---

## 1. Labelvrije basemaps voor 3D-wereldbol (Normaal & Satelliet)

### 1.1 Normaal (blinde wereldkaart zonder plaats- of landnamen)

#### Belangrijke bevinding: CARTO vereist sinds augustus 2026 een API-key
De in de huidige Nederlandse kaart gebruikte CARTO-basemap (`https://basemaps.cartocdn.com/gl/positron-nolabels-gl-style/style.json`, zie `js/app.js:287`) is **niet langer bruikbaar zonder API-key**:
- Sinds eind augustus 2026 plaatst CARTO op verzoeken zonder `?key=YOUR_KEY` een diagonaal `"API KEY REQUIRED"`-watermerk (eerst op raster-tegels `basemaps.cartocdn.com/{style}/{z}/{x}/{y}.png`, en volgens de officiële documentatie verplicht voor zowel raster als vector v2).  
  *Bronnen:* [CartoDB/basemap-styles README](https://github.com/CartoDB/basemap-styles/blob/master/README.md), [CARTO Basemaps FAQ](https://docs.carto.com/faqs/carto-basemaps), [CARTO API key pagina](https://carto.com/basemaps/apikey/).
- Bovendien is de oude OpenMapTiles v1-tileset van CARTO sinds december 2025 deprecated (geen data-updates meer) en vervangen door Protomaps v2 (`tiles.basemaps.cartocdn.com/vector/carto.streets/v2/tiles.json?key=YOUR_KEY`).  
  *Bron:* [CartoDB/basemap-styles README](https://github.com/CartoDB/basemap-styles/blob/master/README.md).
- *Opmerking:* CARTO biedt wel een gratis niet-commerciële key tot 5M requests/maand met domein-restrictie (`maps.meijssen.com`), maar dit breekt de wens "zonder API-key" en introduceert een externe key-afhankelijkheid.

#### Vergelijking van key-loze opties voor "Normaal"

| Optie | Uiterlijk & detail | 3D-Globe compatibiliteit | CORS & GitHub Pages | Limieten / Voorwaarden | Oordeel |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Zelf-gehoste Natural Earth-stijl (lokaal TopoJSON/GeoJSON)** | Strakke, rustige blinde kaart: oceaan-`background`, land-`fill`, subtiele landsgrens-`line` (optioneel aan/uit per moeilijkheidsgraad). Detail goed voor z0–z7 (50m) of z0–z9 (10m). | **Uitstekend.** 100% vector, geen externe tegel-artefacten, direct klaar op `load`. | **100% eigen domein** (nul CORS-risico, werkt offline/gecached). | **Public Domain** ([Natural Earth](https://www.naturalearthdata.com/)). Nul rate-limits, nul API-keys. | **Aanbevolen als basislaag / fallback.** |
| **B. OpenFreeMap (`tiles.openfreemap.org/planet`) + eigen labelvrije `style.json`** | Haarscherpe vector-basemap (OSM-stijl zoals Positron/Bright) tot z14+ met kusten, rivieren, meren, wegen en landsgrenzen, maar **alle `type: "symbol"` lagen verwijderd** in een eigen JSON op `maps.meijssen.com`. | **Uitstekend.** Standaard vector-tiles (OpenMapTiles schema) werken direct op MapLibre v5 3D-globe. | **Volledig ondersteund** voor publieke websites. | **Geen API-key, geen registratie, geen request-limieten.** OpenStreetMap + OpenMapTiles attributie vereist (automatisch in MapLibre). Geen SLA (community-project). *Bron:* [OpenFreeMap Quick Start](https://openfreemap.org/quick_start/), [Make with MapLibre Basemaps](https://makewithmaplibre.com/basemaps/). | **Aanbevolen primair voor `/wereld`** (waar detail op z8–z14 nodig is voor hoofdsteden, rivieren, meren, gebouwen). |
| **C. CARTO Positron No Labels (`basemaps.cartocdn.com`)** | Zeer rustig, vertrouwd van `/nl`. | Goed (vector en raster). | CORS OK, maar **API-key verplicht** sinds aug 2026. | Zonder key: `"API KEY REQUIRED"`-watermerk. Met gratis key: 5M req/mnd niet-commercieel. *Bron:* [CARTO Basemaps](https://carto.com/basemaps/). | **Afgeraden** als key-loze optie. (Ook aandachtspunt voor bestaand `/nl` in `js/app.js:287`!) |

#### Aanbeveling voor "Normaal"
- **Hybride / gelaagde aanpak (best of both worlds):**
  1. Gebruik een **zelf-gehoste labelvrije MapLibre-stijl** (bijv. `data/styles/world-normal.json` of inline in `js/world-globe.js`) gebaseerd op **OpenFreeMap Positron zonder `symbol`-lagen** (`https://tiles.openfreemap.org/planet`) voor hoog detail (rivieren, meren, eilandjes, wegen op z0–z14).
  2. Voor **`/vlaggen` (kaartmodus)** (en als instant-fallback op `/wereld` indien OpenFreeMap niet bereikbaar is) volstaat een **puur lokale Natural Earth-stijl** (oceaan-background + de toch al geladen 197 landen-TopoJSON als `fill` + `line`): nul externe requests, nul vertraging en volledige controle over landsgrenzen.

---

### 1.2 Satelliet (satellietbeelden zonder labels)

| Optie | URL-template & Tiling | Zoom-dekking | 3D-Globe & CORS | Licentie / Gebruiksvoorwaarden | Oordeel |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Esri World Imagery** *(al gebruikt in `js/app.js:303`)* | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` *(let op `{y}` vóór `{x}`, `tileSize: 256`, JPEG)* | **z0–z19** (wereldwijd betrouwbaar z0–z15; 0,3–1m detail op z16–z19 in VS/Europa/steden). *Bron:* [ArcGIS World Imagery docs](https://doc.arcgis.com/en/data-appliance/7.2/maps/world-imagery.htm), [NextGIS QMS](https://qms.nextgis.com/geoservices/1300/). | Werkt direct als MapLibre `raster` source op 3D-globe; CORS staat browser-fetch toe. Zet `maxzoom: 15` (of `17`) zodat MapLibre in afgelegen gebieden overscaled i.p.v. grijze "Map data not yet available"-tegels te tonen. | **Esri Master License Agreement.** Geen API-key vereist op dit publieke endpoint, maar verplichte bronvermelding (`Esri, Maxar, Earthstar Geographics, and the GIS User Community` / `Powered by Esri`) en verbod op offline caching/bulk export. Commercieel/grootschalig gebruik vereist formeel een ArcGIS-account. *Bron:* [Esri Attribution KB](https://support.esri.com/en-us/knowledge-base/what-is-the-correct-way-to-cite-an-arcgis-online-basema-000012040). | **Aanbevolen primair** voor Satelliet (consistent met `/nl`, hoogste detail op z12–z15+ voor gebouwen/steden). |
| **B. EOX Sentinel-2 Cloudless** *(gebruikt in officiële MapLibre Globe-demo)* | `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg` (of `s2cloudless_3857` voor 2016) *(let op `{y}` vóór `{x}`, `tileSize: 256`)* | **z0–z14** (10m globale Sentinel-2 mozaïek, volledig wolkenvrij). | **Referentie-implementatie** in [MapLibre Globe Atmosphere example](https://maplibre.org/maplibre-gl-js/docs/examples/display-a-globe-with-an-atmosphere/). CORS ondersteund. | **CC BY 4.0** (2016/2017, ook commercieel) of **CC BY-NC-SA 4.0** (2018–2025, niet-commercieel). Verplichte attributie: `Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data)`. Gratis servers kunnen rate-limiten bij drukte. *Bron:* [EOxCloudless](https://s2maps.eu/), [TechnicalGIS 2026](https://www.technicalgis.com/tutorials/xyz-tile-urls-qgis/). | **Uitstekend open-license alternatief / fallback** voor wereldbol (z0–z14). |

#### Aanbeveling voor "Satelliet"
- Gebruik **Esri World Imagery** met `maxzoom: 15` (of `16` voor gebouwen/landmarks op `/wereld`) en `tileSize: 256` als primaire satellietlaag, met correcte attributie in de `AttributionControl`. Houd **EOX Sentinel-2 Cloudless** (`s2cloudless_3857`, CC BY 4.0) achter de hand als 100% open-licensed fallback.

---

## 2. MapLibre GL JS v5.24.1 (`vendor/maplibre-gl.js`) Globe & 2D-toggle

Alle onderstaande API's en gedragingen zijn rechtstreeks geverifieerd in `vendor/maplibre-gl.js` (versie `"5.24.1"`, UMD-bundle met globale `maplibregl`).

### 2.1 Exacte API voor 3D-globe & live 2D-toggle

1. **Direct starten in 3D-globe (aanbevolen):**
   Neem `projection` op als top-level property in het inline `style`-object bij `new maplibregl.Map(...)`:
   ```js
   const map = new maplibregl.Map({
     container: 'map',
     center: [10, 20],
     zoom: 1.6,
     style: {
       version: 8,
       projection: { type: 'globe' },
       sky: {
         'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0]
       },
       sources: { /* ... */ },
       layers: [ /* ... */ ]
     }
   });
   ```
   *Bron:* [MapLibre Style Spec — Projection](https://maplibre.org/maplibre-style-spec/projection/), [MapLibre Globe Atmosphere Example](https://maplibre.org/maplibre-gl-js/docs/examples/display-a-globe-with-an-atmosphere/), en `vendor/maplibre-gl.js` (check op `r.style?.projection?.type === "globe"`).

2. **Starten via `style.load` (bij externe style-URL):**
   `map.setProjection(...)` roept intern `this.style._checkLoaded()` aan (`vendor/maplibre-gl.js`, offset `805731`). Aanroepen vóór `style.load` gooit een fout (`Style is not done loading`). Gebruik dus:
   ```js
   map.on('style.load', () => {
     map.setProjection({ type: 'globe' });
   });
   ```

3. **Live wisselen tussen 3D-wereldbol en 2D-kaart:**
   ```js
   // Naar 2D (Web Mercator):
   map.setProjection({ type: 'mercator' });

   // Terug naar 3D (Adaptieve wereldbol):
   map.setProjection({ type: 'globe' });

   // Huidige projectie opvragen:
   const current = map.getProjection()?.type; // 'globe' | 'mercator' | undefined
   ```
   MapLibre v5.24.1 exporteert ook `new maplibregl.GlobeControl()` (`e.GlobeControl` aanwezig in `vendor/maplibre-gl.js`, offset `1043560`), maar voor een consistente Nederlandse UI met `maps.meijssen.com` is een eigen knop (die `map.setProjection(...)` aanroept) netter.

4. **Wat `{ type: 'globe' }` intern doet in v5.24.1:**
   In `vendor/maplibre-gl.js` (offset `806682`) wordt de preset `"globe"` automatisch vertaald naar:
   ```js
   ["interpolate", ["linear"], ["zoom"], 11, "vertical-perspective", 12, "mercator"]
   ```
   Tussen zoom 0 en 11 is de kaart een echte 3D-bol (`vertical-perspective`), en bij diep inzoomen (z11–z12) vloeit hij naadloos over in platte Mercator. Voor een wereld-topografietrainer is dit ideaal (geen vervorming op wereldschaal, nauwkeurig klikken op stads-/gebouwniveau).

### 2.2 Bekende beperkingen & valkuilen in MapLibre v5.24.1 Globe-mode

| Gebied | Valkuil / Beperking in v5.24.1 | Bron | Mitigatie voor `maps.meijssen.com` |
| :--- | :--- | :--- | :--- |
| **`setStyle()` bij basemap-wissel** | `map.setStyle()` vervangt de hele `Style`, reset een via `setProjection()` ingestelde projectie én valt in v5 globe-mode terug op een volledige style-rebuild (flikkering + verlies van runtime GeoJSON-lagen). | [maplibre-gl-js #7314](https://github.com/maplibre/maplibre-gl-js/issues/7314), `vendor/maplibre-gl.js` | **Geen `setStyle()` gebruiken voor Normaal ↔ Satelliet.** Definieer beide basemaps in één `style` en schakel alleen `map.setLayoutProperty(id, 'visibility', 'visible' \| 'none')`. |
| **`fitBounds()` / `cameraForBounds()` crash bij grote padding** | In `vendor/maplibre-gl.js` (offset `776338`) leest `cameraForBoxAndBearing` direct `s.center` zonder null-check; wanneer `top + bottom >= height` of `left + right >= width` crasht `fitBounds` met `TypeError: Cannot read properties of undefined (reading 'center')`. | [maplibre-gl-js #8538](https://github.com/maplibre/maplibre-gl-js/issues/8538) (pas na v5.24.1 gefixt), `vendor/maplibre-gl.js` | Bouw een helper `safeFitBounds(bounds, opts)` die `padding` altijd clampt tot max `Math.floor(containerSize * 0.3)` en bij ongeldige bounds terugvalt op `flyTo({ center, zoom })`. |
| **`maxBounds` genegeerd in globe** | `maxBounds` wordt in 3D-globe niet afgedwongen. | [maplibre-gl-js #6483](https://github.com/maplibre/maplibre-gl-js/issues/6483) | Gebruik voor Continent-filters `flyTo`/`safeFitBounds` om de camera te richten, zonder te leunen op `maxBounds`. |
| **DOM `Marker` aan achterkant bol** | `Marker._updateOpacity` (`vendor/maplibre-gl.js`, offset `1024836`) zet `opacity` op `opacityWhenCovered` (default `'0.2'`, strikte string-check!) en class `.maplibregl-marker-covered`, maar de DOM-node blijft hover-/klikbaar. | [maplibre-gl-js #7433](https://github.com/maplibre/maplibre-gl-js/issues/7433), `vendor/maplibre-gl.js` | **Gebruik GeoJSON `circle`-lagen i.p.v. DOM `Marker`s** voor de Gok en doelpunten: WebGL-lagen worden automatisch door de 3D-bol geoccludeerd. Als toch een `Marker` gebruikt wordt: geef `opacityWhenCovered: '0'` (als string) en CSS `.maplibregl-marker-covered { pointer-events: none; }`. |
| **GeoJSON `fill`/`line` & ±180° anti-meridiaan** | `geojson-vt` knipt geometrieën in `[-180, 180]`. Een polygoon of `LineString` die direct van `+179°` naar `-179°` springt, trekt een streep dwars over de hele wereldbol. | [RFC 7946 §3.1.9](https://datatracker.ietf.org/doc/html/rfc7946#section-3.1.9), [MapLibre 180th meridian example](https://maplibre.org/maplibre-gl-js/docs/examples/display-line-that-crosses-180th-meridian/) | (1) Gebruik RFC 7946-conforme landpolygonen (Natural Earth splitst Rusland, Fiji, VS/Alaska, Kiribati al op ±180°). (2) Splits de `Foutafstand`-verbindingslijn via SLERP-interpolatie in een `MultiLineString` op elke ±180°-kruising. |
| **Wereldkopieën in 2D (`lng` buiten ±180°)** | In 2D-Mercator (`renderWorldCopies: true`) kan `e.lngLat.lng` bij klikken op een gekopieerde wereldhelft bijv. `-190°` of `+210°` zijn. | [MapLibre `LngLat.wrap()`](https://maplibre.org/maplibre-gl-js/docs/API/classes/LngLat/) | Roep bij elke klik altijd `e.lngLat.wrap()` aan voordat coördinaten naar `TopoGeometry` gaan. |
| **Polen (±85.051129°)** | In v5.24.1 is het Web Mercator-domein begrensd op ±85.051129° (`vendor/maplibre-gl.js`, offset `16350`); GeoJSON voorbij ±85° kan artefacten geven. | [maplibre-gl-js #6072](https://github.com/maplibre/maplibre-gl-js/issues/6072) | Geen blocker voor de 197 landen uit `GLOSSARY.md` (noordelijkste landpunt ~83.6°N, zuidelijkste ~55.9°S; Antarctica is geen Land). |
| **Mobiele GPUs & `sky`** | Oudere Android/Mali GPUs hebben incidentele sky- of precisie-issues. | [maplibre-gl-js #6916](https://github.com/maplibre/maplibre-gl-js/issues/6916), [#7419](https://github.com/maplibre/maplibre-gl-js/issues/7419) | Houd de `sky`-configuratie minimaal (alleen `atmosphere-blend`) en geef de `#map`-container een donkere ruimte-achtergrondkleur als nette fallback. |

---

## 3. Geodesische Foutafstand & point-in-polygon op wereldschaal

Inspectie van het bestaande `js/geometry.js` (214 regels, UMD-module `TopoGeometry`):

### 3.1 Wat is herbruikbaar vs. wat moet aangepast worden?

| Onderdeel in `js/geometry.js` | Status voor wereldschaal | Analyse |
| :--- | :--- | :--- |
| `R = 6371.0088` (r. 14) | **Herbruikbaar** | IUGG WGS84 gemiddelde aardstraal in km — standaard voor wereldwijde sferische afstand. |
| `haversineDistance(p1, p2)` (r. 192–203) | **Herbruikbaar (met 1 clamp)** | Exact voor alle wereldschaal-afstanden inclusief over de anti-meridiaan (dankzij periodiciteit van `sin(dLon/2)`). **Kleine fix:** clamp `a = Math.min(1, a)` vóór `Math.sqrt(1 - a)` om `NaN` bij exact antipodale punten te voorkomen. |
| `isPointInPolygon` / `isPointInGeometry` (r. 39–63) | **Herbruikbaar** | Ondersteunt al `Polygon` met gaten (bv. Zuid-Afrika/Lesotho, Italië/Vaticaanstad/San Marino), `MultiPolygon` (eilandstaten, exclaves, gesplitste anti-meridiaanlanden) en `GeometryCollection`. |
| `isPointInRing(point, ring)` (r. 22–33) | **Herbruikbaar onder 2 voorwaarden** | 2D ray-casting op `[lon, lat]` werkt correct op wereldschaal **mits**: (1) alle bron-polygonen RFC 7946-conform gesplitst zijn op ±180° (standaard bij Natural Earth voor Rusland, Fiji, VS/Alaska, Kiribati), en (2) het klikpunt `point[0]` eerst genormaliseerd wordt naar `[-180, 180]` (`normalizeLon`). |
| `getClosestPointOnSegment(p, a, b)` (r. 70–95) | **NIET geschikt — vervangen door sferische 3D-vector-projectie** | Gebruikt een lokale equirectangulaire benadering rond `p[1]` (commentaar r. 67: *"for distances <= 500 km"*). Op wereldschaal faalt dit ernstig door: (1) **schaalfout tot factor ~3x** bij grote breedtegraadverschillen (`cos(p[1])` is niet geldig voor ver verwijderde segmenten), (2) **anti-meridiaan-fout** (`a[0] - p[0]` geeft `-358°` i.p.v. `+2°`), (3) **grootcirkelafwijking** op lange rechte landsgrenzen (VS–Canada, Sahara-grenzen), en (4) mogelijke deling door `0` bij `lat = ±90°`. |

### 3.2 Aanbevolen algoritme: 3D-eenheidsbol punt-tot-grootcirkelboog

Voeg aan `js/geometry.js` een sferische variant toe (of vervang `getClosestPointOnSegment` volledig, want op korte afstanden ≤ 500 km is de 3D-vector-methode minstens zo nauwkeurig als equirectangulair en blijft `/nl` 100% compatibel):

1. **Conversie naar 3D-eenheidsvector** `toVec3([lon, lat])`:
   $$x = \cos\varphi\cos\lambda,\quad y = \cos\varphi\sin\lambda,\quad z = \sin\varphi$$
2. **Projectie van punt $P$ op grootcirkelboog $A \to B$**:
   - Bereken de normaal op het grootcirkelvlak: $N = A \times B$.
   - Als $|N| < 10^{-12}$ (samenvallende of antipodale eindpunten): neem het dichtstbijzijnde eindpunt via `angularDistance(P, A)`.
   - Projecteer $P$ op het vlak: $Q_{\text{raw}} = P - (P \cdot \hat{N})\hat{N}$ en normaliseer $Q = Q_{\text{raw}} / |Q_{\text{raw}}|$.
   - Controleer of $Q$ op de korte boog tussen $A$ en $B$ ligt: $(A \times Q) \cdot N \ge 0$ én $(Q \times B) \cdot N \ge 0$.
   - Zo ja: dichtstbijzijnde punt is $Q$, hoekafstand is $\text{atan2}(|P \times Q|, P \cdot Q)$ (numeriek stabiel voor zowel 1 meter als 20.000 km!).
   - Zo nee: kies het eindpunt ($A$ of $B$) met de kleinste hoekafstand tot $P$.
   - Afstand in km: $d = R \cdot \theta$; converteer dichtstbijzijnde 3D-vector terug naar `[lon, lat]` via `atan2(y, x)` en `atan2(z, hypot(x, y))`.
3. **Geodesische verbindingslijn voor weergave op de wereldbol (`buildGreatCircleArc(p1, p2, steps = 48)`):**
   - Bereken SLERP tussen `toVec3(p1)` en `toVec3(p2)` en converteer tussenpunten naar `[lon, lat]`.
   - Splits de lijn automatisch in een GeoJSON `MultiLineString` op elke overgang waar `Math.abs(lon[i] - lon[i-1]) > 180`, met een geïnterpoleerd kruispunt op `±180°`. Zo loopt de `Foutafstand`-lijn op zowel de 3D-bol als de 2D-kaart altijd langs de kortste grootcirkelboog zonder strepen dwars over de kaart.

**Performance:** Voor één actieve opdracht (1 GeoFeature, zelfs Rusland of Canada met ~2.000–5.000 segmenten op Natural Earth 50m) draait de 3D-vector-lus in < 1 ms in moderne browsers — geen extra dependencies (zoals Turf.js) nodig.

---

## 4. Gedeelde module-architectuur: `js/world-globe.js`

Om te voorkomen dat `/wereld` en `/vlaggen` (kaartmodus *Vlag → Wijs land aan op de kaart*) MapLibre-initialisatie, basemaps, projectie-toggle en overlay-beheer dupliceren, is een gedeelde, framework-loze UMD/IIFE-module `js/world-globe.js` (in dezelfde stijl als `js/geometry.js`) de schoonste opzet.

### 4.1 Verantwoordelijkheden van `window.WorldGlobe`

```
js/world-globe.js  (gedeeld door /wereld en /vlaggen)
├── MapLibre GL v5.24.1 lifecycle (init, resize, destroy)
├── Eén gecombineerde style (geen setStyle()-rebuild!)
│   ├── Basemap 'normal': OpenFreeMap vector (zonder symbol-lagen) óf lokale Natural Earth-stijl
│   ├── Basemap 'satellite': Esri World Imagery (tileSize 256, maxzoom 15/16)
│   └── Sky / atmosphere preset
├── Projectiebeheer: 'globe' (default) ↔ 'mercator' via map.setProjection()
├── Standaard GeoJSON overlay-sources & -layers (GPU-occluded op 3D-bol):
│   ├── countries-base   (optionele klikbare/subtiele landsgrenzen)
│   ├── target-feature   (fill + line + circle voor onthulde GeoFeature / Land)
│   ├── guess-point      (circle voor bevestigde of voorlopige Gok)
│   └── error-arc        (MultiLineString grootcirkelboog van Gok naar nearestPoint)
├── Veilige camera-helpers:
│   ├── flyToContinent(continentKey)
│   └── safeFitFeature(feature, opts)   // clampt padding tegen issue #8538
└── Genormaliseerde events:
    └── onClick((lngLatWrapped) => ...) // altijd e.lngLat.wrap()
```

### 4.2 Beknopte publieke API (`WorldGlobe.create(containerId, options)`)

- **`setProjection('globe' | 'mercator')`**: schakelt live tussen 3D-wereldbol en 2D-kaart; slaat keuze desgewenst op in `localStorage`.
- **`setBaseLayer('normal' | 'satellite')`**: schakelt `visibility` van de basemap-lagen zonder `setStyle()` aan te roepen (behoudt projectie én alle actieve overlays).
- **`setCountriesSource(geojson, { showBorders })`**: laadt de 197 landen eenmalig voor basis-grenzen en optionele hover/highlight.
- **`setPendingGuess(lngLat)`**: toont de voorlopige Gok als `circle`-layer op de bol (vervangt DOM `Marker`).
- **`showRoundResult({ guessLngLat, targetFeature, nearestPoint, inside })`**: tekent de gevraagde GeoFeature (groen/oranje), de eventuele geodesische `Foutafstand`-boog (`buildGreatCircleArc`) en vliegt/zoomt via `safeFitFeature` naar het resultaat.
- **`clearRound()`**: leegt `guess-point`, `target-feature` en `error-arc`.
- **`flyToContinent(continent)`**: vliegt naar vooraf gedefinieerde `[lon, lat, zoom]`-presets voor Europa, Azië, Afrika, Noord-Amerika, Zuid-Amerika, Oceanië of Wereld.

### 4.3 Hergebruik tussen `/wereld` en `/vlaggen`
- **`/wereld`**: initialiseert `WorldGlobe.create('map', { initialProjection: 'globe', enableSatellite: true, basemapNormal: 'openfreemap-nolabels' })`, koppelt klik → `TopoGeometry.getDistanceToGeometry` (wereldschaal 3D-vector) → `showRoundResult(...)`.
- **`/vlaggen` (Oefenmodus *Vlag → Wijs land aan op de kaart*)**: initialiseert exact dezelfde `WorldGlobe.create('flag-map', { initialProjection: 'globe', enableSatellite: false, basemapNormal: 'natural-earth-local' })` (of met satelliet-toggle als gewenst), hergebruikt 100% van de 3D/2D-toggle, continent-focus en resultaatweergave, en evalueert de Gok tegen de land-polygoon (`inside === true` → `Foutafstand = 0 km`, anders afstand tot landsgrens).
