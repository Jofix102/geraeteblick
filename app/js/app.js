// Geräteblick 2.0 – Oberfläche. Regeln: queue-logic.js, Speicher: store-local.js, Grundriss: ui/map.js.
// Ansichten werden als HTML-Text erzeugt und in <main id="view"> gesetzt; die Adresse bestimmt die Ansicht (QR-Links).
import { getIdentity, touch, isIdle, renewIdentity } from "./identity.js?v=2.0.0";
import { createLocalStore } from "./store-local.js?v=2.0.0";
import { pikto, hasPikto } from "./pikto.js?v=2.0.0";
import { esc, mmss, approx } from "./ui/format.js?v=2.0.0";
import { icon } from "./ui/icons.js?v=2.0.0";
import { mapSvg, statusText } from "./ui/map.js?v=2.0.0";
import { planState, savePlan, choosePlan, markPlanDone, resetPlan, clearPlan } from "./plan.js?v=2.0.0";
import {
  whereIs, isCompletelyFree, freeDeviceOfType, trainingFarEnough, isSim, etaMs, msUntilFree,
  reservationMsLeft, joinWaitMs, presence, lastSetBefore
} from "./queue-logic.js?v=2.0.0";

const params = new URLSearchParams(location.search);
const DATA_URL = params.has("fehler") ? "../data/nicht-vorhanden.json" : "../data/devices.json";
const $ = (s) => document.querySelector(s);

let data = null, store = null, flash = null, chosenSets = null, alertText = "", ownAction = false;
let lastReserved = null, lastTraining = null, turnShownFor = null, soonShownFor = null;
let me = getIdentity();
let idleMs = 20 * 60_000; // wird nach dem Laden aus rules.idleMinutes übernommen
const plan = () => planState.items;
const plans = () => data.plans || [];
const planName = () => plans().find((x) => x.id === planState.id)?.name || "";

// Aktivität = echte Bedienung (nicht das bloße Neuzeichnen durch andere Tabs).
let lastTouch = 0;
["click", "keydown", "change", "touchstart"].forEach((t) => document.addEventListener(t, () => {
  if (Date.now() - lastTouch > 5000) { lastTouch = Date.now(); touch(me); }
}, { passive: true }));

// ---------- Hilfen ----------
const label = (d) => d.position ? `${d.name} ${d.position}` : d.name;
const devById = (id) => data.devices.find((x) => x.id === id);
const typeName = (type) => data.devices.find((x) => x.type === type).name;
const typeIcon = (type) => data.devices.find((x) => x.type === type).icon;
const devicesOf = (type) => data.devices.filter((x) => x.type === type);
const types = () => [...new Set(data.devices.map((d) => d.type))];
const feminine = (name) => /(presse|maschine|extension)$/i.test(name);
const an = (id) => feminine(devById(id).name) ? "an der" : "am";
const anType = (type) => feminine(typeName(type)) ? "an der" : "am";
const zum = (name) => feminine(name) ? "zur" : "zum";
const who = (p) => p.id === me.id ? "Du" : esc(p.name);
// Platzhalter für Zeiten, die jede Sekunde aktualisiert werden (siehe updateClocksOnly).
const clock = (kind, ref, extra = "") => `<span data-clock="${kind}" data-ref="${esc(ref)}"${extra}></span>`;
const link = (id) => `<a data-nav href="?geraet=${encodeURIComponent(id)}">${esc(label(devById(id)))}</a>`;
// Aktionen, vor denen gefragt wird, wie viele Sätze man macht.
const NEEDS_SETS = new Set(["join", "join-switch", "start", "start-keep", "reserve", "reserve-keep"]);
const btn = (action, ref, text, primary = false, go = "", needSets = NEEDS_SETS.has(action)) =>
  `<button type="button" class="${primary ? "button primary" : "button"}" data-action="${action}" data-ref="${esc(ref)}"${go ? ` data-go="${esc(go)}"` : ""}${needSets ? " data-needsets" : ""}>${text}</button>`;
const toPrimary = (html) => html.replace('class="button"', 'class="button primary"');
const toSmall = (html) => html.replace(/class="button[^"]*"/, 'class="button small"');

/** Status als Wort mit Marke (Form + Farbe + Text, nie nur Farbe). */
const STATUS = { free: ["free", "Frei"], reserved: ["res", "Reserviert"], occupied: ["busy", "Belegt"] };
const badge = (status, text = STATUS[status][1]) => `<span class="badge ${STATUS[status][0]}"><i class="mk" aria-hidden="true"></i>${text}</span>`;

const queueCount = (st, type) => (st.queues[type] || []).length;

// ---------- Leiste „Dein Stand“ (immer sichtbar, wenn du irgendwo dran bist) ----------
function renderBar() {
  const bar = $("#mybar");
  if (!store) { bar.hidden = true; return; }
  const st = store.getState(), w = whereIs(st, me.id);
  if (lastReserved && !w.reserved && w.training !== lastReserved && !ownAction)
    alertText = `Deine Reservierung ${an(lastReserved)} ${label(devById(lastReserved))} ist abgelaufen, weil du die Ankunft nicht bestätigt hast.`;
  if (lastTraining && !w.training && !ownAction)
    alertText = `Du wurdest ${an(lastTraining)} ${label(devById(lastTraining))} abgemeldet, weil ${data.rules.removeWithoutAnswerMinute} Minuten keine Rückmeldung kam.`;
  lastReserved = w.reserved; lastTraining = w.training; ownAction = false;

  const parts = [];
  if (alertText) parts.push(`<p class="bar-line alert">${esc(alertText)} <button type="button" class="linklike" data-dismiss>OK</button></p>`);
  if (w.reserved) parts.push(`<p class="bar-line turn"><b>${st.devices[w.reserved].reservedFor.direct ? "Für dich reserviert:" : `Du bist dran ${an(w.reserved)}`} ${esc(label(devById(w.reserved)))}</b> <span class="num">${clock("res", w.reserved)}</span> <button type="button" class="button small primary" data-showturn>Weg zeigen</button></p>`);
  if (w.training && presence(st.devices[w.training], data.rules, Date.now())?.state === "ask")
    parts.push(`<p class="bar-line turn"><b>Bist du noch da?</b> Sonst wirst du in <span class="num">${clock("pres", w.training)}</span> abgemeldet. ${toSmall(btn("here", w.training, "Ja, bin da", true)).replace('class="button small"', 'class="button small primary"')}</p>`);
  // Platz 1 und am Gerät läuft der letzte Satz → vorwarnen (einmal kurz vibrieren).
  const soon = w.queued && lastSetBefore(st, w.queued.type, me.id);
  if (soon) {
    parts.push(`<p class="bar-line turn"><b>Gleich bist du dran:</b> ${an(soon)} ${esc(label(devById(soon)))} läuft der letzte Satz.</p>`);
    if (soonShownFor !== soon && navigator.vibrate) navigator.vibrate(150);
  }
  soonShownFor = soon || null;
  // Auf „Jetzt“, im Training und auf der eigenen Geräteseite steht das schon groß da: Leiste dort knapp halten.
  const q = new URLSearchParams(location.search);
  const onNow = [null, "training"].includes(q.get("ansicht")) && !q.has("geraet") && !q.has("gruppe"), onDev = q.get("geraet");
  if (w.training && !onNow && onDev !== w.training) parts.push(`<p class="bar-line">Du trainierst ${an(w.training)} <b>${esc(label(devById(w.training)))}</b>: ${clock("phase", w.training)} <a data-nav href="?ansicht=training">Öffnen</a></p>`);
  const onQueuedType = onDev && devById(onDev)?.type === w.queued?.type;
  if (w.queued && !onNow && !onQueuedType) parts.push(`<p class="bar-line">Du bist <b>Nr. ${w.queued.position}</b> ${anType(w.queued.type)} <b>${esc(typeName(w.queued.type))}</b>, dran in <span class="num">${clock("eta", w.queued.type, ` data-pos="${w.queued.position}"`)}</span> <a data-nav href="?">Ansehen</a></p>`);
  bar.innerHTML = parts.join("");
  bar.hidden = parts.length === 0;
  document.body.classList.toggle("has-bar", !bar.hidden);
  renderTurn(st, w);
}

// ---------- Du bist dran: Fenster mit Weg, bis du annimmst oder freigibst ----------
function renderTurn(st, w) {
  const dlg = $("#turn");
  if (!w.reserved) {
    if (dlg.open) dlg.close();
    turnShownFor = null;
    return;
  }
  const d = devById(w.reserved), s = st.devices[w.reserved], direct = !!s.reservedFor.direct;
  const n = s.reservedFor.sets;
  const arrive = w.training ? `${an(w.training) === "am" ? "Am" : "An der"} ${esc(label(devById(w.training)))} beenden, ich bin da` : "Ich bin da, Training starten";
  dlg.innerHTML = `
    <p class="eyebrow">${direct ? "Für dich reserviert" : "Du bist dran"}</p>
    <h2>${direct ? `Geh ${zum(d.name)} ` : ""}${esc(label(d))}</h2>
    <p class="countdown"><span class="num big">${clock("res", d.id)}</span><span>zum Bestätigen · ${n} ${n === 1 ? "Satz" : "Sätze"}</span></p>
    <div class="mapbox">${mapSvg({ data, state: st, highlightId: d.id })}</div>
    <p class="where">${icon("pin")} <span>${esc(d.location)}</span></p>
    <div class="actions">${btn("start", d.id, arrive, true, "?ansicht=training", false)}
    ${btn("finish", d.id, direct ? "Abbrechen" : "Platz freigeben")}</div>`;
  if (turnShownFor !== w.reserved) {
    turnShownFor = w.reserved;
    if (!dlg.open && typeof dlg.showModal === "function") dlg.showModal();
    if (!direct) signal(); // Ton nur, wenn man aus der Warteschlange drankommt
  }
}

// Ton und Vibration (Vibration nur auf Geräten, die sie unterstützen, z. B. Android).
function signal() {
  try { const a = new Audio("assets/dran.wav"); a.play().catch(() => {}); } catch { /* kein Ton möglich */ }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

// ---------- Aktionen (Knöpfe mit data-action) ----------
const sets = () => chosenSets || data.rules.defaultSets;
const ACTIONS = {
  join: (type) => store.join(type, me, { sets: sets() }),
  "join-switch": (type) => store.join(type, me, { switchQueue: true, sets: sets() }),
  leave: (type) => store.leave(type, me.id),
  // Reserviert: die Sätze von der Anmeldung zur Warteschlange gelten weiter.
  start: (id) => store.start(id, me, store.getState().devices[id].reservedFor?.id === me.id ? {} : { sets: sets() }),
  "start-keep": (id) => store.start(id, me, { keepQueue: true, sets: sets() }),
  reserve: (type) => store.reserve(type, me, { sets: sets() }),
  "reserve-keep": (type) => store.reserve(type, me, { keepQueue: true, sets: sets() }),
  set: (id) => store.completeSet(id, me.id),
  here: (id) => store.confirmPresence(id, me.id),
  finish: (id) => store.finish(id, me.id),
  sim: (id) => store.simulateStep(id)
};
const DONE = {
  join: "Du stehst jetzt in der Warteschlange.", "join-switch": "Gewechselt: Du stehst jetzt hier an.",
  leave: "Du hast die Warteschlange verlassen.", start: "Training gestartet.",
  reserve: "Gerät reserviert. Geh hin und bestätige deine Ankunft.", "reserve-keep": "Gerät reserviert, dein Platz in der Warteschlange bleibt.",
  "start-keep": "Training gestartet. Dein Platz in der Warteschlange bleibt.", finish: "Gerät freigegeben.",
  sim: "Simulation: Sim-Gast ist weiter.", set: "Satz abgehakt. Jetzt Pause.", here: "Danke, du bleibst angemeldet."
};
function setText(id) {
  const d = store.getState().devices[id], left = d.plannedSets - d.completedSets;
  return `Satz ${d.completedSets} abgehakt. Noch ${left === 1 ? "ein Satz" : `${left} Sätze`}, jetzt Pause.`;
}
function doneText(type) {
  const next = plan().find((p) => !p.done);
  if (plan().length && !next) return "Plan geschafft. Alle Übungen sind erledigt.";
  return next ? `Übung erledigt. Als Nächstes: ${typeName(next.type)}.` : "Übung erledigt. Das Gerät ist frei für die nächste Person.";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b || !store) return;
  if (b.hasAttribute("data-needsets")) return askSets(b);
  if (b.dataset.sets) { chosenSets = Number(b.dataset.sets); if ($("#sets").open) $("#sets").close(); }
  ownAction = true;
  const before = whereIs(store.getState(), me.id);
  const trainingType = before.training ? store.getState().devices[before.training].type : null;
  const result = ACTIONS[b.dataset.action](b.dataset.ref);
  if (result.ok && result.code === "done" && trainingType) markPlanDone(trainingType);
  flash = { ok: result.ok, text: !result.ok ? result.text : result.code === "done" ? doneText(trainingType) : b.dataset.action === "set" ? setText(b.dataset.ref) : DONE[b.dataset.action] };
  if (result.ok && b.dataset.go) return navigate(b.dataset.go);
  render();
});
document.addEventListener("click", (e) => {
  if (e.target.matches("[data-dismiss]")) { alertText = ""; render(); }
  if (e.target.closest("[data-showturn]")) { turnShownFor = null; render(); }
  if (e.target.matches("[data-closesets]")) $("#sets").close();
  const pb = e.target.closest("[data-plan]");
  if (pb) {
    const [op, arg] = pb.dataset.plan.split(":");
    if (op === "open") { renderPlanEditor(); $("#plan").showModal(); return; }
    if (op === "close") { $("#plan").close(); render(); return; }
    if (op === "choose") { choosePlan(plans(), arg); if ($("#plan").open) $("#plan").close(); render(); return; }
    if (op === "redo") resetPlan();
    if (op === "clear") clearPlan();
    savePlan(); render();
  }
});
// "Du bist dran" lässt sich nicht mit Esc wegklicken: annehmen oder freigeben.
document.addEventListener("cancel", (e) => { if (e.target.id === "turn") e.preventDefault(); }, true);

// ---------- Routing (Ansicht steckt in der Adresse, damit QR-Links funktionieren) ----------
function navigate(search) {
  history.pushState(null, "", search || location.pathname);
  render();
  window.scrollTo(0, 0);
  $("#view").focus({ preventScroll: true });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-nav]");
  if (!a || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  if ($("#intro").open) $("#intro").close();
  navigate(a.getAttribute("href"));
});
window.addEventListener("popstate", () => render());

function render() {
  renderBar();
  const q = new URLSearchParams(location.search);
  const v = q.get("ansicht");
  const live = v === "training";
  const tab = live ? "" : q.has("geraet") || q.has("gruppe") || v === "geraete" ? "geraete" : v === "qr" ? "qr" : v === "karte" ? "karte" : "jetzt";
  document.body.classList.toggle("live", live);
  document.querySelectorAll("[data-tab]").forEach((t) => {
    if (t.dataset.tab === tab) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current");
  });
  if (!data) return;
  if (live) renderTraining();
  else if (q.has("geraet")) renderDevice(q.get("geraet"));
  else if (q.has("gruppe")) renderDevices(q.get("gruppe"));
  else if (v === "geraete") renderDevices("");
  else if (tab === "qr") renderQr();
  else if (tab === "karte") renderMap();
  else renderNow();
  fillClocksSoon();
}

// ---------- Bausteine ----------
function flashHtml() {
  if (!flash) return "";
  const f = flash; flash = null;
  return `<p class="flash ${f.ok ? "ok" : "bad"}" role="status">${f.ok ? icon("check") : icon("info")}<span>${esc(f.text)}</span></p>`;
}

// Satzauswahl: erscheint erst beim Anstellen oder Starten. Ein Tipp auf die Zahl führt die Aktion aus.
function askSets(b) {
  const dlg = $("#sets"), r = data.rules, ref = b.dataset.ref;
  const type = data.devices.some((d) => d.type === ref) ? ref : devById(ref).type;
  const verb = b.dataset.action.startsWith("join") ? "Anstellen" : b.dataset.action.startsWith("reserve") ? "Reservieren" : "Starten";
  const nums = Array.from({ length: r.maxSets }, (_, i) => i + 1).map((n) =>
    `<button type="button" class="setbtn${n === sets() ? " suggested" : ""}" data-action="${b.dataset.action}" data-ref="${esc(ref)}" data-sets="${n}"${b.dataset.go ? ` data-go="${esc(b.dataset.go)}"` : ""}>
      <span class="num">${n}</span><span>${n === 1 ? "Satz" : "Sätze"}</span></button>`).join("");
  dlg.innerHTML = `<p class="eyebrow">${verb}</p><h2>Wie viele Sätze ${anType(type)} ${esc(typeName(type))}?</h2>
    <p class="meta">Die Zahl bestimmt die geschätzte Wartezeit für die anderen. Ein Tipp genügt.</p>
    <div class="setgrid">${nums}</div>
    <button type="button" class="button ghost wide" data-closesets>Abbrechen</button>`;
  dlg.showModal();
}

/** Was darf ich für diesen Gerätetyp tun? Liefert einen Knopf, einen Hinweis (<b>) oder nichts. */
function typeAction(st, w, type) {
  const r = data.rules;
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

function queueHtml(st, type) {
  const q = st.queues[type] || [];
  if (!q.length) return section(`Warteschlange ${esc(typeName(type))}`, `<p class="empty">Niemand wartet. Wer sich jetzt anstellt, ist als Nächstes dran.</p>`);
  const many = devicesOf(type).length > 1;
  return section(`Warteschlange ${esc(typeName(type))}`, `<ol class="queue">${q.map((p, i) => `<li${p.id === me.id ? ' class="me-entry"' : ""}><span class="qpos num">${i + 1}</span><span class="qwho">${p.id === me.id ? "Du" : esc(p.name)}</span><span class="qsets">${p.sets} Sätze</span><span class="qeta num">${clock("eta", type, ` data-pos="${i + 1}"`)}</span></li>`).join("")}</ol>
    ${many ? `<p class="footnote">Eine gemeinsame Schlange für alle ${devicesOf(type).length} Geräte. Du bekommst das erste, das frei wird.</p>` : ""}`);
}

// Fortschritt am Gerät: Segmente je Satz und Restzeit.
function setSegments(done, total, cls = "") {
  return `<span class="segs ${cls}" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? "on" : ""}"></i>`).join("")}</span>`;
}
function progressHtml(d, s) {
  if (s.status === "occupied" && s.plannedSets)
    return `<div class="progress" role="img" aria-label="${s.completedSets} von ${s.plannedSets} Sätzen erledigt">${setSegments(s.completedSets, s.plannedSets)}
      <p class="meta">${s.completedSets} von ${s.plannedSets} Sätzen · frei in <span class="num">${clock("free", d.id)}</span></p></div>`;
  if (s.status === "reserved") return `<p class="meta">Reservierung läuft noch <span class="num">${clock("res", d.id)}</span>.</p>`;
  return "";
}

// Schneller frei: anderer Gerätetyp derselben Muskelgruppe mit kürzerer Wartezeit (mind. 1 Min. Vorteil).
function alternativesHtml(st, w, type) {
  const r = data.rules, now = Date.now();
  const mine = w.queued?.type === type;
  const myWait = mine ? etaMs(st, type, w.queued.position, r, now) : joinWaitMs(st, type, r, now);
  if (myWait < 60_000) return "";
  const group = devicesOf(type)[0].muscleGroup;
  const better = types()
    .filter((t) => t !== type && devicesOf(t)[0].muscleGroup === group && t !== w.queued?.type && (!w.training || st.devices[w.training].type !== t))
    .map((t) => ({ t, wait: joinWaitMs(st, t, r, now) }))
    .filter((c) => c.wait + 60_000 < myWait)
    .sort((a, b) => a.wait - b.wait);
  if (!better.length) return "";
  return section(`Schneller frei · ${esc(group)}`, `<ul class="rows alt">${better.map((c) => `<li class="row">
      ${media(c.t, "thumb")}<span class="row-tx"><b>${esc(typeName(c.t))}</b><span>${c.wait === 0 ? "jetzt frei" : `dran in ${clock("join", c.t)}`} statt ${mine ? clock("eta", type, ` data-pos="${w.queued.position}"`) : clock("join", type)}</span></span>
      <span class="row-act">${toSmall(typeAction(st, w, c.t))}</span></li>`).join("")}</ul>`);
}

// Was kann ich an diesem einzelnen Gerät tun?
function deviceActionsHtml(st, w, d) {
  const s = st.devices[d.id], r = data.rules;
  if (s.reservedFor?.id === me.id)
    return `<p><b>Für dich reserviert.</b> Noch <span class="num">${clock("res", d.id)}</span>, um deine Ankunft zu bestätigen.</p>
      ${btn("start", d.id, "Ich bin da, Training starten", true, "?ansicht=training", false)} ${btn("finish", d.id, "Platz freigeben")}`;
  if (isCompletelyFree(st, d.id)) {
    if (w.training) return `<p>Du trainierst gerade ${an(w.training)} ${link(w.training)}. Beende dort zuerst dein Training.</p>`;
    if (w.queued) return `<p>Das Gerät ist frei. Du stehst ${anType(w.queued.type)} ${esc(typeName(w.queued.type))} an (Nr. ${w.queued.position}, dran in ${clock("eta", w.queued.type, ` data-pos="${w.queued.position}"`)}).</p>
      ${btn("reserve-keep", d.id, "Hier überbrücken, Platz behalten", true)}${btn("reserve", d.id, "Platz aufgeben und dieses Gerät nehmen")}`;
    return `<p class="lede">Das Gerät ist frei. Nimm es, dann ist es ${data.rules.directReservationMinutes} Min. für dich reserviert.</p>${btn("reserve", d.id, "Dieses Gerät nehmen", true)}`;
  }
  const action = typeAction(st, w, d.type);
  if (w.queued?.type === d.type) return `<div class="waitline"><span class="eyebrow">Du stehst an · Nr. ${w.queued.position}</span><span><span class="num big">${clock("etanum", d.type, ` data-pos="${w.queued.position}"`)}</span> <span class="unit">Min.</span></span></div>
    <p class="meta">Du wirst gerufen, sobald ${devicesOf(d.type).length > 1 ? "eines der Geräte" : "das Gerät"} für dich frei ist.</p>
    <button type="button" class="button" data-action="leave" data-ref="${esc(d.type)}">Warteschlange verlassen</button>`;
  if (action.startsWith("<b>")) return `<p>${action}</p>`;
  if (!action) return w.training
    ? `<p>Du trainierst gerade ${an(w.training)} ${link(w.training)}. Anstellen geht erst nach mehr als ${r.nextQueueAfterPercentSets} % deiner Sätze.</p>`
    : "";
  const many = devicesOf(d.type).length > 1, sib = freeDeviceOfType(st, d.type);
  if (sib && sib !== d.id && !w.queued) return `<p class="lede">Dieses Gerät ist belegt, aber ${link(sib)} ist frei.</p>${toPrimary(btn("reserve", sib, `${esc(label(devById(sib)))} nehmen`))}`;
  return `<div class="waitline"><span class="eyebrow">Wartezeit</span><span><span class="num big">~${clock("joinnum", d.type)}</span> <span class="unit">Min.</span></span></div>
    ${many ? `<p class="meta">Du bekommst das erste freie Gerät vom Typ ${esc(typeName(d.type))}.</p>` : ""}
    ${toPrimary(action)}`;
}

function simHtml(d, s) {
  const sim = (s.status === "occupied" && isSim(s.occupiedBy)) ? `${esc(s.occupiedBy.name)} sofort fertig`
    : (s.status === "reserved" && isSim(s.reservedFor)) ? `${esc(s.reservedFor.name)} startet sofort` : "";
  return sim ? `<p class="simctl"><span>Simulation</span>${toSmall(btn("sim", d.id, sim))}</p>` : "";
}

// ---------- Ansichten (v2.0 „Leitstand“) ----------
// Tabs: Jetzt (Status + nächster Schritt), Geräte (suchen), Karte (Grundriss). Training läuft als eigener Vollbildschirm.
const groupsList = () => [...new Set(data.devices.map((d) => d.muscleGroup))];
const typesOfGroup = (g) => types().filter((t) => devicesOf(t)[0].muscleGroup === g);
// Piktogramme als Inline-SVG (Farben aus dem Stylesheet); Datei aus devices.json nur als Rückfall.
const media = (type, cls = "") => hasPikto(type) ? `<span class="media pikto ${cls}">${pikto(type)}</span>`
  : `<img class="media pikto ${cls}" src="${esc(typeIcon(type))}" alt="" loading="lazy">`;
const titleBar = (title, sub = "") => `<header class="pagehead"><div class="ph-top"><span class="studio">${esc(data.meta.studioName)}</span><button type="button" class="simchip" data-intro aria-haspopup="dialog">${icon("info")}Simulation</button></div><h1>${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ""}</header>`;
const section = (title, body, right = "") => `<section class="grp"><div class="grp-head"><h2>${title}</h2>${right}</div>${body}</section>`;

function typeStatus(st, type) {
  const devs = devicesOf(type), free = devs.filter((d) => st.devices[d.id].status === "free").length;
  if (freeDeviceOfType(st, type)) return badge("free", devs.length > 1 ? `${free} frei` : "frei");
  return `<span class="badge wait"><i class="mk" aria-hidden="true"></i><span class="num">~${clock("joinnum", type)}</span>&nbsp;Min.</span>`;
}
function typeSub(st, type) {
  const n = devicesOf(type).length, q = queueCount(st, type);
  return `${n} ${n === 1 ? "Gerät" : "Geräte"}${q ? ` · ${q} ${q === 1 ? "wartet" : "warten"}` : ""}`;
}
const freeCount = (st, type) => { const devs = devicesOf(type), n = devs.filter((d) => st.devices[d.id].status === "free").length; return devs.length > 1 ? `${n} von ${devs.length} frei` : "frei"; };
// Ziel beim Antippen eines Typs: ein freies Gerät, sonst das erste.
const typeTarget = (st, type) => (devicesOf(type).find((d) => st.devices[d.id].status === "free") || devicesOf(type)[0]).id;

// --- Jetzt: oben immer der eigene Stand, darunter was frei ist, dann der Plan ---
function panel(eyebrow, title, big, meta, extra, actions, cls = "") {
  return `<section class="panel ${cls}" aria-label="${esc(eyebrow)}"><p class="eyebrow">${eyebrow}</p><h2>${title}</h2>
    ${big ? `<p class="bigline">${big}</p>` : ""}${meta ? `<p class="meta">${meta}</p>` : ""}${extra || ""}
    ${actions ? `<div class="panel-act">${actions}</div>` : ""}</section>`;
}
function nowPanel(st, w) {
  if (w.training) {
    const d = devById(w.training), s = st.devices[d.id];
    return panel("Du trainierst", esc(label(d)), `<span class="num big">${s.completedSets}/${s.plannedSets}</span><span class="unit">Sätze</span>`,
      `seit dem ${s.completedSets ? "letzten Satz" : "Start"} <span class="num">${clock("since", d.id)}</span>`, setSegments(s.completedSets, s.plannedSets),
      `<a class="button primary" data-nav href="?ansicht=training">Training öffnen</a>`, "active");
  }
  if (w.reserved) {
    const d = devById(w.reserved);
    return panel("Für dich reserviert", `Geh ${zum(d.name)} ${esc(label(d))}`, `<span class="num big">${clock("res", d.id)}</span><span class="unit">zum Bestätigen</span>`,
      esc(d.location), "", `${btn("start", d.id, "Ich bin da", true, "?ansicht=training", false)}<button type="button" class="button" data-showturn>${icon("route")}Weg zeigen</button>`, "active");
  }
  if (w.queued) {
    const t = w.queued.type, n = queueCount(st, t);
    return panel(`Du wartest auf`, esc(typeName(t)), `<span class="num big">${clock("etanum", t, ` data-pos="${w.queued.position}"`)}</span><span class="unit">Min. bis du dran bist</span>`,
      `Platz ${w.queued.position} von ${n} · ${devicesOf(t).length > 1 ? `${devicesOf(t).length} Geräte, gemeinsame Schlange` : "1 Gerät"}`, "",
      `<a class="button primary" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, t))}">${icon("route")}Wo steht es?</a><button type="button" class="button" data-action="leave" data-ref="${esc(t)}">Verlassen</button>`, "active");
  }
  const items = plan(), next = items.find((p) => !p.done);
  if (next) {
    const free = !!freeDeviceOfType(st, next.type), idx = items.indexOf(next) + 1;
    return panel(`Nächste Übung · ${idx} von ${items.length}`, esc(typeName(next.type)),
      free ? `<span class="big word free">frei</span>` : `<span class="num big">${clock("joinnum", next.type)}</span><span class="unit">Min. Wartezeit</span>`,
      `${next.sets} Sätze · ${esc(planName())}`, "", planAction(st, w, next));
  }
  if (items.length) return panel(esc(planName()), "Plan geschafft", "", "Alle Übungen sind erledigt.", "", `<button type="button" class="button" data-plan="redo">Nochmal von vorn</button>`);
  const free = data.devices.filter((d) => st.devices[d.id].status === "free").length, all = data.devices.length;
  return panel("Im Studio gerade", "Was trainierst du heute?", `<span class="num big">${free}</span><span class="unit">von ${all} Geräten frei</span>`, "",
    `<span class="meter" aria-hidden="true"><i style="width:${(free / all) * 100}%"></i></span>`, `<a class="button primary" data-nav href="?ansicht=geraete">Gerät finden</a>`);
}

function freeNowHtml(st, w) {
  const freeTypes = types().filter((t) => freeDeviceOfType(st, t));
  if (!freeTypes.length) {
    const best = types().map((t) => ({ t, ms: joinWaitMs(st, t, data.rules, Date.now()) })).sort((a, b) => a.ms - b.ms)[0];
    return section("Jetzt frei", `<p class="empty">Gerade ist alles belegt. Am schnellsten wieder frei: <a data-nav href="?geraet=${encodeURIComponent(typeTarget(st, best.t))}">${esc(typeName(best.t))}</a> (${approx(best.ms)}).</p>`);
  }
  const rows = freeTypes.slice(0, 5).map((t) => {
    const g = devicesOf(t)[0].muscleGroup, act = typeAction(st, w, t);
    return `<li class="row"><a class="row-main" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, t))}">${media(t, "thumb")}
      <span class="row-tx"><b>${esc(typeName(t))}</b><span>${esc(g)} · <em class="ok">${freeCount(st, t)}</em></span></span></a>
      ${act && !act.startsWith("<b>") ? `<span class="row-act">${toSmall(act)}</span>` : ""}</li>`;
  }).join("");
  const more = freeTypes.length > 5 ? `<a class="textbtn" data-nav href="?ansicht=geraete">Alle ${freeTypes.length}</a>` : "";
  return section("Jetzt frei", `<ul class="rows">${rows}</ul>`, more);
}

function planRows(st, w) {
  const r = data.rules, train = w.training ? st.devices[w.training] : null, items = plan();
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

function renderNow() {
  const st = store.getState(), w = whereIs(st, me.id);
  const mine = w.reserved || w.training || null;
  let main = titleBar("Jetzt") + flashHtml() + nowPanel(st, w) + freeNowHtml(st, w);
  if (plan().length) main += section(esc(planName() || "Dein Plan"), planRows(st, w), `<button type="button" class="textbtn" data-plan="open">Plan wechseln</button>`);
  else main += section("Plan wählen", `<div class="plan-choice">${planCards()}</div>`);
  const side = mapCard(st, mine);
  $("#view").innerHTML = `<div class="split"><div class="split-a">${main}</div><aside class="split-b desk-only" aria-label="Grundriss">${side}</aside></div>`;
  document.title = "Jetzt · Geräteblick";
}

function planCards() {
  return plans().map((p) => `<button type="button" class="plan-card${p.id === planState.id ? " current" : ""}" data-plan="choose:${p.id}">
    <span class="pc-tx"><b>${esc(p.name)}</b><span>${p.items.length} Übungen · ${p.items.reduce((a, i) => a + i.sets, 0)} Sätze</span></span>
    <span class="plan-pics">${p.items.map((i) => media(i.type, "mini-pic")).join("")}</span></button>`).join("");
}
function renderPlanEditor() {
  $("#plan").innerHTML = `<p class="eyebrow">Trainingsplan</p><h2>Plan wählen</h2>
    <p class="meta">Der Fortschritt des aktuellen Plans wird zurückgesetzt.</p>
    <div class="plan-choice">${planCards()}</div>
    <div class="actions"><button type="button" class="button ghost" data-plan="clear">Ohne Plan trainieren</button><button type="button" class="button ghost" data-plan="close">Abbrechen</button></div>`;
}

// --- Geräte: ein Filter, eine Liste (v2.0: Kachelreihe entfernt, sie wiederholte die Liste) ---
function renderDevices(filter) {
  if (filter && !groupsList().includes(filter)) return navigate("?ansicht=geraete");
  const st = store.getState();
  const chips = [`<a class="chip${filter ? "" : " on"}" data-nav href="?ansicht=geraete"${filter ? "" : ' aria-current="true"'}>Alle</a>`].concat(groupsList().map((g) => {
    const free = data.devices.filter((d) => d.muscleGroup === g && st.devices[d.id].status === "free").length;
    return `<a class="chip${g === filter ? " on" : ""}" data-nav href="?gruppe=${encodeURIComponent(g)}"${g === filter ? ' aria-current="true"' : ""}>${esc(g)} <span class="num">${free}</span></a>`;
  })).join("");
  const groups = (filter ? [filter] : groupsList()).map((g) => section(esc(g), `<ul class="rows">${typesOfGroup(g).map((t) =>
    `<li class="row"><a class="row-main" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, t))}">${media(t, "thumb")}
      <span class="row-tx"><b>${esc(typeName(t))}</b><span>${typeSub(st, t)}</span></span>${typeStatus(st, t)}<span class="chev" aria-hidden="true">${icon("chev")}</span></a></li>`).join("")}</ul>`)).join("");
  $("#view").innerHTML = titleBar("Geräte") + flashHtml() + `<nav class="chips" aria-label="Nach Muskelgruppe filtern (Zahl = freie Geräte)">${chips}</nav><div class="devlist">${groups}</div>`;
  document.title = "Geräte · Geräteblick";
}

// --- Karte: Grundriss groß, darunter alle Geräte nach Bereich ---
function renderMap() {
  const st = store.getState(), w = whereIs(st, me.id);
  const mine = w.reserved || w.training || null;
  const n = (k) => data.devices.filter((d) => st.devices[d.id].status === k).length;
  const list = groupsList().map((g) => `<li><span class="mz">${esc(g)}</span><span class="mdevs">${data.devices.filter((d) => d.muscleGroup === g).map((d) =>
    `<a class="mdev ${STATUS[st.devices[d.id].status][0]}" data-nav href="?geraet=${encodeURIComponent(d.id)}"><i class="mk" aria-hidden="true"></i>${esc(label(d))}<span class="sr"> (${statusText(st.devices[d.id])})</span></a>`).join("")}</span></li>`).join("");
  $("#view").innerHTML = titleBar("Karte", `<span class="num">${n("free")}</span> frei · <span class="num">${n("occupied")}</span> belegt · <span class="num">${n("reserved")}</span> reserviert`)
    + `<div class="mapwide">${mapCard(st, mine, false)}${section("Alle Geräte nach Bereich", `<ul class="mlist">${list}</ul>`)}</div>`;
  document.title = "Karte · Geräteblick";
}

function mapCard(st, mine, withTitle = true) {
  const body = `<div class="mapbox">${mapSvg({ data, state: st, highlightId: mine, clickable: true })}
    <p class="legend"><span class="badge free"><i class="mk"></i>frei</span><span class="badge busy"><i class="mk"></i>belegt</span><span class="badge res"><i class="mk"></i>reserviert</span>${mine ? `<span class="badge mine"><i class="mk"></i>dein Gerät</span>` : ""}</p></div>`;
  return withTitle ? section("Grundriss", body, `<a class="textbtn" data-nav href="?ansicht=karte">Karte öffnen</a>`) : body;
}

// --- Gerät: Status und Handlung zuerst, Bild klein, Weg auf der Karte ---
function renderDevice(id) {
  const d = devById(id);
  if (!d) {
    $("#view").innerHTML = titleBar("Gerät nicht gefunden") + `<div class="error-box" role="alert">
      <p>Der Code „${esc(id)}“ gehört zu keinem Gerät in diesem Studio. Vielleicht ist der QR-Code veraltet oder beschädigt.</p>
      <a class="button primary" data-nav href="?ansicht=geraete">Zu den Geräten</a></div>`;
    document.title = "Gerät nicht gefunden · Geräteblick";
    return;
  }
  const st = store.getState(), w = whereIs(st, me.id), s = st.devices[d.id];
  if (s.occupiedBy?.id === me.id) return navigate("?ansicht=training");
  const q = queueCount(st, d.type);
  const others = devicesOf(d.type).filter((x) => x.id !== d.id);
  $("#view").innerHTML = `
    <nav class="crumb"><a data-nav href="?gruppe=${encodeURIComponent(d.muscleGroup)}">${icon("back")}${esc(d.muscleGroup)}</a></nav>
    <header class="devhead"><div class="dh-tx"><p class="eyebrow">${esc(d.exercise)}</p><h1>${esc(label(d))}</h1>
      <p class="statusline">${badge(s.status)}${q ? `<span class="meta">${q} ${q === 1 ? "wartet" : "warten"}</span>` : ""}</p>${progressHtml(d, s)}</div>${media(d.type, "devpic")}</header>
    ${flashHtml()}
    <div class="device-grid"><div class="col-left">
      <section class="panel actions" aria-label="Was möchtest du tun?">${deviceActionsHtml(st, w, d)}</section>
      ${alternativesHtml(st, w, d.type)}
      ${queueHtml(st, d.type)}
      ${others.length ? section("Gleiches Gerät", `<ul class="rows">${others.map((o) => `<li class="row"><a class="row-main" data-nav href="?geraet=${encodeURIComponent(o.id)}"><span class="row-tx"><b>${esc(label(o))}</b></span>${badge(st.devices[o.id].status)}<span class="chev" aria-hidden="true">${icon("chev")}</span></a></li>`).join("")}</ul>`) : ""}
    </div><div class="col-right">${section("Wo steht es?", `<div class="mapbox">${mapSvg({ data, state: st, highlightId: d.id })}<p class="where">${icon("pin")}<span>${esc(d.location)}</span></p></div>`)}</div></div>
    ${simHtml(d, s)}`;
  document.title = `${label(d)} · Geräteblick`;
}

// --- Training (Vollbild): ein großer Knopf, Sätze als Segmente ---
function renderTraining() {
  const st = store.getState(), w = whereIs(st, me.id);
  if (!w.training) return navigate("?");
  const d = devById(w.training), s = st.devices[d.id], r = data.rules, items = plan();
  const idx = items.findIndex((p) => !p.done && p.type === d.type);
  const ctx = idx >= 0 ? `${esc(planName())} · Übung ${idx + 1} von ${items.length}` : "Training";
  const ask = presence(s, r, Date.now())?.state === "ask";
  const next = items.find((p) => !p.done && p.type !== d.type);
  const blocked = !trainingFarEnough(s, r);
  let nextHtml = "";
  if (w.queued) nextHtml = `<div class="nx">${media(w.queued.type, "thumb")}<span class="row-tx"><b>Als Nächstes: ${esc(typeName(w.queued.type))}</b><span>Nr. ${w.queued.position} in der Schlange</span></span><span class="nx-r num">${clock("eta", w.queued.type, ` data-pos="${w.queued.position}"`)}</span></div>`;
  else if (next) nextHtml = `<div class="nx">${media(next.type, "thumb")}<span class="row-tx"><b>Als Nächstes: ${esc(typeName(next.type))}</b><span>${blocked ? `anstellen ab Satz ${Math.floor(s.plannedSets * r.nextQueueAfterPercentSets / 100) + 1}` : `${next.sets} Sätze`}</span></span>
      ${blocked ? `<span class="nx-r num">${clock("join", next.type)}</span>` : `<span class="nx-r">${toSmall(planAction(st, w, next))}</span>`}</div>`;
  $("#view").innerHTML = `
    <div class="live-top"><a class="livex" data-nav href="?" aria-label="Zur Übersicht">${icon("back")}</a><span>${ctx}</span></div>
    <p class="eyebrow live-eb">Du trainierst</p><h1 class="live-title">${esc(label(d))}</h1><p class="live-sub">${esc(d.location)}</p>
    ${flashHtml()}
    ${ask ? `<div class="askcard"><b>Bist du noch da?</b><span>Sonst wirst du in <span class="num">${clock("pres", d.id)}</span> abgemeldet.</span>${btn("here", d.id, "Ja, bin noch da", true)}</div>` : ""}
    <div class="livecount" role="img" aria-label="${s.completedSets} von ${s.plannedSets} Sätzen erledigt"><span class="num">${s.completedSets}<small>/${s.plannedSets}</small></span><span>Sätze erledigt</span></div>
    ${setSegments(s.completedSets, s.plannedSets, "live")}
    <div class="livestats"><div><b class="num">${clock("since", d.id)}</b><span>${s.completedSets ? "seit letztem Satz" : "seit Start"}</span></div><div><b class="num">${clock("free", d.id)}</b><span>bis frei (Schätzung)</span></div></div>
    ${btn("set", d.id, `${icon("check")}Satz ${s.completedSets + 1} geschafft`, true).replace('class="button primary"', 'class="livebtn"')}
    <button type="button" class="liveend" data-action="finish" data-ref="${esc(d.id)}">Training beenden, Gerät freigeben</button>
    ${nextHtml}
    <p class="live-hint">Sätze und Pausen in deinem Tempo. Hake jeden Satz direkt danach ab.</p>`;
  document.title = `Training ${label(d)} · Geräteblick`;
}

// Aktion zur nächsten Planübung (Sätze kommen aus dem Plan).
function planAction(st, w, item) {
  const a = typeAction(st, w, item.type);
  const b = a.includes("data-needsets") ? a.replace(" data-needsets", ` data-sets="${item.sets}"`) : a;
  return toPrimary(b);
}

function baseUrl() {
  return data.meta.publicBaseUrl || (location.origin + location.pathname);
}

function renderQr() {
  $("#view").innerHTML = titleBar("QR-Codes", "Im echten Studio klebt an jedem Gerät ein Code. Scannen öffnet direkt dieses Gerät.") + `
    <ul class="qr-grid">${data.devices.map((d) => {
      const url = `${baseUrl()}?geraet=${encodeURIComponent(d.id)}`;
      return `<li class="qr-card"><img alt="QR-Code für ${esc(label(d))}" src="${qrDataUrl(url)}" width="160" height="160">
        <b>${esc(label(d))}</b><a data-nav href="?geraet=${encodeURIComponent(d.id)}">?geraet=${esc(d.id)}</a></li>`;
    }).join("")}</ul>
    <p class="footnote">Die Codes zeigen auf die feste Adresse aus <code>publicBaseUrl</code> in devices.json und lassen sich ausdrucken. Sie bleiben dunkel auf hell, damit Scanner sie lesen.</p>`;
  document.title = "QR-Codes · Geräteblick";
}

function qrDataUrl(text) {
  if (typeof window.qrcode !== "function") return "";
  const qr = window.qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createDataURL(4, 2);
}

// ---------- Uhr: jede Sekunde Zeit fortschreiben und Anzeigen aktualisieren ----------
let clockQueued = false, lastFull = Date.now(), lastAsk = false;
function fillClocksSoon() {
  lastFull = Date.now();
  if (clockQueued) return;
  clockQueued = true;
  queueMicrotask(() => { clockQueued = false; updateClocksOnly(); });
}

function updateClocks() {
  if (!store) return;
  store.tick(); // ändert sich etwas (Bot hakt ab, Reservierung läuft ab), wird über subscribe neu gezeichnet
  const st = store.getState(), w = whereIs(st, me.id);
  // Sitzung abgelaufen: nur wenn man nirgends angemeldet ist (Wartende und Trainierende räumen sich selbst auf).
  if (isIdle(me, idleMs) && !w.training && !w.reserved && !w.queued) {
    const old = me.name;
    me = renewIdentity();
    $("#me").textContent = me.name;
    alertText = `Deine Sitzung als ${old} ist nach ${data.rules.idleMinutes} Minuten ohne Aktivität abgelaufen. Du bist jetzt ${me.name}.`;
    return render();
  }
  // "Bist du noch da?" erscheint/verschwindet, Wartezeiten und Alternativen ändern sich: regelmäßig neu zeichnen.
  const ask = !!(w.training && presence(st.devices[w.training], data.rules, Date.now())?.state === "ask");
  const busy = document.querySelector("dialog[open]") || (document.activeElement && document.activeElement !== document.body && document.activeElement.id !== "view");
  if (ask !== lastAsk || (!busy && Date.now() - lastFull > 15_000)) { lastAsk = ask; return render(); }
  updateClocksOnly();
}

const minutes = (ms) => ms < 60_000 ? "<1" : String(Math.ceil(ms / 60_000));
function updateClocksOnly() {
  if (!store) return;
  const st = store.getState(), now = Date.now(), r = data.rules;
  document.querySelectorAll("[data-clock]").forEach((el) => {
    const kind = el.dataset.clock, ref = el.dataset.ref;
    let t = "";
    if (kind === "eta") t = approx(etaMs(st, ref, Number(el.dataset.pos), r, now));
    else if (kind === "etanum") t = minutes(etaMs(st, ref, Number(el.dataset.pos), r, now));
    else if (kind === "join") t = approx(joinWaitMs(st, ref, r, now));
    else if (kind === "joinnum") t = minutes(joinWaitMs(st, ref, r, now));
    else {
      const d = st.devices[ref];
      if (!d) return;
      if (kind === "free") t = approx(msUntilFree(d, r, now));
      else if (kind === "res") t = mmss(reservationMsLeft(d, now));
      else if (kind === "since") t = d.status === "occupied" ? mmss(now - (d.lastSetAt || d.startedAt)) : "";
      else if (kind === "pres") t = mmss(presence(d, r, now)?.msLeft ?? 0);
      else if (kind === "phase") t = d.status === "occupied" && d.plannedSets ? `${d.completedSets} von ${d.plannedSets} Sätzen` : "";
    }
    if (el.textContent !== t) el.textContent = t;
  });
}
setInterval(updateClocks, 1000);

// ---------- Laden mit Lade- und Fehlerzustand ----------
async function load() {
  $("#error").hidden = true;
  $("#view").innerHTML = `<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span>Gerätedaten werden geladen …</div>`;
  try {
    const r = await fetch(DATA_URL, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json = await r.json();
    if (!Array.isArray(json.devices) || !json.devices.length || !json.rules || !json.map) throw new Error("Datensatz unvollständig");
    data = json;
    idleMs = (data.rules.idleMinutes || 20) * 60_000;
    store = createLocalStore(data);
    store.subscribe(() => render());
    render();
  } catch (e) {
    console.error(e);
    $("#view").innerHTML = "";
    $("#error-detail").textContent = `Technische Meldung: ${e.message}. Prüfe die Verbindung. Mit „Erneut laden“ startest du einen neuen Versuch.`;
    $("#error").hidden = false;
  }
}

$("#me").textContent = me.name;
$("#retry").addEventListener("click", () => {
  if (DATA_URL.includes("nicht-vorhanden")) location.href = location.pathname; else load();
});
$("#reset").addEventListener("click", () => { if (store) { store.reset(); $("#intro").close(); } });
// Einführung: einmal beim ersten Besuch, danach über das Etikett „Simulation“.
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-intro]")) $("#intro").showModal();
  if (e.target.closest("[data-closeintro]")) { $("#intro").close(); try { localStorage.setItem("geraeteblick.introSeen", "1"); } catch { /* egal */ } }
});
try { if (!localStorage.getItem("geraeteblick.introSeen") && !params.has("fehler") && !params.has("embed")) $("#intro").showModal(); } catch { /* Speicher gesperrt */ }
render();
load();
