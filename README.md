# Geräteblick

Prototyp einer digitalen Warteschlange für Trainingsgeräte im Fitnessstudio. Entstanden im Rahmen der Seminararbeit im Modul Web Technologie (FOM).

**Simulation:** Alle Daten sind fiktiv. Die Warteschlange liegt im Browser und gleicht sich zwischen Tabs desselben Browsers ab. Verschiedene Geräte (Handys) sehen sich im Prototyp nicht. Der Ausbau zu einer echten App ist in [ARCHITEKTUR.md](ARCHITEKTUR.md) beschrieben.

| Aufruf | Wirkung |
|---|---|
| `/` | leitet direkt zur App weiter (ab v2.0; Parameter wie `?geraet=…` bleiben erhalten) |
| `/app/` | App Geräteblick: Jetzt, Geräte, Karte (am Rechner ab 1000 px Seitenleiste und zwei Spalten) |
| `/app/?geraet=latzug-links` | öffnet direkt ein Gerät (QR-Einstieg) |
| `/app/?ansicht=qr` | QR-Codes zum Ausdrucken |
| `/app/?fehler=1` | zeigt den Fehlerfall (Gerätedaten nicht ladbar) |
| `/app/?hell=1` | helle Variante (z. B. für Beamer) |

Technik: HTML, CSS, JavaScript (ES-Module), Daten in `data/devices.json` per `fetch`. Kein Build-Schritt, kein Framework. Lokal starten: `node server.js` oder jeder statische Webserver.

Datenherkunft, Schriften und Fremdcode: [SOURCES.md](SOURCES.md).
