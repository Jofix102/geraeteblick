// Grundriss als SVG aus den Koordinaten in devices.json (v2.0: beschriftete Zonen, Gerätemarken mit Form + Farbe,
// Laufweg vom Eingang zum markierten Gerät). Der Grundriss ist fiktiv; der Laufweg folgt drei Gängen und ist eine Vereinfachung.
import { esc } from "./format.js";

const STATUS_TEXT = { free: "frei", occupied: "belegt", reserved: "reserviert" };
export const statusText = (s) => STATUS_TEXT[s.status] || s.status;

/** Laufweg als Punktliste: unterer Gang (y 68), mittlerer Gang (x 62), oberer Gang (y 19), Seitengang rechts (x 81). */
export function routePoints(map, d) {
  const e = map.entrance, { x, y } = d.map;
  const start = [[e.x, e.y - 1]];
  if (y >= 50 && x < 62) return start.concat([[e.x, 68], [x, 68], [x, y]]);
  if (x >= 81) return start.concat([[81, e.y - 1], [81, y], [x, y]]);
  const mid = start.concat([[62, e.y - 1], [62, 19]]);
  if (x < 33 && y > 20) return mid.concat([[33, 19], [33, y], [x, y]]);
  return mid.concat([[x, 19], [x, y]]);
}

const label = (d) => d.position ? `${d.name} ${d.position}` : d.name;

function marker(d, s, hi) {
  const { x, y } = d.map, k = s.status;
  // Form zusätzlich zur Farbe (nie nur Farbe): frei = Quadrat, belegt = Quadrat mit Kreuz, reserviert = Raute.
  const shape = k === "reserved"
    ? `<path d="M${x} ${y - 2.4}l2.4 2.4-2.4 2.4-2.4-2.4z" class="mk"/>`
    : `<rect x="${x - 1.9}" y="${y - 1.9}" width="3.8" height="3.8" class="mk"/>${k === "occupied" ? `<path d="M${x - 1.1} ${y - 1.1}l2.2 2.2M${x + 1.1} ${y - 1.1}l-2.2 2.2" class="mkx"/>` : ""}`;
  const ring = hi ? `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" class="hi-ring"/>` : "";
  return `<g class="spot ${k}${hi ? " hi" : ""}"><title>${esc(label(d))}: ${statusText(s)}</title>${ring}${shape}</g>`;
}

/**
 * @param {object} o data, state, highlightId (optional), clickable (Marken als Links), route (Laufweg zeigen)
 */
export function mapSvg({ data, state, highlightId = null, clickable = false, route = !!highlightId }) {
  const m = data.map, hiDev = data.devices.find((d) => d.id === highlightId);
  const zones = m.zones.map((z) => `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" class="zone"/>
    <text x="${z.x + 1.4}" y="${z.y + 3.4}" class="zone-label">${esc(z.label.toUpperCase())}</text>`).join("");
  const spots = data.devices.map((d) => {
    const g = marker(d, state.devices[d.id], d.id === highlightId);
    return clickable ? `<a href="?geraet=${encodeURIComponent(d.id)}" data-nav aria-label="${esc(label(d))}, ${statusText(state.devices[d.id])}">${g}</a>` : g;
  }).join("");
  const path = route && hiDev ? `<polyline class="route" points="${routePoints(m, hiDev).map((p) => p.join(",")).join(" ")}"/>` : "";
  const tag = hiDev ? (() => {
    const { x, y } = hiDev.map, w = label(hiDev).length * 1.55 + 3, left = x + w + 6 > m.width;
    const tx = left ? x - 5 - w : x + 5;
    return `<g class="tag"><rect x="${tx}" y="${y - 2.6}" width="${w}" height="5.2"/><text x="${tx + 1.5}" y="${y + 1.2}">${esc(label(hiDev))}</text></g>`;
  })() : "";
  const e = m.entrance;
  return `<svg class="map" viewBox="0 0 ${m.width} ${m.height + 5}" role="img" aria-label="${hiDev ? `Grundriss mit Weg vom Eingang zu ${esc(label(hiDev))}` : "Grundriss des Studios mit allen Geräten"}">
    <rect x="0.5" y="0.5" width="${m.width - 1}" height="${m.height - 1}" class="floor"/>${zones}${path}${spots}${tag}
    <g class="entrance"><path d="M${e.x - 4} ${e.y - .5}h8"/><text x="${e.x}" y="${e.y + 4}" text-anchor="middle">${esc(e.label.toUpperCase())}</text></g></svg>`;
}
