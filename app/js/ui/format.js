// Textbausteine ohne Zustand: Escaping und Zeitformate (v2.0, aus app.js ausgelagert).
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Countdown m:ss, z. B. 2:05 */
export const mmss = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
/** Grobe Wartezeit in Minuten (Schätzung, daher „ca.“) */
export const approx = (ms) => ms < 60_000 ? "unter 1 Min." : `ca. ${Math.ceil(ms / 60_000)} Min.`;
