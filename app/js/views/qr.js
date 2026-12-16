// Ansicht „QR-Codes“: ein Code je Gerät zum Ausdrucken (nur über „Mehr zum Prototyp“ erreichbar).
import { S, $ } from "../state.js?v=2.1.0";
import { esc } from "../ui/format.js?v=2.1.0";
import { label, titleBar } from "../ui/parts.js?v=2.1.0";

const baseUrl = () => S.data.meta.publicBaseUrl || (location.origin + location.pathname);

function qrDataUrl(text) {
  if (typeof window.qrcode !== "function") return "";
  const qr = window.qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createDataURL(4, 2);
}

export function renderQr() {
  $("#view").innerHTML = titleBar("QR-Codes", "Im echten Studio klebt an jedem Gerät ein Code. Scannen öffnet direkt dieses Gerät.") + `
    <ul class="qr-grid">${S.data.devices.map((d) => {
      const url = `${baseUrl()}?geraet=${encodeURIComponent(d.id)}`;
      return `<li class="qr-card"><img alt="QR-Code für ${esc(label(d))}" src="${qrDataUrl(url)}" width="160" height="160">
        <b>${esc(label(d))}</b><a data-nav href="?geraet=${encodeURIComponent(d.id)}">?geraet=${esc(d.id)}</a></li>`;
    }).join("")}</ul>
    <p class="footnote">Die Codes zeigen auf die feste Adresse aus <code>publicBaseUrl</code> in devices.json und lassen sich ausdrucken. Sie bleiben dunkel auf hell, damit Scanner sie lesen.</p>`;
  document.title = "QR-Codes · Geräteblick";
}
