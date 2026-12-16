# Architektur (v2.0)

| Datei | Aufgabe | Ausbau zur echten App |
|---|---|---|
| `index.html` | Weiterleitung zur App (Produktseite entfiel in v2.0) | bleibt |
| `app/index.html`, `app/styles.css` | Gerüst und Designsystem „Leitstand“ (Tokens, Komponenten, Handy/Tablet/Rechner) | bleibt |
| `app/js/app.js` | Ansichten Jetzt, Geräte, Gerät, Karte, Training, QR; Navigation über die Adresse | bleibt; spricht nur mit der Store-Schnittstelle |
| `app/js/ui/map.js` | Grundriss als SVG, Gerätemarken (Form + Farbe), Laufweg vom Eingang | bleibt |
| `app/js/ui/format.js`, `app/js/ui/icons.js` | Escaping, Zeitformate, Linien-Symbole | bleibt |
| `app/js/plan.js` | gewählter Trainingsplan pro Tab (sessionStorage) | später im Studiokonto |
| `app/js/identity.js` | anonyme Gast-ID pro Tab (sessionStorage) | ID vom Server oder Studiokonto |
| `app/js/queue-logic.js` | Regeln als reine Funktionen: eine Warteschlange je Gerätetyp, Sätze und Zeitmodell, Wartezeit-Schätzung, Reservierung (1 bzw. 2 Min.), Anwesenheit, 50-%-Regel, Bots | läuft unverändert auf dem Server und prüft dort jede Aktion |
| `app/js/store-local.js` | Warteschlange im Browser, Abgleich zwischen Tabs (BroadcastChannel) | ersetzt durch `store-server.js` (WebSocket/HTTP), gleiche Schnittstelle |
| `data/devices.json` | Geräte, Gerätetypen, Grundriss-Koordinaten, Regeln, Start-Warteschlangen (per `fetch`) | kommt vom Server, gleiche Struktur |

Regeln und Speicher sind gegenüber v0.12.0 unverändert; v2.0 betrifft Oberfläche, Struktur des Oberflächen-Codes und Barrierefreiheit.
Simulation: Verschiedene Geräte (Handys) sehen sich im Prototyp nicht. Das ist bewusst so und in der Oberfläche gekennzeichnet.
