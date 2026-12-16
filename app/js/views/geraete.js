// Ansicht „Geräte“: ein Filter nach Muskelgruppe.
// Handy: Liste je Gruppe (antippen → Gerät). Rechner: Tabelle mit allen Spalten und Knopf direkt in der Zeile.
import { S, $ } from "../state.js?v=2.1.0";
import { esc } from "../ui/format.js?v=2.1.0";
import { icon } from "../ui/icons.js?v=2.1.0";
import { whereIs } from "../queue-logic.js?v=2.1.0";
import {
  groupsList, typesOfGroup, typeName, devicesOf, queueCount, media, titleBar, section, flashHtml,
  typeStatus, typeSub, typeTarget, typeAction, toSmall
} from "../ui/parts.js?v=2.1.0";

export function renderDevices(filter) {
  if (filter && !groupsList().includes(filter)) return S.navigate("?ansicht=geraete");
  const st = S.store.getState(), w = whereIs(st, S.me.id);
  // v2.1: keine Zahl mehr an den Filtern („Rücken 0“ war missverständlich).
  const chips = [`<a class="chip${filter ? "" : " on"}" data-nav href="?ansicht=geraete"${filter ? "" : ' aria-current="true"'}>Alle</a>`].concat(groupsList().map((g) =>
    `<a class="chip${g === filter ? " on" : ""}" data-nav href="?gruppe=${encodeURIComponent(g)}"${g === filter ? ' aria-current="true"' : ""}>${esc(g)}</a>`)).join("");
  const shown = filter ? [filter] : groupsList();

  const list = shown.map((g) => section(esc(g), `<ul class="rows">${typesOfGroup(g).map((t) =>
    `<li class="row"><a class="row-main" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, t))}">${media(t, "thumb")}
      <span class="row-tx"><b>${esc(typeName(t))}</b><span>${typeSub(st, t)}</span></span>${typeStatus(st, t)}<span class="chev" aria-hidden="true">${icon("chev")}</span></a></li>`).join("")}</ul>`)).join("");

  const rows = shown.map((g) => `<tbody><tr class="tgroup"><th colspan="6" scope="colgroup">${esc(g)}</th></tr>${typesOfGroup(g).map((t) => {
    const devs = devicesOf(t), free = devs.filter((d) => st.devices[d.id].status === "free").length, q = queueCount(st, t);
    const act = typeAction(st, w, t);
    return `<tr><th scope="row"><a class="tname" data-nav href="?geraet=${encodeURIComponent(typeTarget(st, t))}">${media(t, "thumb")}<b>${esc(typeName(t))}</b></a></th>
      <td>${esc(devs[0].exercise)}</td><td class="num">${free}/${devs.length}</td><td class="num">${q || "–"}</td><td>${typeStatus(st, t)}</td>
      <td class="tact">${act.startsWith("<b>") ? `<span class="tnote">${act.replace(/<\/?b>/g, "")}</span>` : act ? toSmall(act) : ""}</td></tr>`;
  }).join("")}</tbody>`).join("");
  const table = `<table class="devtable"><caption class="sr">Alle Geräte mit Status und Wartezeit</caption>
    <thead><tr><th scope="col">Gerät</th><th scope="col">Übung</th><th scope="col">Frei</th><th scope="col">Wartend</th><th scope="col">Status</th><th scope="col"><span class="sr">Aktion</span></th></tr></thead>${rows}</table>`;

  $("#view").innerHTML = titleBar("Geräte") + flashHtml() + `<nav class="chips" aria-label="Nach Muskelgruppe filtern">${chips}</nav>
    <div class="devlist mob-only">${list}</div><div class="desk-table">${table}</div>`;
  document.title = "Geräte · Geräteblick";
}
