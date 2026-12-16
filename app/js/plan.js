// Trainingsplan pro Tab (= Gast) im sessionStorage. Nur feste Pläne aus devices.json („plans“);
// gespeichert wird nur, welcher Plan gewählt ist und welche Übungen erledigt sind (aus app.js ausgelagert, v2.0).
const KEY = "geraeteblick.plan.v2";
export const planState = { id: "", items: [] };
try { const p = JSON.parse(sessionStorage.getItem(KEY)); if (p) { planState.id = p.id; planState.items = p.items; } } catch { /* leer */ }

export function savePlan() {
  try { sessionStorage.setItem(KEY, JSON.stringify({ id: planState.id, items: planState.items })); } catch { /* privater Modus */ }
}
export function choosePlan(plans, id) {
  const p = plans.find((x) => x.id === id); if (!p) return;
  planState.id = id; planState.items = p.items.map((i) => ({ type: i.type, sets: i.sets, done: false })); savePlan();
}
export function markPlanDone(type) {
  const i = planState.items.findIndex((p) => !p.done && p.type === type);
  if (i >= 0) { planState.items[i].done = true; savePlan(); }
}
export function resetPlan() { planState.items.forEach((p) => { p.done = false; }); savePlan(); }
export function clearPlan() { planState.id = ""; planState.items = []; savePlan(); }
