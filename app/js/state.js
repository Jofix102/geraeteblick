// Gemeinsamer Zustand der Oberfläche (v2.1: aus app.js gelöst, damit die Ansichten in eigenen Dateien liegen).
// data = devices.json, store = Warteschlangen-Speicher, me = dieser Gast (Tab), flash = Rückmeldung zur letzten Aktion.
import { planState } from "./plan.js?v=2.1.0";

export const S = {
  data: null, store: null, me: null, flash: null, chosenSets: null,
  navigate: () => {} // wird von app.js gesetzt
};
export const $ = (s) => document.querySelector(s);
export const plan = () => planState.items;
export const plans = () => S.data.plans || [];
export const planName = () => plans().find((x) => x.id === planState.id)?.name || "";
