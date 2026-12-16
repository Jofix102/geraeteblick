// Ansicht „Training“ (Vollbild ohne Navigation): ein großer Knopf, Sätze als Segmente.
// Handy: eine Spalte, Daumenknopf in der Mitte. Rechner: rechts zusätzlich Plan und Grundriss.
import { S, $, plan, planName } from "../state.js?v=2.1.0";
import { esc } from "../ui/format.js?v=2.1.0";
import { icon } from "../ui/icons.js?v=2.1.0";
import { mapSvg } from "../ui/map.js?v=2.1.0";
import { whereIs, trainingFarEnough, presence } from "../queue-logic.js?v=2.1.0";
import {
  devById, label, typeName, clock, btn, media, section, flashHtml, setSegments, planAction, planSection, toSmall
} from "../ui/parts.js?v=2.1.0";

// Was kommt danach? Warteschlange vor Plan; ohne Plan ein Hinweis, dass man einen wählen kann (v2.1).
function nextHtml(st, w, d, s) {
  const r = S.data.rules, items = plan();
  const next = items.find((p) => !p.done && p.type !== d.type);
  const blocked = !trainingFarEnough(s, r);
  const from = Math.floor(s.plannedSets * r.nextQueueAfterPercentSets / 100) + 1;
  if (w.queued) return `<div class="nx">${media(w.queued.type, "thumb")}<span class="row-tx"><b>Als Nächstes: ${esc(typeName(w.queued.type))}</b><span>Nr. ${w.queued.position} in der Schlange</span></span><span class="nx-r num">${clock("eta", w.queued.type, ` data-pos="${w.queued.position}"`)}</span></div>`;
  if (next) return `<div class="nx">${media(next.type, "thumb")}<span class="row-tx"><b>Als Nächstes: ${esc(typeName(next.type))}</b><span>${blocked ? `anstellen ab Satz ${from}` : `${next.sets} Sätze`}</span></span>
      ${blocked ? `<span class="nx-r num">${clock("join", next.type)}</span>` : `<span class="nx-r">${toSmall(planAction(st, w, next))}</span>`}</div>`;
  if (items.length) return `<div class="nx"><span class="row-tx"><b>Letzte Übung im Plan</b><span>Danach ist der ${esc(planName())} geschafft.</span></span></div>`;
  return `<div class="nx"><span class="row-tx"><b>Was kommt danach?</b><span>Mit einem Plan zeigt Geräteblick hier die nächste Übung und ob das Gerät frei ist.</span></span>
    <span class="nx-r"><button type="button" class="button small" data-plan="open">Plan wählen</button></span></div>`;
}

export function renderTraining() {
  const st = S.store.getState(), w = whereIs(st, S.me.id);
  if (!w.training) return S.navigate("?");
  const d = devById(w.training), s = st.devices[d.id], r = S.data.rules, items = plan();
  const idx = items.findIndex((p) => !p.done && p.type === d.type);
  const ctx = idx >= 0 ? `${esc(planName())} · Übung ${idx + 1} von ${items.length}` : "Training";
  const ask = presence(s, r, Date.now())?.state === "ask";
  const side = (items.length ? planSection(st, w) : "")
    + section("Wo steht es?", `<div class="mapbox">${mapSvg({ data: S.data, state: st, highlightId: d.id })}</div>`);
  $("#view").innerHTML = `
    <div class="live-top"><a class="livex" data-nav href="?" aria-label="Zur Übersicht">${icon("back")}</a><span>${ctx}</span></div>
    <div class="live-grid"><div class="live-main">
    <h1 class="live-title">${esc(label(d))}</h1><p class="live-sub">${esc(d.location)}</p>
    ${flashHtml()}
    ${ask ? `<div class="askcard"><b>Bist du noch da?</b><span>Sonst wirst du in <span class="num">${clock("pres", d.id)}</span> abgemeldet.</span>${btn("here", d.id, "Ja, bin noch da", true)}</div>` : ""}
    <div class="livecount" role="img" aria-label="${s.completedSets} von ${s.plannedSets} Sätzen erledigt"><span class="num">${s.completedSets}<small>/${s.plannedSets}</small></span><span>Sätze erledigt</span></div>
    ${setSegments(s.completedSets, s.plannedSets, "live")}
    <div class="livestats"><div><b class="num">${clock("since", d.id)}</b><span>${s.completedSets ? "seit letztem Satz" : "seit Start"}</span></div><div><b class="num">${clock("free", d.id)}</b><span>bis frei (Schätzung)</span></div></div>
    ${btn("set", d.id, `${icon("check")}Satz ${s.completedSets + 1} geschafft`, true).replace('class="button primary"', 'class="livebtn"')}
    <button type="button" class="liveend" data-action="finish" data-ref="${esc(d.id)}">Training beenden, Gerät freigeben</button>
    ${nextHtml(st, w, d, s)}
    <p class="live-hint">Sätze und Pausen in deinem Tempo. Hake jeden Satz direkt danach ab.<span class="desk-inline"> Am Rechner geht das auch mit der Leertaste.</span></p>
    </div><aside class="live-side desk-only" aria-label="Plan und Grundriss">${side}</aside></div>`;
  document.title = `Training ${label(d)} · Geräteblick`;
}
