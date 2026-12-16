// Ansicht „Datenherkunft“ (v2.1): zeigt in der App selbst, woher die Daten kommen.
// Die Texte stammen aus devices.json (meta), die Zahlen werden aus den geladenen Daten gezählt.
import { S, $ } from "../state.js?v=2.1.0";
import { esc } from "../ui/format.js?v=2.1.0";
import { titleBar, section, types } from "../ui/parts.js?v=2.1.0";

const REPO = "https://github.com/jofix102/geraeteblick/blob/main/SOURCES.md";

export function renderData() {
  const m = S.data.meta, r = S.data.rules;
  const facts = [
    ["Datei", `<a href="../data/devices.json">data/devices.json</a>, geladen per <code>fetch</code>`],
    ["Geräte", `${S.data.devices.length} Geräte in ${types().length} Gerätetypen, fiktiver Grundriss mit Koordinaten`],
    ["Pläne", `${(S.data.plans || []).length} feste Beispielpläne`],
    ["Regeln", `1 Satz = ${r.setMinutes} Min. + ${r.restMinutes} Min. Pause, Reservierung ${r.directReservationMinutes} bzw. ${r.reservationMinutes} Min., ${r.botsMin}–${r.botsMax} simulierte Gäste`],
    ["Stand", `Datensatz ${esc(m.version)}`]
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  const media = [
    ["Text", "alle Inhalte und Statusangaben (nie nur Farbe)"],
    ["Grafik (SVG)", "Grundriss, Piktogramme der Übungen, Symbole"],
    ["Ton (WAV)", "Signal „Du bist dran“, selbst erzeugt"],
    ["Bild (PNG)", "QR-Codes je Gerät, im Browser erzeugt"]
  ].map(([k, v]) => `<li class="row"><span class="row-tx"><b>${k}</b><span>${v}</span></span></li>`).join("");
  $("#view").innerHTML = titleBar("Datenherkunft", esc(m.fictionNote || ""))
    + section("Woher die Daten kommen", `<p class="lede">${esc(m.sourceNote || "")}</p><p class="meta">${esc(m.plansNote || "")}</p><dl class="facts wide">${facts}</dl>`)
    + section("Medien in der App", `<ul class="rows">${media}</ul>`)
    + section("Fremdcode, Schriften, Leitlinien", `<p class="meta">QR-Generator (MIT-Lizenz), Schriften Inter, Space Grotesk und JetBrains Mono (SIL OFL 1.1) und alle Gestaltungsquellen stehen mit Lizenz und Abrufdatum in <a href="${REPO}">SOURCES.md</a>.</p>`);
  document.title = "Datenherkunft · Geräteblick";
}
