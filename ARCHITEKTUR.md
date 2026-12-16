# Architektur (v2.1)

| Datei | Aufgabe | Ausbau zur echten App |
|---|---|---|
| `index.html` | Weiterleitung zur App (Produktseite entfiel in v2.0) | bleibt |
| `app/index.html`, `app/styles.css` | Gerüst und Designsystem „Leitstand“ (Tokens, Komponenten, Handy/Tablet/Rechner) | bleibt |
| `app/js/app.js` | Steuerung: Laden per fetch, Adresse → Ansicht, Knöpfe → Aktionen, Uhr, Leiste „Dein Stand“ | bleibt; spricht nur mit der Store-Schnittstelle |
| `app/js/views/*.js` | je Ansicht eine Datei: jetzt, geraete, geraet, training, karte, qr (ab v2.1) | bleibt |
| `app/js/ui/parts.js`, `app/js/state.js` | gemeinsame Bausteine (Knöpfe, Status-Marken, Plan) und gemeinsamer Zustand (ab v2.1) | bleibt |
| `app/js/ui/map.js` | Grundriss als SVG, Gerätemarken (Form + Farbe), Laufweg vom Eingang | bleibt |
| `app/js/ui/format.js`, `app/js/ui/icons.js` | Escaping, Zeitformate, Linien-Symbole | bleibt |
| `app/js/plan.js` | gewählter Trainingsplan pro Tab (sessionStorage) | später im Studiokonto |
| `app/js/identity.js` | anonyme Gast-ID pro Tab (sessionStorage) | ID vom Server oder Studiokonto |
| `app/js/queue-logic.js` | Regeln als reine Funktionen: eine Warteschlange je Gerätetyp, Sätze und Zeitmodell, Wartezeit-Schätzung, Reservierung (1 bzw. 2 Min.), Anwesenheit, 50-%-Regel, Bots | läuft unverändert auf dem Server und prüft dort jede Aktion |
| `app/js/store-local.js` | Warteschlange im Browser, Abgleich zwischen Tabs (BroadcastChannel) | ersetzt durch `store-server.js` (WebSocket/HTTP), gleiche Schnittstelle |
| `data/devices.json` | Geräte, Gerätetypen, Grundriss-Koordinaten, Regeln, Start-Warteschlangen (per `fetch`) | kommt vom Server, gleiche Struktur |

Regeln und Speicher sind gegenüber v0.12.0 unverändert; v2.0 betrifft Oberfläche, Struktur des Oberflächen-Codes und Barrierefreiheit. v2.1 trennt die Ansichten in eigene Dateien und gibt dem Rechner ein eigenes Layout (Gerätetabelle, Stand in der Seitenleiste, Training zweispaltig); das Handy-Layout bleibt auf die Bedienung im Studio ausgerichtet.
Simulation: Verschiedene Geräte (Handys) sehen sich im Prototyp nicht. Das ist bewusst so und in der Oberfläche gekennzeichnet.
