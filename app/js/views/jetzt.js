// Ansicht „Jetzt“: oben der eigene Stand, darunter was frei ist, dann der Plan.
// Handy: alles untereinander. Rechner (ab 1000 px): rechts zusätzlich der Grundriss.
import { S, $, plan, planName } from "../state.js?v=2.1.0";
import { esc, approx } from "../ui/format.js?v=2.1.0";
import { icon } from "../ui/icons.js?v=2.1.0";
import { whereIs, freeDeviceOfType, joinWaitMs } from "../queue-logic.js?v=2.1.0";
import {
  devById, label, an, anType, zum, typeName, devicesOf, types, queueCount, clock, btn, media, titleBar, section, flashHtml,
  typeAction, typeTarget, freeCount, setSegments, mapCard, planAction, planCards, planSection, toSmall
} from "../ui/parts.js?v=2.1.0";

function panel(context, title, big, meta, extra, actions, cls = "") {
  return `<section class="panel ${cls}" aria-label="${esc(context)}"><h2>${title}</h2>
    ${big ? `<p class="bigline">${big}</p>` : ""}${meta ? `<p class="meta">${meta}</p>` : ""}${extra || ""}
    ${actions ? `<div class="panel-act">${actions}</div>` : ""}</section>`;
}

function nowPanel(st, w) {
  if (w.training) {
    const d = devById(w.training), s = st.devices[d.id];
    return panel("Dein Training", `Du trainierst ${an(d.id)} ${esc(label(d))}`, `<span class="num big">${s.completedSets}/${s.plannedSets}</span><span class="unit">Sätze</span>`,
      `seit dem ${s.completedSets ? "letzten Satz" : "Start"} <span class="num">${clock("since", d.id)}</span>`, setSegments(s.completedSets, s.plannedSets),
      `<a class="button primary" data-nav href="?ansicht=training">Training öffnen</a>`, "active");
  }
  if (w.reserved) {
    const d = devById(w.reserved);
    return panel("Deine Reservierung", `Geh ${zum(d.name)} ${esc(label(d))}`, `<span class="num big">${clock("res", d.id)}</span><span class="unit">zum Bestätigen</span>`,
      esc(d.location), "", `${btn("start", d.id, "Ich bin da", true, "?ansicht=training", false)}<button type="button" class="button" data-showturn>${icon("route")}Weg zeigen</button>`, "active");
  }
  if (w.queued) {
    const t = w.queued.type, n = queueCount(st, t);
    return panel("Deine Warteschlange", `Du wartest ${anType(t)} ${esc(typeName(t))}`, `<span class="num big">${clock("etanum", t, ` data-pos="${w.queued.position}"`)}</span><span class="unit">Min. bis du dran bist</span>`,
      `Platz ${w.queued.position} von ${n} · ${devicesOf(t).length > 1 ? `${devicesOf(t).length} Geräte, gemeinsame Schlange` : "1 Gerät"}`, "",
      `<a class="button primary" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, t))}">${icon("route")}Wo steht es?</a><button type="button" class="button" data-action="leave" data-ref="${esc(t)}">Verlassen</button>`, "active");
  }
  const items = plan(), next = items.find((p) => !p.done);
  if (next) {
    const free = !!freeDeviceOfType(st, next.type), idx = items.indexOf(next) + 1;
    return panel("Nächste Übung", `Als Nächstes: ${esc(typeName(next.type))}`,
      free ? `<span class="big word free">frei</span>` : `<span class="num big">${clock("joinnum", next.type)}</span><span class="unit">Min. Wartezeit</span>`,
      `${next.sets} Sätze · Übung ${idx} von ${items.length} im ${esc(planName())}`, "", planAction(st, w, next));
  }
  if (items.length) return panel(esc(planName()), "Plan geschafft", "", "Alle Übungen sind erledigt.", "", `<button type="button" class="button" data-plan="redo">Nochmal von vorn</button>`);
  return "";
}

function freeNowHtml(st, w) {
  const freeTypes = types().filter((t) => freeDeviceOfType(st, t));
  if (!freeTypes.length) {
    const best = types().map((t) => ({ t, ms: joinWaitMs(st, t, S.data.rules, Date.now()) })).sort((a, b) => a.ms - b.ms)[0];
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

export function renderNow() {
  const st = S.store.getState(), w = whereIs(st, S.me.id);
  const mine = w.reserved || w.training || null;
  const free = S.data.devices.filter((d) => st.devices[d.id].status === "free").length;
  let main = titleBar("Jetzt", `<span class="num">${free}</span> von ${S.data.devices.length} Geräten sind gerade frei.`) + flashHtml() + nowPanel(st, w) + freeNowHtml(st, w);
  if (plan().length) main += planSection(st, w);
  else main += section("Plan wählen", `<div class="plan-choice">${planCards()}</div>`);
  const side = mapCard(st, mine);
  $("#view").innerHTML = `<div class="split"><div class="split-a">${main}</div><aside class="split-b desk-only" aria-label="Grundriss">${side}</aside></div>`;
  document.title = "Jetzt · Geräteblick";
}

export function renderPlanEditor() {
  $("#plan").innerHTML = `<h2>Plan wählen</h2>
    <p class="meta">Der Fortschritt des aktuellen Plans wird zurückgesetzt.</p>
    <div class="plan-choice">${planCards()}</div>
    <div class="actions"><button type="button" class="button ghost" data-plan="clear">Ohne Plan trainieren</button><button type="button" class="button ghost" data-plan="close">Abbrechen</button></div>`;
}
