# Topografie Trainer (maps.meijssen.com)

Een interactieve kaart- en topografieapplicatie met drie onderdelen: Nederland (`/nl`), Wereld (`/wereld`) en Vlaggen (`/vlaggen`).

## Language

**GeoFeature**:
Een geografisch object op de kaart waarnaar in een opdracht gevraagd kan worden, voorzien van een naam, categorie, geometrie (polygoon, lijn of punt) en metadata — zowel op Nederlandse schaal (woonplaatsen, snelwegen, wateren, gebouwen) als op wereldschaal (landen, hoofdsteden, rivieren, zeeën, meren en belangrijke plaatsen/gebouwen).
_Avoid_: Object, item, marker, pin

**Woonplaats**:
Een formeel vastgestelde BAG-woonplaats in Nederland (volgens CBS-tabel `86312NED`), gerepresenteerd als een polygoon met bijbehorende gemeente, provincie en inwonersaantal.
_Avoid_: Stad, dorp, gemeente, punt

**Land**:
Een van de 197 standaardlanden op `/wereld` en `/vlaggen` (de 193 VN-lidstaten, Vaticaanstad, Palestina, Taiwan en Kosovo), met Nederlandse naam, bijbehorende vlag, continent en landsgrens-polygoon.
_Avoid_: Staat, natie, gebied

**Continent**:
Het werelddeel waartoe een Land of wereld-GeoFeature behoort (Europa, Azië, Afrika, Noord-Amerika, Zuid-Amerika, Oceanië), gebruikt als regiofilter op `/wereld` en `/vlaggen`.
_Avoid_: Regio, werelddeel-groep

**Oefenmodus**:
De spelvorm waarin de speler op `/vlaggen` vlaggen oefent: *Vlag → Typ naam* (met voorstellen onder het invoerveld), *Naam → Kies vlag* (4 keuzes), of *Vlag → Wijs land aan op de kaart*.
_Avoid_: Interview optie, quiztype, spelmodus

**Vraagpool**:
De actieve deelverzameling van GeoFeatures of vlaggen die voldoet aan de huidige filterinstellingen (zoals categorie, moeilijkheidsgraad, provincie of Continent) en in de huidige sessie nog niet als Beheerst is afgevinkt.
_Avoid_: Lijst, wachtrij, dataset

**Gok**:
Het antwoord dat de speler bevestigt op een opdracht: een punt op de kaart/wereldbol (bevestigd met OK), een gekozen vlag of een gekozen landnaam.
_Avoid_: Klik, antwoord, poging

**Foutafstand**:
De kortste afstand in kilometers van de Gok tot de rand van de polygoon (of lijn/punt) van de gevraagde GeoFeature; bedraagt 0 km wanneer de Gok binnen de polygoon valt.
_Avoid_: Score, afwijking, centroïde-afstand

**Beheerst**:
De status van een GeoFeature of vlag die binnen de geldende foutmarge (of exact bij meerkeuze/typen) goed is beantwoord; wordt in `localStorage` opgeslagen (op `/vlaggen` apart per Oefenmodus) en komt niet meer terug in de Vraagpool totdat de voortgang wordt gereset.
_Avoid_: Geleerd, afgerond, voltooid


