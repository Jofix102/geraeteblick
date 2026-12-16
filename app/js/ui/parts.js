// Bausteine, die mehrere Ansichten nutzen: Texte, Knöpfe, Status-Marken, Listenzeilen (v2.1 aus app.js ausgelagert).
import { S, plan, plans, planName } from "../state.js?v=2.1.0";
import { planState } from "../plan.js?v=2.1.0";
import { pikto, hasPikto } from "../pikto.js?v=2.1.0";
import { esc } from "./format.js?v=2.1.0";
import { icon } from "./icons.js?v=2.1.0";
import { mapSvg } from "./map.js?v=2.1.0";
import { freeDeviceOfType, trainingFarEnough } from "../queue-logic.js?v=2.1.0";

// ---------- Daten-Hilfen ----------
export const label = (d) => d.position ? `${d.name} ${d.position}` : d.name;
export const devById = (id) => S.data.devices.find((x) => x.id === id);
export const typeName = (type) => S.data.devices.find((x) => x.type === type).name;
const typeIcon = (type) => S.data.devices.find((x) => x.type === type).icon;
export const devicesOf = (type) => S.data.devices.filter((x) => x.type === type);
export const types = () => [...new Set(S.data.devices.map((d) => d.type))];
export const groupsList = () => [...new Set(S.data.devices.map((d) => d.muscleGroup))];
export const typesOfGroup = (g) => types().filter((t) => devicesOf(t)[0].muscleGroup === g);
export const queueCount = (st, type) => (st.queues[type] || []).length;

// ---------- Sprache (der/die) ----------
const feminine = (name) => /(presse|maschine|extension)$/i.test(name);
export const an = (id) => feminine(devById(id).name) ? "an der" : "am";
export const anType = (type) => feminine(typeName(type)) ? "an der" : "am";
export const zum = (name) => feminine(name) ? "zur" : "zum";

// Platzhalter für Zeiten, die jede Sekunde aktualisiert werden (siehe updateClocksOnly in app.js).
export const clock = (kind, ref, extra = "") => `<span data-clock="${kind}" data-ref="${esc(ref)}"${extra}></span>`;
export const link = (id) => `<a data-nav href="?geraet=${encodeURIComponent(id)}">${esc(label(devById(id)))}</a>`;

// ---------- Knöpfe ----------
// Aktionen, vor denen gefragt wird, wie viele Sätze man macht.
const NEEDS_SETS = new Set(["join", "join-switch", "start", "start-keep", "reserve", "reserve-keep"]);
export const btn = (action, ref, text, primary = false, go = "", needSets = NEEDS_SETS.has(action)) =>
  `<button type="button" class="${primary ? "button primary" : "button"}" data-action="${action}" data-ref="${esc(ref)}"${go ? ` data-go="${esc(go)}"` : ""}${needSets ? " data-needsets" : ""}>${text}</button>`;
export const toPrimary = (html) => html.replace('class="button"', 'class="button primary"');
export const toSmall = (html) => html.replace(/class="button[^"]*"/, 'class="button small"');

/** Status als Wort mit Marke (Form + Farbe + Text, nie nur Farbe). */
export const STATUS = { free: ["free", "Frei"], reserved: ["res", "Reserviert"], occupied: ["busy", "Belegt"] };
export const badge = (status, text = STATUS[status][1]) => `<span class="badge ${STATUS[status][0]}"><i class="mk" aria-hidden="true"></i>${text}</span>`;

// ---------- Seitenbausteine ----------
// Piktogramme als Inline-SVG (Farben aus dem Stylesheet); Datei aus devices.json nur als Rückfall.
export const media = (type, cls = "") => hasPikto(type) ? `<span class="media pikto ${cls}">${pikto(type)}</span>`
  : `<img class="media pikto ${cls}" src="${esc(typeIcon(type))}" alt="" loading="lazy">`;
export const titleBar = (title, sub = "") => `<header class="pagehead"><div class="ph-row"><h1>${title}</h1><button type="button" class="simchip" data-intro aria-haspopup="dialog">${icon("info")}Simulation</button></div>${sub ? `<p class="lead">${sub}</p>` : ""}</header>`;
export const section = (title, body, right = "") => `<section class="grp"><div class="grp-head"><h2>${title}</h2>${right}</div>${body}</section>`;

export function flashHtml() {
  if (!S.flash) return "";
  const f = S.flash; S.flash = null;
  return `<p class="flash ${f.ok ? "ok" : "bad"}" role="status">${f.ok ? icon("check") : icon("info")}<span>${esc(f.text)}</span></p>`;
}

// ---------- Status je Gerätetyp ----------
// Wartezeit als Marke: „gleich frei“ unter einer Minute, sonst „~9 Min.“ (Zeit wird jede Sekunde nachgeführt).
export function typeStatus(st, type) {
  const devs = devicesOf(type), free = devs.filter((d) => st.devices[d.id].status === "free").length;
  if (freeDeviceOfType(st, type)) return badge("free", devs.length > 1 ? `${free} frei` : "frei");
  return `<span class="badge wait"><i class="mk" aria-hidden="true"></i><span class="num">${clock("joinbadge", type)}</span></span>`;
}
export function typeSub(st, type) {
  const n = devicesOf(type).length, q = queueCount(st, type);
  return `${n} ${n === 1 ? "Gerät" : "Geräte"}${q ? ` · ${q} ${q === 1 ? "wartet" : "warten"}` : ""}`;
}
export const freeCount = (st, type) => { const devs = devicesOf(type), n = devs.filter((d) => st.devices[d.id].status === "free").length; return devs.length > 1 ? `${n} von ${devs.length} frei` : "frei"; };
// Ziel beim Antippen eines Typs: ein freies Gerät, sonst das erste.
export const typeTarget = (st, type) => (devicesOf(type).find((d) => st.devices[d.id].status === "free") || devicesOf(type)[0]).id;

/** Was darf ich für diesen Gerätetyp tun? Liefert einen Knopf, einen Hinweis (<b>) oder nichts. */
export function typeAction(st, w, type) {
  const r = S.data.rules;
  if (w.queued?.type === type) return `<b>du: Nr. ${w.queued.position}</b>`;
  if (w.training && st.devices[w.training].type === type) return "<b>du trainierst hier</b>";
  if (w.reserved && st.devices[w.reserved].type === type) return "<b>du bist dran</b>";
  const free = freeDeviceOfType(st, type);
  if (free) {
    if (w.training) return "";
    if (w.queued) return btn("reserve-keep", type, "Überbrücken");
    return btn("reserve", type, "Nehmen");
  }
  if (w.training && !trainingFarEnough(st.devices[w.training], r)) return "";
  return btn(w.queued ? "join-switch" : "join", type, w.queued ? "Hierhin wechseln" : "Anstellen");
}

// Fortschritt am Gerät: Segmente je Satz.
export function setSegments(done, total, cls = "") {
  return `<span class="segs ${cls}" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? "on" : ""}"></i>`).join("")}</span>`;
}

// ---------- Grundriss-Karte ----------
export function mapCard(st, mine, withTitle = true) {
  const body = `<div class="mapbox">${mapSvg({ data: S.data, state: st, highlightId: mine, clickable: true })}
    <p class="legend"><span class="badge free"><i class="mk"></i>frei</span><span class="badge busy"><i class="mk"></i>belegt</span><span class="badge res"><i class="mk"></i>reserviert</span>${mine ? `<span class="badge mine"><i class="mk"></i>dein Gerät</span>` : ""}</p></div>`;
  return withTitle ? section("Grundriss", body, `<a class="textbtn" data-nav href="?ansicht=karte">Karte öffnen</a>`) : body;
}

// ---------- Trainingsplan ----------
// Aktion zur nächsten Planübung (Sätze kommen aus dem Plan).
export function planAction(st, w, item) {
  const a = typeAction(st, w, item.type);
  const b = a.includes("data-needsets") ? a.replace(" data-needsets", ` data-sets="${item.sets}"`) : a;
  return toPrimary(b);
}

export function planCards() {
  return plans().map((p) => `<button type="button" class="plan-card${p.id === planState.id ? " current" : ""}" data-plan="choose:${p.id}">
    <span class="pc-tx"><b>${esc(p.name)}</b><span>${p.items.length} Übungen · ${p.items.reduce((a, i) => a + i.sets, 0)} Sätze</span></span>
    <span class="plan-pics">${p.items.map((i) => media(i.type, "mini-pic")).join("")}</span></button>`).join("");
}

export function planRows(st, w) {
  const r = S.data.rules, train = w.training ? st.devices[w.training] : null, items = plan();
  const blocked = train && !trainingFarEnough(train, r);
  const nextIdx = items.findIndex((p) => !p.done && p.type !== train?.type && p.type !== (w.reserved && st.devices[w.reserved].type));
  const curIdx = items.findIndex((p) => !p.done);
  return `<ol class="rows timeline">${items.map((p, i) => {
    const isCur = train?.type === p.type && !p.done && i === items.findIndex((x) => !x.done && x.type === p.type);
    const queuedHere = w.queued?.type === p.type;
    let status;
    if (p.done) status = `<span class="badge done">${icon("check")}erledigt</span>`;
    else if (isCur) status = `<span class="badge free"><i class="mk" aria-hidden="true"></i>läuft</span>`;
    else if (queuedHere) status = `<span class="badge wait"><i class="mk" aria-hidden="true"></i>Nr. ${w.queued.position} · <span class="num">${clock("eta", p.type, ` data-pos="${w.queued.position}"`)}</span></span>`;
    else status = typeStatus(st, p.type);
    const sub = i === nextIdx && blocked && !queuedHere ? `anstellen ab Satz ${Math.floor(train.plannedSets * r.nextQueueAfterPercentSets / 100) + 1}` : `${p.sets} Sätze`;
    const act = i === nextIdx && !queuedHere && !blocked && (w.training || w.queued || w.reserved) ? `<span class="row-act">${toSmall(planAction(st, w, p))}</span>` : "";
    const node = p.done ? "done" : i === curIdx ? "now" : "todo";
    return `<li class="row ${node}"><span class="node num" aria-hidden="true">${p.done ? icon("check") : i + 1}</span><a class="row-main" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, p.type))}">
      <span class="row-tx"><b>${esc(typeName(p.type))}</b><span>${sub}</span></span>${status}</a>${act}</li>`;
  }).join("")}</ol>`;
}
export const planSection = (st, w) => section(esc(planName() || "Dein Plan"), planRows(st, w), `<button type="button" class="textbtn" data-plan="open">Plan wechseln</button>`);
