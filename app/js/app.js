// Geräteblick 2.1 – Steuerung der Oberfläche: Laden (fetch), Adresse → Ansicht, Knöpfe → Aktionen, Uhr, Leiste „Dein Stand“.
// Regeln: queue-logic.js · Speicher: store-local.js · Ansichten: views/*.js · Bausteine: ui/parts.js.
// Die Adresse bestimmt die Ansicht, damit QR-Links direkt ein Gerät öffnen.
import { S, $, plan, plans } from "./state.js?v=2.1.0";
import { getIdentity, touch, isIdle, renewIdentity } from "./identity.js?v=2.1.0";
import { createLocalStore } from "./store-local.js?v=2.1.0";
import { esc, mmss, approx } from "./ui/format.js?v=2.1.0";
import { icon } from "./ui/icons.js?v=2.1.0";
import { mapSvg } from "./ui/map.js?v=2.1.0";
import { savePlan, choosePlan, markPlanDone, resetPlan, clearPlan } from "./plan.js?v=2.1.0";
import { whereIs, etaMs, msUntilFree, reservationMsLeft, joinWaitMs, presence, lastSetBefore } from "./queue-logic.js?v=2.1.0";
import { devById, label, an, anType, zum, typeName, clock, btn, toSmall } from "./ui/parts.js?v=2.1.0";
import { renderNow, renderPlanEditor } from "./views/jetzt.js?v=2.1.0";
import { renderDevices } from "./views/geraete.js?v=2.1.0";
import { renderDevice } from "./views/geraet.js?v=2.1.0";
import { renderTraining } from "./views/training.js?v=2.1.0";
import { renderMap } from "./views/karte.js?v=2.1.0";
import { renderQr } from "./views/qr.js?v=2.1.0";
import { renderData } from "./views/daten.js?v=2.1.0";

const params = new URLSearchParams(location.search);
const DATA_URL = params.has("fehler") ? "../data/nicht-vorhanden.json" : "../data/devices.json";

let alertText = "", ownAction = false;
let lastReserved = null, lastTraining = null, turnShownFor = null, soonShownFor = null;
S.me = getIdentity();
let idleMs = 20 * 60_000; // wird nach dem Laden aus rules.idleMinutes übernommen

// Aktivität = echte Bedienung (nicht das bloße Neuzeichnen durch andere Tabs).
let lastTouch = 0;
["click", "keydown", "change", "touchstart"].forEach((t) => document.addEventListener(t, () => {
  if (Date.now() - lastTouch > 5000) { lastTouch = Date.now(); touch(S.me); }
}, { passive: true }));

// ---------- Leiste „Dein Stand“ (Handy: über der Tab-Leiste, Rechner: unten in der Seitenleiste) ----------
function renderBar() {
  const bar = $("#mybar"), { store, data } = S;
  if (!store) { bar.hidden = true; return; }
  const st = store.getState(), w = whereIs(st, S.me.id);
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
  const soon = w.queued && lastSetBefore(st, w.queued.type, S.me.id);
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
    <h2>${direct ? `Geh ${zum(d.name)} ` : "Du bist dran: "}${esc(label(d))}</h2>
    <p class="countdown"><span class="num big">${clock("res", d.id)}</span><span>zum Bestätigen · ${n} ${n === 1 ? "Satz" : "Sätze"}</span></p>
    <div class="mapbox">${mapSvg({ data: S.data, state: st, highlightId: d.id })}</div>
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
const sets = () => S.chosenSets || S.data.rules.defaultSets;
const ACTIONS = {
  join: (type) => S.store.join(type, S.me, { sets: sets() }),
  "join-switch": (type) => S.store.join(type, S.me, { switchQueue: true, sets: sets() }),
  leave: (type) => S.store.leave(type, S.me.id),
  // Reserviert: die Sätze von der Anmeldung zur Warteschlange gelten weiter.
  start: (id) => S.store.start(id, S.me, S.store.getState().devices[id].reservedFor?.id === S.me.id ? {} : { sets: sets() }),
  "start-keep": (id) => S.store.start(id, S.me, { keepQueue: true, sets: sets() }),
  reserve: (type) => S.store.reserve(type, S.me, { sets: sets() }),
  "reserve-keep": (type) => S.store.reserve(type, S.me, { keepQueue: true, sets: sets() }),
  set: (id) => S.store.completeSet(id, S.me.id),
  here: (id) => S.store.confirmPresence(id, S.me.id),
  finish: (id) => S.store.finish(id, S.me.id),
  sim: (id) => S.store.simulateStep(id)
};
const DONE = {
  join: "Du stehst jetzt in der Warteschlange.", "join-switch": "Gewechselt: Du stehst jetzt hier an.",
  leave: "Du hast die Warteschlange verlassen.", start: "Training gestartet.",
  reserve: "Gerät reserviert. Geh hin und bestätige deine Ankunft.", "reserve-keep": "Gerät reserviert, dein Platz in der Warteschlange bleibt.",
  "start-keep": "Training gestartet. Dein Platz in der Warteschlange bleibt.", finish: "Gerät freigegeben.",
  sim: "Simulation: Sim-Gast ist weiter.", set: "Satz abgehakt. Jetzt Pause.", here: "Danke, du bleibst angemeldet."
};
function setText(id) {
  const d = S.store.getState().devices[id], left = d.plannedSets - d.completedSets;
  return `Satz ${d.completedSets} abgehakt. Noch ${left === 1 ? "ein Satz" : `${left} Sätze`}, jetzt Pause.`;
}
function doneText() {
  const next = plan().find((p) => !p.done);
  if (plan().length && !next) return "Plan geschafft. Alle Übungen sind erledigt.";
  return next ? `Übung erledigt. Als Nächstes: ${typeName(next.type)}.` : "Übung erledigt. Das Gerät ist frei für die nächste Person.";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b || !S.store) return;
  if (b.hasAttribute("data-needsets")) return askSets(b);
  if (b.dataset.sets) { S.chosenSets = Number(b.dataset.sets); if ($("#sets").open) $("#sets").close(); }
  ownAction = true;
  const before = whereIs(S.store.getState(), S.me.id);
  const trainingType = before.training ? S.store.getState().devices[before.training].type : null;
  const result = ACTIONS[b.dataset.action](b.dataset.ref);
  if (result.ok && result.code === "done" && trainingType) markPlanDone(trainingType);
  S.flash = { ok: result.ok, text: !result.ok ? result.text : result.code === "done" ? doneText() : b.dataset.action === "set" ? setText(b.dataset.ref) : DONE[b.dataset.action] };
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

// Rechner: im Training hakt die Leertaste den nächsten Satz ab (nicht, wenn ein Knopf, Link oder Fenster den Fokus hat).
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat || !document.body.classList.contains("live") || document.querySelector("dialog[open]")) return;
  if (e.target.closest("button, a, input, select, textarea")) return;
  const b = document.querySelector(".livebtn");
  if (b) { e.preventDefault(); b.click(); }
});

// Satzauswahl: erscheint erst beim Anstellen oder Starten. Ein Tipp auf die Zahl führt die Aktion aus.
function askSets(b) {
  const dlg = $("#sets"), r = S.data.rules, ref = b.dataset.ref;
  const type = S.data.devices.some((d) => d.type === ref) ? ref : devById(ref).type;
  const nums = Array.from({ length: r.maxSets }, (_, i) => i + 1).map((n) =>
    `<button type="button" class="setbtn${n === sets() ? " suggested" : ""}" data-action="${b.dataset.action}" data-ref="${esc(ref)}" data-sets="${n}"${b.dataset.go ? ` data-go="${esc(b.dataset.go)}"` : ""}>
      <span class="num">${n}</span><span>${n === 1 ? "Satz" : "Sätze"}</span></button>`).join("");
  dlg.innerHTML = `<h2>Wie viele Sätze ${anType(type)} ${esc(typeName(type))}?</h2>
    <p class="meta">Die Zahl bestimmt die geschätzte Wartezeit für die anderen. Ein Tipp genügt.</p>
    <div class="setgrid">${nums}</div>
    <button type="button" class="button ghost wide" data-closesets>Abbrechen</button>`;
  dlg.showModal();
}

// ---------- Routing (Ansicht steckt in der Adresse, damit QR-Links funktionieren) ----------
function navigate(search) {
  history.pushState(null, "", search || location.pathname);
  render();
  window.scrollTo(0, 0);
  $("#view").focus({ preventScroll: true });
}
S.navigate = navigate;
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
  const tab = live ? "" : q.has("geraet") || q.has("gruppe") || v === "geraete" ? "geraete" : v === "qr" ? "qr" : v === "daten" ? "daten" : v === "karte" ? "karte" : "jetzt";
  document.body.classList.toggle("live", live);
  document.querySelectorAll("[data-tab]").forEach((t) => {
    if (t.dataset.tab === tab) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current");
  });
  if (!S.data) return;
  if (live) renderTraining();
  else if (q.has("geraet")) renderDevice(q.get("geraet"));
  else if (q.has("gruppe")) renderDevices(q.get("gruppe"));
  else if (v === "geraete") renderDevices("");
  else if (tab === "qr") renderQr();
  else if (tab === "daten") renderData();
  else if (tab === "karte") renderMap();
  else renderNow();
  fillClocksSoon();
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
  if (!S.store) return;
  S.store.tick(); // ändert sich etwas (Bot hakt ab, Reservierung läuft ab), wird über subscribe neu gezeichnet
  const st = S.store.getState(), w = whereIs(st, S.me.id);
  // Sitzung abgelaufen: nur wenn man nirgends angemeldet ist (Wartende und Trainierende räumen sich selbst auf).
  if (isIdle(S.me, idleMs) && !w.training && !w.reserved && !w.queued) {
    const old = S.me.name;
    S.me = renewIdentity();
    $("#me").textContent = S.me.name;
    alertText = `Deine Sitzung als ${old} ist nach ${S.data.rules.idleMinutes} Minuten ohne Aktivität abgelaufen. Du bist jetzt ${S.me.name}.`;
    return render();
  }
  // "Bist du noch da?" erscheint/verschwindet, Wartezeiten und Alternativen ändern sich: regelmäßig neu zeichnen.
  const ask = !!(w.training && presence(st.devices[w.training], S.data.rules, Date.now())?.state === "ask");
  const busy = document.querySelector("dialog[open]") || (document.activeElement && document.activeElement !== document.body && document.activeElement.id !== "view");
  if (ask !== lastAsk || (!busy && Date.now() - lastFull > 15_000)) { lastAsk = ask; return render(); }
  updateClocksOnly();
}

// Minuten für große Zahlen: „<1“ oder „~9“ (Schätzung). Für Marken: „gleich frei“ oder „~9 Min.“ (v2.1 statt „~<1 Min.“).
const minutes = (ms) => ms < 60_000 ? "<1" : `~${Math.ceil(ms / 60_000)}`;
const waitLabel = (ms) => ms < 60_000 ? "gleich frei" : `~${Math.ceil(ms / 60_000)} Min.`;
function updateClocksOnly() {
  if (!S.store) return;
  const st = S.store.getState(), now = Date.now(), r = S.data.rules;
  document.querySelectorAll("[data-clock]").forEach((el) => {
    const kind = el.dataset.clock, ref = el.dataset.ref;
    let t = "";
    if (kind === "eta") t = approx(etaMs(st, ref, Number(el.dataset.pos), r, now));
    else if (kind === "etanum") t = minutes(etaMs(st, ref, Number(el.dataset.pos), r, now));
    else if (kind === "join") t = approx(joinWaitMs(st, ref, r, now));
    else if (kind === "joinnum") t = minutes(joinWaitMs(st, ref, r, now));
    else if (kind === "joinbadge") t = waitLabel(joinWaitMs(st, ref, r, now));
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

// ---------- Laden mit Lade- und Fehlerzustand (JSON per fetch) ----------
async function load() {
  $("#error").hidden = true;
  $("#view").innerHTML = `<div class="loading" role="status"><span class="sr">Gerätedaten werden geladen …</span><i class="sk sk-h"></i><i class="sk sk-p"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i></div>`;
  try {
    const r = await fetch(DATA_URL, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json = await r.json();
    if (!Array.isArray(json.devices) || !json.devices.length || !json.rules || !json.map) throw new Error("Datensatz unvollständig");
    S.data = json;
    idleMs = (S.data.rules.idleMinutes || 20) * 60_000;
    S.store = createLocalStore(S.data);
    S.store.subscribe(() => render());
    render();
  } catch (e) {
    console.error(e);
    $("#view").innerHTML = "";
    $("#error-detail").textContent = `Technische Meldung: ${e.message}. Prüfe die Verbindung. Mit „Erneut laden“ startest du einen neuen Versuch.`;
    $("#error").hidden = false;
  }
}

$("#me").textContent = S.me.name;
$("#retry").addEventListener("click", () => {
  if (DATA_URL.includes("nicht-vorhanden")) location.href = location.pathname; else load();
});
$("#reset").addEventListener("click", () => { if (S.store) { S.store.reset(); $("#intro").close(); } });
// Einführung: einmal beim ersten Besuch, danach über das Etikett „Simulation“.
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-intro]")) $("#intro").showModal();
  if (e.target.closest("[data-closeintro]")) { $("#intro").close(); try { localStorage.setItem("geraeteblick.introSeen", "1"); } catch { /* egal */ } }
});
try { if (!localStorage.getItem("geraeteblick.introSeen") && !params.has("fehler") && !params.has("embed")) $("#intro").showModal(); } catch { /* Speicher gesperrt */ }
render();
load();
