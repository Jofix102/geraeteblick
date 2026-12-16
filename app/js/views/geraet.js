// Ansicht „Gerät“ (auch Ziel der QR-Codes): Status und Handlung zuerst, Bild klein, Weg auf der Karte.
// Handy: untereinander. Rechner (ab 900 px): links Handlung und Warteschlange, rechts der Grundriss.
import { S, $ } from "../state.js?v=2.1.0";
import { esc } from "../ui/format.js?v=2.1.0";
import { icon } from "../ui/icons.js?v=2.1.0";
import { mapSvg } from "../ui/map.js?v=2.1.0";
import { whereIs, isCompletelyFree, freeDeviceOfType, isSim, etaMs, joinWaitMs } from "../queue-logic.js?v=2.1.0";
import {
  devById, label, an, anType, typeName, devicesOf, types, queueCount, clock, link, btn, toPrimary, toSmall, badge,
  media, titleBar, section, flashHtml, typeAction, setSegments
} from "../ui/parts.js?v=2.1.0";

function queueHtml(st, type) {
  const q = st.queues[type] || [];
  if (!q.length) return section(`Warteschlange ${esc(typeName(type))}`, `<p class="empty">Niemand wartet. Wer sich jetzt anstellt, ist als Nächstes dran.</p>`);
  const many = devicesOf(type).length > 1;
  return section(`Warteschlange ${esc(typeName(type))}`, `<ol class="queue">${q.map((p, i) => `<li${p.id === S.me.id ? ' class="me-entry"' : ""}><span class="qpos num">${i + 1}</span><span class="qwho">${p.id === S.me.id ? "Du" : esc(p.name)}</span><span class="qsets">${p.sets} Sätze</span><span class="qeta num">${clock("eta", type, ` data-pos="${i + 1}"`)}</span></li>`).join("")}</ol>
    ${many ? `<p class="footnote">Eine gemeinsame Schlange für alle ${devicesOf(type).length} Geräte. Du bekommst das erste, das frei wird.</p>` : ""}`);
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
  const r = S.data.rules, now = Date.now();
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
  const s = st.devices[d.id], r = S.data.rules;
  if (s.reservedFor?.id === S.me.id)
    return `<p><b>Für dich reserviert.</b> Noch <span class="num">${clock("res", d.id)}</span>, um deine Ankunft zu bestätigen.</p>
      ${btn("start", d.id, "Ich bin da, Training starten", true, "?ansicht=training", false)} ${btn("finish", d.id, "Platz freigeben")}`;
  if (isCompletelyFree(st, d.id)) {
    if (w.training) return `<p>Du trainierst gerade ${an(w.training)} ${link(w.training)}. Beende dort zuerst dein Training.</p>`;
    if (w.queued) return `<p>Das Gerät ist frei. Du stehst ${anType(w.queued.type)} ${esc(typeName(w.queued.type))} an (Nr. ${w.queued.position}, dran in ${clock("eta", w.queued.type, ` data-pos="${w.queued.position}"`)}).</p>
      ${btn("reserve-keep", d.id, "Hier überbrücken, Platz behalten", true)}${btn("reserve", d.id, "Platz aufgeben und dieses Gerät nehmen")}`;
    return `<p class="lede">Das Gerät ist frei. Nimm es, dann ist es ${r.directReservationMinutes} Min. für dich reserviert.</p>${btn("reserve", d.id, "Dieses Gerät nehmen", true)}`;
  }
  const action = typeAction(st, w, d.type);
  if (w.queued?.type === d.type) return `<p class="bigline"><span class="num big">${clock("etanum", d.type, ` data-pos="${w.queued.position}"`)}</span><span class="unit">Min. bis du dran bist · Platz ${w.queued.position}</span></p>
    <p class="meta">Du wirst gerufen, sobald ${devicesOf(d.type).length > 1 ? "eines der Geräte" : "das Gerät"} für dich frei ist.</p>
    <button type="button" class="button" data-action="leave" data-ref="${esc(d.type)}">Warteschlange verlassen</button>`;
  if (action.startsWith("<b>")) return `<p>${action}</p>`;
  if (!action) return w.training
    ? `<p>Du trainierst gerade ${an(w.training)} ${link(w.training)}. Anstellen geht erst nach mehr als ${r.nextQueueAfterPercentSets} % deiner Sätze.</p>`
    : "";
  const many = devicesOf(d.type).length > 1, sib = freeDeviceOfType(st, d.type);
  if (sib && sib !== d.id && !w.queued) return `<p class="lede">Dieses Gerät ist belegt, aber ${link(sib)} ist frei.</p>${toPrimary(btn("reserve", sib, `${esc(label(devById(sib)))} nehmen`))}`;
  return `<p class="bigline wait"><span class="num big">${clock("joinnum", d.type)}</span><span class="unit">Min. Wartezeit, wenn du dich jetzt anstellst</span></p>
    ${many ? `<p class="meta">Du bekommst das erste freie Gerät vom Typ ${esc(typeName(d.type))}.</p>` : ""}
    ${toPrimary(action)}`;
}

function simHtml(d, s) {
  const sim = (s.status === "occupied" && isSim(s.occupiedBy)) ? `${esc(s.occupiedBy.name)} sofort fertig`
    : (s.status === "reserved" && isSim(s.reservedFor)) ? `${esc(s.reservedFor.name)} startet sofort` : "";
  return sim ? `<p class="simctl"><span>Simulation</span>${toSmall(btn("sim", d.id, sim))}</p>` : "";
}

export function renderDevice(id) {
  const d = devById(id);
  if (!d) {
    $("#view").innerHTML = titleBar("Gerät nicht gefunden") + `<div class="error-box" role="alert">
      <p>Der Code „${esc(id)}“ gehört zu keinem Gerät in diesem Studio. Vielleicht ist der QR-Code veraltet oder beschädigt.</p>
      <a class="button primary" data-nav href="?ansicht=geraete">Zu den Geräten</a></div>`;
    document.title = "Gerät nicht gefunden · Geräteblick";
    return;
  }
  const st = S.store.getState(), w = whereIs(st, S.me.id), s = st.devices[d.id];
  if (s.occupiedBy?.id === S.me.id) return S.navigate("?ansicht=training");
  const q = queueCount(st, d.type);
  const others = devicesOf(d.type).filter((x) => x.id !== d.id);
  $("#view").innerHTML = `
    <nav class="crumb"><a data-nav href="?gruppe=${encodeURIComponent(d.muscleGroup)}">${icon("back")}${esc(d.muscleGroup)}</a></nav>
    <header class="devhead"><div class="dh-tx"><h1>${esc(label(d))}</h1><p class="sub">${esc(d.exercise)} · ${esc(d.muscleGroup)}</p>
      <p class="statusline">${badge(s.status)}${q ? `<span class="meta">${q} ${q === 1 ? "wartet" : "warten"}</span>` : ""}</p>${progressHtml(d, s)}</div>${media(d.type, "devpic")}</header>
    ${flashHtml()}
    <div class="device-grid"><div class="col-left">
      <section class="panel actions" aria-label="Was möchtest du tun?">${deviceActionsHtml(st, w, d)}</section>
      ${alternativesHtml(st, w, d.type)}
      ${queueHtml(st, d.type)}
      ${others.length ? section("Gleiches Gerät", `<ul class="rows">${others.map((o) => `<li class="row"><a class="row-main" data-nav href="?geraet=${encodeURIComponent(o.id)}"><span class="row-tx"><b>${esc(label(o))}</b></span>${badge(st.devices[o.id].status)}<span class="chev" aria-hidden="true">${icon("chev")}</span></a></li>`).join("")}</ul>`) : ""}
    </div><div class="col-right">${section("Wo steht es?", `<div class="mapbox">${mapSvg({ data: S.data, state: st, highlightId: d.id })}<p class="where">${icon("pin")}<span>${esc(d.location)}</span></p></div>`)}</div></div>
    ${simHtml(d, s)}`;
  document.title = `${label(d)} · Geräteblick`;
}
