# Onderzoeksrapport: Vlaggen-assets (SVG/bundeling), Nederlandse landnamen & afleiders voor `/vlaggen`

**Context:** GitHub issue [#10](https://github.com/MeijssenC-E/maps.meijssen.com/issues/10) van `MeijssenC-E/maps.meijssen.com` ([`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md)).  
**Scope:** Alle 197 standaardlanden (193 VN-lidstaten + Vaticaanstad `va`, Palestina `ps`, Taiwan `tw`, Kosovo `xk`) op een 100% statische GitHub Pages-site.

---

## 1. SVG-vlaggenpakket & bundelstrategie voor GitHub Pages

### 1.1 Vergelijking primaire bronnen: `lipis/flag-icons` vs. `hampusborgos/country-flags`

Beide repositories zijn direct geïnspecteerd via de GitHub API (`git/trees/main?recursive=1`, `package.json`, `README.md`, `LICENSE` en individuele SVG-bestanden):

| Criterium | [`lipis/flag-icons`](https://github.com/lipis/flag-icons) (`flags/4x3/` en `flags/1x1/`) | [`hampusborgos/country-flags`](https://github.com/hampusborgos/country-flags) (`svg/`) |
| :--- | :--- | :--- |
| **Versie / activiteit** | `v7.6.0` (laatste commit `2026-11-25`, 12.570 stars) | `v1.2.10` (`svg-country-flags`, laatste commit `2026-03-10`, 3.804 stars) |
| **Licentie** | **MIT** (formeel [`LICENSE`](https://github.com/lipis/flag-icons/blob/main/LICENSE)-bestand aanwezig) | **Public Domain** (`"license": "PD"` in [`package.json`](https://github.com/hampusborgos/country-flags/blob/main/package.json); gebaseerd op Wikimedia Commons, geen los `LICENSE`-bestand) |
| **Volledigheid (197 landen)** | **197 / 197 (100%)** in zowel `flags/4x3/` als `flags/1x1/` (271 totaal) | **197 / 197 (100%)** in `svg/` (255 totaal) |
| **Check speciale codes** | `xk` (8,1 KiB), `ps` (276 B), `tw` (2,4 KiB), `va` (28,0 KiB), `tl` (611 B), `ss` (398 B), `sz` (4,6 KiB) | `xk` (4,3 KiB), `ps` (202 B), `tw` (482 B), `va` (37,1 KiB), `tl` (298 B), `ss` (323 B), `sz` (6,3 KiB) |
| **Recente vlagwijziging (Syrië `sy`)** | Bijgewerkt naar nieuwe groen-wit-zwarte vlag (`#007a3d`) | Bijgewerkt naar nieuwe groen-wit-zwarte vlag (`#007a3d`) |
| **Aspect-ratio** | Gestandaardiseerd op **`4:3`** (`viewBox="0 0 640 480"`) of **`1:1`** (`512×512`) | **Originele wettelijke verhoudingen** (o.a. Nepal dubbel-wimpel, Zwitserland `1:1`, Vaticaanstad `1:1`, Qatar `28:11`, België `15:13`) |
| **Totale grootte (197 SVG's, ongecomprimeerd)** | **1.308.379 bytes (1,25 MiB)** voor `4x3` (1,25 MiB voor `1x1`) | **2.589.450 bytes (2,47 MiB)** |
| **Mediaan / Gemiddelde / Max** | Mediaan **725 B** · Gem. 6,6 KiB · Max **177,4 KiB** (`rs.svg`) | Mediaan **578 B** · Gem. 13,1 KiB · Max **236,0 KiB** (`sv.svg`) |
| **Uitschieters > 50 KiB** | **6 bestanden**: `rs` (177 KiB), `bo` (101 KiB), `mx` (83 KiB), `es` (79 KiB), `sv` (76 KiB), `me` (55 KiB) | **14 bestanden**: `sv` (236 KiB), `bo` (229 KiB), `af` (186 KiB), `ec` (173 KiB), `mx` (156 KiB), `do` (144 KiB), `pe` (114 KiB), `ht` (92 KiB), `bz` (84 KiB), `sm` (77 KiB), `rs` (73 KiB), `cr` (69 KiB), `hr` (66 KiB), `me` (58 KiB) |

*Bronnen: [`lipis/flag-icons` repo tree & `package.json`](https://github.com/lipis/flag-icons), [`hampusborgos/country-flags` repo tree & `README.md`](https://github.com/hampusborgos/country-flags).*

### 1.2 Aspect-ratio behandeling bij een vlaggentrainer

In een vlaggentrainer is de **vorm en verhouding** van een vlag een wezenlijk herkenningskenmerk:
- **Nepal (`np.svg`)** is de enige niet-rechthoekige nationale vlag ter wereld. In `hampusborgos/country-flags` heeft [`svg/np.svg`](https://github.com/hampusborgos/country-flags/blob/main/svg/np.svg) `viewBox="-17.582 -4.664 71.571 87.246"` (~0,82:1) met transparante achtergrond. In `lipis/flag-icons` heeft [`flags/4x3/np.svg`](https://github.com/lipis/flag-icons/blob/main/flags/4x3/np.svg) `viewBox="0 0 640 480"` met de vlag links uitgelijnd, waardoor rechts ~40% lege transparante ruimte ontstaat.
- **Zwitserland (`ch.svg`)** en **Vaticaanstad (`va.svg`)** zijn de enige twee vierkante nationale vlaggen (`1:1`). `hampusborgos` bewaart dit exact (`viewBox="0 0 32 32"` en `viewBox="0 0 2500 2500"`), terwijl `lipis/flag-icons` `4x3` beide verbreedt naar `640×480` — wat voor gebruikers met topografiekennis direct opvalt als onjuist.
- **Qatar (`qa.svg`, `1400×550` = 28:11)** en **België (`be.svg`, `45×39` = 15:13)** behouden in `hampusborgos` hun herkenbare silhouet.

**Visueel & eerlijkheidsadvies:**
- **Gebruik originele verhoudingen (`hampusborgos/country-flags`)** binnen een **uniforme kaartcontainer** (bijv. een vaste box met `aspect-ratio: 4 / 3`, `display: flex; align-items: center; justify-content: center; padding: 12px`, en op de `<img>` zelf `max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain`).
- Gebruik **`filter: drop-shadow(0 1px 4px rgba(0,0,0,0.18))`** op de `<img>` in plaats van een rechthoekige CSS-`border`. Zo blijven witte vlaggen (Japan, Polen, Zuid-Korea, Cyprus) scherp zichtbaar op een lichte achtergrond **zonder** dat Nepal een lelijke rechthoekige rand krijgt.
- In de 4-keuze modus (*Naam → Kies vlag*) is het feit dat Zwitserland/Vaticaanstad vierkant zijn en Nepal een dubbel-wimpel is een **eerlijke, leerzame visuele eigenschap** van de vlag zelf — geen bug.
- *Opmerking over grote wapenvlaggen*: door een eenmalige **SVGO**-optimalisatie in een importscript (bijv. `scripts/import_flags.py` / `svgo`) op de 197 `hampusborgos`-SVG's kan de totale bestandsgrootte (met name de 14 bestanden > 50 KiB) fors omlaag zonder zichtbaar kwaliteitsverlies.

### 1.3 Bundelstrategie voor GitHub Pages: losse SVG's vs. SVG-sprite vs. JSDelivr CDN

| Strategie | Netwerk / Laadtijd | Caching & Offline | Technische risico's | Oordeel |
| :--- | :--- | :--- | :--- | :--- |
| **A. Losse SVG's in `assets/flags/{iso2}.svg` via `<img>`** *(Aanbevolen)* | Laadt alleen de **1–4 vlaggen** per vraag (mediaan **578 B** raw, ~350 B over HTTP/2 + automatische gzip van GitHub Pages/Fastly). Volgende vraag kan stil voorgeladen worden via `new Image().src`. | 100% zelfgehost in het repo (net als `vendor/` van 1,3 MiB en `data/` van 2,1 MiB in [`maps.meijssen.com`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/package.json)). Werkt volledig lokaal/offline zonder externe afhankelijkheid. | Geen ID-botsingen; volledige SVG-isolatie door `<img>`; let op: serveer gewone `.svg`, **geen** `.svgz` (GitHub Pages dubbele-compressie bug; zie [GitHub Community #43528](https://github.com/orgs/community/discussions/43528)). | **Beste keuze** |
| **B. Eén gebundelde SVG-sprite (`<symbol>` + `<use>`)** | Forceert één upfront download van **1,25–2,47 MiB** (ongeveer 400–750 KiB gzipped) vóór de eerste vlag zichtbaar is. | Zelfgehost, 1 HTTP-request. | **Hoog risico op `<defs>`/`id`-botsingen** (bijv. `id="a"`, `clipPath`, `linearGradient` tussen verschillende vlaggen moeten allemaal geprefixt worden tijdens build), en `<use>` ondersteunt geen eenvoudige `object-fit: contain` bij wisselende `viewBox`-verhoudingen. | Afgeraden |
| **C. Extern CDN (bijv. JSDelivr)** | Extra DNS/TLS-handshake; niet sneller dan GitHub Pages' eigen Fastly CDN voor losse < 1 KiB bestanden. | **Geen offline-werking** bij lokale ontwikkeling; afhankelijk van externe derde partij (in strijd met het huidige self-hosted `vendor/`-patroon van de repo). | Risico op CDN-storing of upstream wijzigingen als versie niet gepind is. | Afgeraden |

**Conclusie sectie 1:** Importeer de 197 SVG's uit **`hampusborgos/country-flags` (`svg/`)** naar **`assets/flags/{iso2}.svg`** (eenmalig geoptimaliseerd met SVGO) en render ze via `<img>` met `object-fit: contain` + `drop-shadow` in een uniforme kaartcontainer, plus stille preload van de eerstvolgende vraag. *(Indien een uniforme 4:3-stijl en formele MIT-licentie de voorkeur krijgen boven authentieke verhoudingen, is `lipis/flag-icons` `flags/4x3/` het beste drop-in alternatief met dezelfde `assets/flags/{iso2}.svg`-structuur.)*

---

## 2. Nederlandse landnamen & zoekaliassen

### 2.1 Primaire bronnen voor canonieke Nederlandse landnamen

1. **Taalunie — Buitenlandse Aardrijkskundige Namen (BAN)** ([`namen.taalunie.org/landen`](https://namen.taalunie.org/landen)):
   - De gezaghebbende Nederlandse/Vlaamse standaard van de Commissie Aardrijkskundige Namen (CAN) voor gangbare Nederlandse landnamen (exoniemen), officiële namen en spelling ([Taalunie Kennisbank](https://www.taalunie.org/kennisbank/aardrijkskundige-namen-en-persoonsnamen)).
   - *Beperking:* Geen machine-leesbare JSON/API-export en auteursrechtelijk beschermde webpagina's (`© Taalunie 2026`). Ideaal als **redactionele referentie** voor grensgevallen.
2. **Unicode CLDR `nl` (`territories.json`)** ([`unicode-org/cldr-json`](https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-localenames-full/main/nl/territories.json), licentie `Unicode-3.0`):
   - **197 / 197 dekking** (inclusief `XK: "Kosovo"`, `TW: "Taiwan"`, `VA: "Vaticaanstad"`, `PS: "Palestijnse gebieden"` met `PS-alt-short: "Palestina"`).
   - Bevat bovendien direct `alt-short` (`US: "VS"`, `GB: "VK"`, `PS: "Palestina"`) en `alt-variant` (`CZ: "Tsjechische Republiek"`, `SZ: "Swaziland"`, `TR: "Türkiye"`, `CI: "Côte d’Ivoire"`, `CD: "Congo (DRC)"`, `CG: "Congo (Republiek)"`).
3. **Browser-API `Intl.DisplayNames(['nl'], { type: 'region' })`**:
   - Gebaseerd op dezelfde CLDR-data via ICU, maar **afgeraden als enige runtime-bron** voor de quiz omdat oudere browsers/OS-versies licht afwijkende ICU-versies hebben (bijv. `Swaziland` vs. `Eswatini`, `Wit-Rusland` vs. `Belarus`) en omdat je toch een statische `countries.json` nodig hebt voor aliassen, continent en afleiders.

### 2.2 Concrete verschillen tussen CLDR `nl` en Taalunie BAN (verplicht handmatig te cureren)

Direct geverifieerd tegen `unicode-org/cldr-json` (`nl/territories.json`) en `namen.taalunie.org/land/{iso2}`:

| ISO2 | Unicode CLDR `nl` (default) | Taalunie BAN (`namen.taalunie.org`) | Aanbevolen canonieke naam op `/vlaggen` |
| :--- | :--- | :--- | :--- |
| `ps` | `Palestijnse gebieden` (`short`: `Palestina`) | [`Palestina`](https://namen.taalunie.org/land/ps) | **`Palestina`** (sluit ook aan op [`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md#L16)) |
| `mm` | `Myanmar (Birma)` | [`Myanmar`](https://namen.taalunie.org/land/mm) | **`Myanmar`** (met `Birma` als alias — geen haakjes in de canonieke naam) |
| `by` | `Belarus` | [`Wit-Rusland`](https://namen.taalunie.org/land/by) *(opm.: sinds 2020 ook `Belarus` veel gebruikt)* | **`Belarus`** of **`Wit-Rusland`** (kies één, met de ander als primaire alias; `Wit-Rusland` is in het dagelijks Nederlands nog zeer gangbaar, `Belarus` is de officiële/CLDR-vorm) |
| `sz` | `Eswatini` (`variant`: `Swaziland`) | [`Swaziland`](https://namen.taalunie.org/land/sz) *(officieel: `Koninkrijk Eswatini`)* | **`Eswatini`** (met `Swaziland` als alias) |
| `gb` | `Verenigd Koninkrijk` (`short`: `VK`) | [`Groot-Brittannië` & `Verenigd Koninkrijk`](https://namen.taalunie.org/land/gb) | **`Verenigd Koninkrijk`** (met `VK`, `Groot-Brittannië`, `Engeland`, `UK` als aliassen) |
| `cd` | `Congo-Kinshasa` (`variant`: `Congo (DRC)`) | [`Congo (Kinshasa)`](https://namen.taalunie.org/land/cd) *(opm.: `Congo-Kinshasa` of `Democratische Republiek Congo`)* | **`Congo-Kinshasa`** (met `DR Congo`, `DRC`, `Democratische Republiek Congo`, `Zaïre` als aliassen) |
| `cg` | `Congo-Brazzaville` (`variant`: `Congo (Republiek)`) | `Congo (Brazzaville)` | **`Congo-Brazzaville`** (met `Republiek Congo` als alias) |

### 2.3 Normalisatieregels & veelgebruikte zoekaliassen

Voor de modus *Vlag → Typ naam* met klikbare voorstellen onder het invoerveld is een **genormaliseerde zoekfunctie** essentieel:
1. **Tekstnormalisatie** (op zowel gebruikersinvoer als landnaam + aliassen):
   - `toLowerCase()` + Unicode `normalize('NFD').replace(/[\u0300-\u036f]/g, '')` zodat `Belgie` → `België`, `Turkiye` → `Türkiye`, `Cote d'Ivoire` → `Côte d’Ivoire`, `Bosnie` → `Bosnië`, `Sao Tome` → `Sao Tomé en Principe`, `Haiti` → `Haïti`, `Israel` → `Israël`.
   - **Apostrof- en koppelteken-normalisatie**: CLDR gebruikt typografische apostrofs (`’`, U+2019 in `Bahama’s` en `Côte d’Ivoire`) terwijl gebruikers `'` of niets typen (`bahamas`). Vervang `['’‘`\-–—.,()]` door spatie of lege string en normaliseer dubbele spaties.
   - **Matching-volgorde voor voorstellen**: (1) prefix-match op canonieke naam, (2) prefix-match op alias, (3) woordstart-match (bijv. `Macedonie` → `Noord-Macedonië`, `Korea` → `Zuid-Korea` & `Noord-Korea`, `Emiraten` → `Verenigde Arabische Emiraten`, `Timor` → `Oost-Timor`), (4) substring-match. Toon bij een alias-match altijd de canonieke naam (eventueel met subtiele hint, bijv. `Verenigde Staten (VS)`), zodat de speler de officiële naam leert.

2. **Verplichte aliassenlijst (belangrijkste valkuilen)**:
   - `us` **Verenigde Staten**: `VS`, `USA`, `Amerika`, `Verenigde Staten van Amerika`, `United States`
   - `gb` **Verenigd Koninkrijk**: `VK`, `UK`, `Groot-Brittannië`, `Engeland`, `United Kingdom`, `Great Britain`
   - `cz` **Tsjechië**: `Tsjechische Republiek`, `Czechia`
   - `mk` **Noord-Macedonië**: `Macedonië`, `FYROM`
   - `sz` **Eswatini**: `Swaziland`
   - `cv` **Kaapverdië**: `Cabo Verde`, `Kaapverdische Eilanden`
   - `tr` **Turkije**: `Türkiye`, `Turkiye`
   - `cd` **Congo-Kinshasa**: `DR Congo`, `DRC`, `Democratische Republiek Congo`, `Congo (Kinshasa)`, `Zaïre`, `Kongo-Kinshasa`
   - `cg` **Congo-Brazzaville**: `Republiek Congo`, `Congo (Brazzaville)`, `Kongo-Brazzaville`
   - `kr` **Zuid-Korea**: `Korea`, `Republiek Korea`
   - `kp` **Noord-Korea**: `DPRK`, `Democratische Volksrepubliek Korea`
   - `ci` **Ivoorkust**: `Côte d'Ivoire`, `Cote d'Ivoire`
   - `mm` **Myanmar**: `Birma`, `Burma`
   - `by` **Belarus** / **Wit-Rusland**: wederzijdse alias
   - `tl` **Oost-Timor**: `Timor-Leste`
   - `va` **Vaticaanstad**: `Vaticaan`, `Heilige Stoel`
   - `ps` **Palestina**: `Palestijnse Gebieden`, `Staat Palestina`
   - `tw` **Taiwan**: `Republiek China`, `Formosa`
   - `ae` **Verenigde Arabische Emiraten**: `VAE`, `UAE`, `Emiraten`
   - `cf` **Centraal-Afrikaanse Republiek**: `CAR`
   - `ba` **Bosnië en Herzegovina**: `Bosnië`
   - `nl` **Nederland**: `Holland`
   - `fm` **Micronesia**: `Micronesië`, `Federale Staten van Micronesië`
   - `bo` **Bolivia**: `Bolivië`
   - `kn` **Saint Kitts en Nevis**: `Sint Kitts en Nevis`, `St. Kitts`
   - `lc` **Saint Lucia**: `Sint Lucia`, `St. Lucia`
   - `vc` **Saint Vincent en de Grenadines**: `Sint Vincent`, `St. Vincent`
   - `st` **Sao Tomé en Principe**: `São Tomé en Príncipe`, `Sao Tome`
   - `tt` **Trinidad en Tobago**: `Trinidad`
   - `ag` **Antigua en Barbuda**: `Antigua`
   - `sb` **Salomonseilanden**: `Solomoneilanden`, `Solomon Islands`
   - `bs` **Bahama's**: `Bahamas`, `De Bahama's`
   - `gm` **Gambia**: `De Gambia`
   - `ph` **Filipijnen**: `Filippijnen`
   - `ir` **Iran**: `Perzië`
   - `za` **Zuid-Afrika**: `ZA`

---

## 3. Slimme afleiders voor 4-keuze modus (*Naam → Kies vlag*)

Een puur willekeurige keuze uit 197 vlaggen maakt de 4-keuze modus vaak te makkelijk (bijv. Nederland naast Japan, Brazilië en Kenia). Met lichte metadata per land in `countries.json` (`continent` + optionele `similarGroup` / `similarFlags`) kunnen we **uitdagende maar eerlijke** afleiders genereren:

### 3.1 Aanbevolen selectie-algoritme (standaardmodus)
1. **Respecteer altijd het actieve Continent-filter**: als de speler filtert op bijv. *Europa*, komen alle 3 afleiders uit *Europa* (anders verraadt het continent het antwoord).
2. **Standaardmix voor de 3 afleiders** (bij *Alle continenten*):
   - **1 afleider** uit `similarFlags` (gelijkende vlaggen-groep, indien aanwezig en binnen actief filter),
   - **1 afleider** uit hetzelfde `continent`,
   - **1 afleider** willekeurig uit de overige landen in de actieve filterset (met terugval op zelfde continent of willekeurig als een laag leeg is).
3. **Eerlijkheidsregel voor *near-identical pairs***:
   - Markeer paren die op een klein scherm nauwelijks te onderscheiden zijn als `excludeFromDistractors`:
     - **Roemenië (`ro`) ↔ Tsjaad (`td`)** (identieke banen, alleen miniem tintverschil in blauw)
     - **Indonesië (`id`) ↔ Monaco (`mc`)** (identiek rood-wit, alleen aspect-ratio 2:3 vs. 4:5 en subtiele roodtint — al helpt de originele aspect-ratio van `hampusborgos` hier enigszins!)
   - Sluit deze paren standaard uit als elkaars afleider zodat de speler niet oneerlijk wordt afgestraft op schermkalibratie. (Optioneel kunnen ze wél meedoen in een aparte "Expert"-schakelaar.)

### 3.2 Compacte set gelijkende vlaggen-groepen (`similarGroups`)
Met ~18 kleine arrays in de metadata dek je vrijwel alle klassieke vlaggen-instinkers:
- **Rood-wit-blauw horizontaal:** `nl`, `lu`, `ru`, `py`, `hr`, `rs`, `si`, `sk`
- **Noordse kruisen:** `no`, `is`, `dk`, `se`, `fi`
- **Pan-Afrikaans (groen-geel-rood verticaal/horizontaal):** `ml`, `gn`, `sn`, `cm`, `gh`, `et`, `bj`, `cg`, `bo`
- **Groen-wit-oranje/rood verticaal:** `ie`, `ci`, `it`, `mx`, `ng`
- **Rood-wit tweekleur:** `id`, `mc`, `pl`, `sg`, `mt`, `at`, `lv`, `pe`
- **Pan-Arabisch (zwart-wit-groen-rood):** `eg`, `iq`, `ye`, `sy`, `jo`, `ps`, `sd`, `kw`, `ae`, `ly`
- **Gekartelde tweekleur:** `qa`, `bh`
- **Union Jack + sterren:** `au`, `nz`, `fj`, `tv`
- **Midden-Amerikaans blauw-wit-blauw:** `sv`, `hn`, `ni`, `gt`, `ar`, `uy`
- **Gran Colombia (geel-blauw-rood):** `co`, `ec`, `ve`
- **Sterren & strepen:** `us`, `lr`, `my`, `cl`, `cu`, `tg`, `gr`
- **Centrale schijf/cirkel:** `jp`, `bd`, `pw`, `la`, `ne`, `kr`
- **Zwart-rood-geel:** `de`, `be`, `ug`, `ao`
- **Halve maan & ster:** `tr`, `tn`, `pk`, `dz`, `mr`, `az`, `mv`, `uz`, `tm`, `km`, `my`, `sg`
- **Rood-wit-groen horizontaal:** `hu`, `bg`, `ir`, `tj`, `kw`
- **Blauw-geel-rood verticaal:** `ro`, `td`, `md`, `ad`
- **Blauw-rood tweekleur / wapen:** `ht`, `li`, `ph`, `cz`
- **Wit kruis op rood:** `ch`, `to`, `dk`, `ge`, `mt`

---

## Bronvermelding

- `lipis/flag-icons` (v7.6.0, MIT): <https://github.com/lipis/flag-icons>
- `hampusborgos/country-flags` (v1.2.10, Public Domain): <https://github.com/hampusborgos/country-flags>
- Taalunie — Buitenlandse Aardrijkskundige Namen (BAN): <https://namen.taalunie.org/landen> (o.a. [`/land/by`](https://namen.taalunie.org/land/by), [`/land/sz`](https://namen.taalunie.org/land/sz), [`/land/ps`](https://namen.taalunie.org/land/ps), [`/land/mm`](https://namen.taalunie.org/land/mm), [`/land/mk`](https://namen.taalunie.org/land/mk), [`/land/cd`](https://namen.taalunie.org/land/cd), [`/land/gb`](https://namen.taalunie.org/land/gb), [`/land/tr`](https://namen.taalunie.org/land/tr), [`/land/va`](https://namen.taalunie.org/land/va), [`/land/tl`](https://namen.taalunie.org/land/tl))
- Unicode CLDR JSON `nl/territories.json` (Unicode-3.0): <https://github.com/unicode-org/cldr-json/blob/main/cldr-json/cldr-localenames-full/main/nl/territories.json>
- GitHub Pages SVGZ dubbele-compressie discussie: <https://github.com/orgs/community/discussions/43528>
- Projectglossarium en bestaand repo-patroon: [`GLOSSARY.md`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/GLOSSARY.md), [`package.json`](file:///home/antigravity/MeijssenC-E/maps.meijssen.com/package.json)
