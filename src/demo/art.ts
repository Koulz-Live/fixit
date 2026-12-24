// Simple drawings that stand in for photos and mockups in demo mode. No stock photo of a real home, no image model.

const doorColours: Record<string, [string, string]> = { white: ["#f4f3ef", "#dcd9d1"], grey: ["#b9bdbd", "#9da2a2"], charcoal: ["#4b4f52", "#3a3d40"], oak: ["#d2ac79", "#b98f5b"], pine: ["#e3bf8a", "#cda468"], sage: ["#9fae93", "#84957a"] };
const topColours: Record<string, string> = { laminate_oak: "#b98a55", laminate_stone: "#e4e1da", quartz_white: "#f7f6f2", solid_wood: "#94632f" };
const fabrics: Record<string, string> = { navy_wool: "#26324f", charcoal_wool: "#45484d", light_grey: "#b3b7ba", black: "#1d1d1f", beige_linen: "#d8c6a4", brown_check: "#7a5a3c" };

const svg = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" font-family="Arial,sans-serif">${body}<g><rect x="684" y="590" width="196" height="32" rx="16" fill="#fff" fill-opacity=".88"/><text x="782" y="612" text-anchor="middle" font-size="16" font-weight="700" fill="#8a3a18">Sample drawing</text></g></svg>`)}`;
const room = (wall: string, floor: string) => `<defs><linearGradient id="w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity=".06"/></linearGradient></defs><rect width="960" height="640" fill="${wall}"/><rect width="960" height="640" fill="url(#w)"/><rect y="540" width="960" height="100" fill="${floor}"/><path d="M0 540h960" stroke="#0002" stroke-width="3"/>`;
const windowShape = `<rect x="400" y="90" width="170" height="170" rx="4" fill="#dcebf0" stroke="#fff" stroke-width="12"/><path d="M485 90v170M400 175h170" stroke="#fff" stroke-width="6"/>`;

function kitchen(door: string, top: string, handle: string, damaged = false) {
  const [face, edge] = doorColours[door] ?? doorColours.white, counter = topColours[top] ?? topColours.laminate_oak, metal = handle === "bar_black" ? "#1f1f1f" : "#a9adb0";
  const pull = (x: number, y: number, w: number) => handle === "handleless" ? `<rect x="${x}" y="${y}" width="${w}" height="5" fill="${edge}"/>` : handle === "knob" ? `<circle cx="${x + w / 2}" cy="${y + 14}" r="6" fill="${metal}"/>` : `<rect x="${x + w / 2 - 26}" y="${y + 10}" width="52" height="6" rx="3" fill="${metal}"/>`;
  const unit = (x: number, y: number, w: number, h: number, turn = 0) => `<g${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ""}><rect x="${x + 3}" y="${y}" width="${w - 6}" height="${h}" rx="3" fill="${face}" stroke="${edge}" stroke-width="2"/><rect x="${x + 14}" y="${y + 12}" width="${w - 28}" height="${h - 24}" rx="2" fill="none" stroke="${edge}" stroke-opacity=".5"/>${pull(x, y, w)}</g>`;
  const base = [90, 220, 350, 480].map((x, i) => unit(x, 398, 130, 130, damaged && i === 1 ? 4 : 0)).join("");
  const oven = `<rect x="613" y="398" width="134" height="130" rx="3" fill="#2a2c2e"/><rect x="628" y="430" width="104" height="70" rx="4" fill="#4a4f53"/><rect x="628" y="410" width="104" height="8" rx="4" fill="#8d9194"/>`;
  const wallUnits = [90, 220].map((x) => unit(x, 120, 130, 130)).join("") + unit(747, 120, 130, 130);
  return `${wallUnits}${windowShape}<rect x="613" y="140" width="134" height="60" fill="#c9cccd"/><rect x="650" y="90" width="60" height="52" fill="#d7d9da"/>
  <rect x="80" y="262" width="800" height="110" fill="#fff" fill-opacity=".5"/>${[0, 1, 2].map((r) => `<path d="M80 ${290 + r * 28}h800" stroke="#0001" stroke-width="2"/>`).join("")}
  ${base}${oven}${unit(747, 398, 130, 130)}<rect x="90" y="528" width="787" height="14" fill="#6d6a66"/><rect x="80" y="376" width="807" height="22" rx="3" fill="${counter}"/><path d="M80 396h807" stroke="#0002" stroke-width="3"/>
  <rect x="430" y="368" width="110" height="9" rx="4" fill="#9ea3a6"/><path d="M485 368v-46q0-14 14-14h14v14" fill="none" stroke="#8d9296" stroke-width="8" stroke-linecap="round"/><rect x="140" y="336" width="22" height="40" rx="4" fill="#c9683f"/><path d="M151 336q-18-30-6-48M151 336q16-26 8-46" stroke="#6f8a56" stroke-width="6" fill="none" stroke-linecap="round"/>`;
}

const bareRoom = `${room("#e9e3d9", "#c7b59d")}${windowShape}<path d="M90 398h787" stroke="#b9ac98" stroke-width="3" stroke-dasharray="10 8"/><rect x="470" y="452" width="14" height="40" fill="#b7bcc0"/><rect x="500" y="452" width="14" height="40" fill="#c5713f"/><rect x="640" y="440" width="44" height="28" rx="3" fill="#fff" stroke="#bbb" stroke-width="2"/><text x="480" y="368" text-anchor="middle" font-size="22" fill="#8a7d69">Wall for the new kitchen</text>`;
const boxes = [[110, 430, 170, 110], [130, 330, 150, 100], [300, 400, 130, 140], [450, 460, 220, 80], [690, 380, 150, 160]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c99b67" stroke="#a87b49" stroke-width="3"/><path d="M${x + w / 2} ${y}v${h}" stroke="#e9d3b2" stroke-width="12"/>`).join("");

export function drawing(path: string): string | null {
  const [, kind, a, b, c] = path.split("/");
  if (kind === "room") return svg(a === "repair" ? `${room("#e9e3d9", "#c7b59d")}${kitchen("oak", "laminate_stone", "knob", true)}<circle cx="290" cy="470" r="86" fill="none" stroke="#b4401d" stroke-width="7" stroke-dasharray="16 10"/>` : a === "units_bought" ? `${room("#e9e3d9", "#c7b59d")}${windowShape}${boxes}` : bareRoom);
  if (kind === "mockup" && a === "suit") {
    const cloth = fabrics[b] ?? fabrics.navy_wool;
    return svg(`${room("#ece6dc", "#cdbda6")}<path d="M480 90l-70 26-120 50-40 360h460l-40-360-120-50z" fill="${cloth}"/><path d="M430 108l50 210 50-210-50-22z" fill="#fbfaf7"/><path d="M480 130l-16 26 10 150h12l10-150z" fill="#7d2f22"/><path d="M410 116l-34 110 104 122 104-122-34-110-70 200z" fill="${cloth}" stroke="#fff" stroke-opacity=".28" stroke-width="3"/><path d="M480 348v178" stroke="#fff" stroke-opacity=".3" stroke-width="3"/><circle cx="494" cy="390" r="7" fill="#fff" fill-opacity=".5"/><circle cx="494" cy="440" r="7" fill="#fff" fill-opacity=".5"/><path d="M560 270h60l-6 22h-50z" fill="#fff" fill-opacity=".75"/>`);
  }
  if (kind === "mockup") return svg(`${room("#f1ede5", "#cdb795")}${kitchen(a, b, c)}`);
  return null;
}
