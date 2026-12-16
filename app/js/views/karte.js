// Ansicht „Karte“: Grundriss groß, daneben (Rechner) bzw. darunter (Handy) alle Geräte nach Bereich.
import { S, $ } from "../state.js?v=2.1.0";
import { esc } from "../ui/format.js?v=2.1.0";
import { statusText } from "../ui/map.js?v=2.1.0";
import { whereIs } from "../queue-logic.js?v=2.1.0";
import { groupsList, label, STATUS, titleBar, section, mapCard } from "../ui/parts.js?v=2.1.0";

export function renderMap() {
  const st = S.store.getState(), w = whereIs(st, S.me.id);
  const mine = w.reserved || w.training || null;
  const n = (k) => S.data.devices.filter((d) => st.devices[d.id].status === k).length;
  const list = groupsList().map((g) => `<li><span class="mz">${esc(g)}</span><span class="mdevs">${S.data.devices.filter((d) => d.muscleGroup === g).map((d) =>
    `<a class="mdev ${STATUS[st.devices[d.id].status][0]}" data-nav href="?geraet=${encodeURIComponent(d.id)}"><i class="mk" aria-hidden="true"></i>${esc(label(d))}<span class="sr"> (${statusText(st.devices[d.id])})</span></a>`).join("")}</span></li>`).join("");
  $("#view").innerHTML = titleBar("Karte", `<span class="num">${n("free")}</span> frei · <span class="num">${n("occupied")}</span> belegt · <span class="num">${n("reserved")}</span> reserviert`)
    + `<div class="mapwide"><div class="mw-map">${mapCard(st, mine, false)}</div><div class="mw-list">${section("Alle Geräte nach Bereich", `<ul class="mlist">${list}</ul>`)}</div></div>`;
  document.title = "Karte · Geräteblick";
}
