// The Fixit kitchen drawing: a small 3D line-drawing engine for a 2D canvas, written for this app.
// It holds no images and needs no library. One scene goes from floor plan to finished room: every part
// has a number from 0 to 1, so a page can tie it to scrolling, to a clock or to what someone picks in a form.
// Measurements are in metres: x runs along the wall, y is up, z comes out of the wall towards the viewer.

type RGB = [number, number, number];
type P3 = [number, number, number];
type P2 = { x: number; y: number; d: number };

export type Finish = { door: string; top: string; handle: string };
export type Module = "tall" | "drawers" | "sink" | "doors" | "oven";
/** `frame` is the height kept in view, in metres; `wide` the width, which follows from the height unless given. */
export type Camera = { yaw: number; pitch: number; frame: number; wide?: number; fov: number; x: number; y: number; z: number };

export type Scene = {
  cam: Camera;
  /** Units along the wall, left to right, each 60 cm wide. */
  modules: Module[];
  /** Room width and depth in metres. */
  width: number; depth: number;
  finish: Finish;
  /** While a new finish washes over the old one, left to right. */
  from?: Finish; wash: number;
  measure: number;   // the dimension line along the room
  dims: number;      // keeps the dimension line on the finished drawing
  plan: number;      // unit outlines drawn on the floor
  walls: number;     // walls grow from the plan
  units: number;     // base units grow from their outlines
  tops: number;      // worktop slides on, then sink, hob and tap
  uppers: number;    // wall units come in and hang
  island: number;
  colour: number;    // paper and ink turn into the chosen finish, left to right
  life: number;      // pendants, kettle, bowl, plant
  drawers: [number, number, number]; // three drawers, one per quote
  level: number;     // spirit level: 0 tilted, 1 bubble centred
  levelShow: number;
  hour: number;      // 6 to 22, moves the light
  light: number;     // how strongly the light of that hour shows
  showWindow: boolean;
  time: number;      // seconds, only for the kettle's steam
};

export const doorNames: Record<string, string> = { white: "White matt", grey: "Grey matt", charcoal: "Charcoal", oak: "Oak woodgrain", pine: "Natural pine", sage: "Sage green" };
export const topNames: Record<string, string> = { laminate_oak: "Oak look", laminate_stone: "White stone look", quartz_white: "White quartz", solid_wood: "Solid wood" };
export const doorColours: Record<string, string> = { white: "#f3f0e9", grey: "#b7bbb8", charcoal: "#4d5153", oak: "#cfa873", pine: "#dfbb86", sage: "#93a487" };
export const topColours: Record<string, string> = { laminate_oak: "#c59a63", laminate_stone: "#e9e6df", quartz_white: "#f6f4ef", solid_wood: "#a87445" };
const handleColours: Record<string, string> = { bar_steel: "#8f9494", bar_black: "#232323", knob: "#8a6a43", handleless: "#000000" };

const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const INK = rgb("#2a251f"), PAPER = rgb("#fbf8f2"), OLIVE = rgb("#46553a"), TAN = rgb("#9c6b43");
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const ease = (t: number) => { const v = clamp(t); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
/** Settles with one small overshoot, like a unit being nudged into place. */
export const settle = (t: number) => { const v = clamp(t); return v === 1 ? 1 : 1 - Math.pow(2, -9 * v) * Math.cos(v * 9); };
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c: RGB, f: number): RGB => f <= 1 ? [c[0] * f, c[1] * f, c[2] * f] : mix(c, [255, 255, 255], f - 1);
const css = (c: RGB, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

export const modulesFor = (count: number): Module[] => {
  const n = clamp(Math.round(count), 1, 16);
  if (n === 1) return ["doors"];
  if (n === 2) return ["sink", "drawers"];
  if (n === 3) return ["sink", "drawers", "oven"];
  const pattern: Module[] = ["drawers", "sink", "doors", "oven", "drawers", "doors", "doors", "drawers", "doors", "doors", "drawers", "doors", "doors", "drawers", "doors"];
  return n >= 6 ? ["tall", ...pattern.slice(0, n - 1)] : pattern.slice(0, n);
};

export const defaultScene = (): Scene => ({
  cam: { yaw: -0.42, pitch: 0.36, frame: 4.3, fov: 0.6, x: 2.1, y: 1.0, z: 1.2 },
  modules: ["tall", "drawers", "sink", "drawers", "oven", "drawers", "doors"], width: 4.2, depth: 3.5,
  finish: { door: "sage", top: "laminate_oak", handle: "knob" }, wash: 1,
  measure: 1, dims: 0, plan: 1, walls: 1, units: 1, tops: 1, uppers: 1, island: 1, colour: 1, life: 1, drawers: [0, 0, 0], level: 1, levelShow: 0,
  hour: 10, light: 1, showWindow: true, time: 0,
});

const U = 0.6, BASE = 0.86, TOP = 0.9, DEPTH = 0.58, ROOM = 2.55, UP0 = 1.46, UP1 = 2.14, UPD = 0.34;

type Ctx = CanvasRenderingContext2D;

/** `layer` is a spare canvas of the same size, used to lay light over the drawing without touching the page behind it. */
export function drawKitchen(ctx: Ctx, w: number, h: number, s: Scene, layer?: Ctx) {
  ctx.clearRect(0, 0, w, h);
  if (w < 2 || h < 2) return;
  const { cam } = s;
  // Fit the framed height, and on narrow screens the framed width too.
  const frame = Math.max(cam.frame, ((cam.wide ?? cam.frame * (w < h * 0.95 ? 1.24 : 1.42)) * h) / w);
  const dist = frame / 2 / Math.tan(cam.fov / 2), px = h / 2 / Math.tan(cam.fov / 2);
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const eye: P3 = [cam.x + sy * cp * dist, cam.y + sp * dist, cam.z + cy * cp * dist];
  const view = ([x, y, z]: P3): P3 => {
    const a = x - eye[0], b = y - eye[1], c = z - eye[2];
    return [a * cy - c * sy, -a * sy * sp + b * cp - c * cy * sp, -(a * sy * cp + b * sp + c * cy * cp)];
  };
  const toScreen = (v: P3): P2 => ({ x: w / 2 + (v[0] / v[2]) * px, y: h / 2 - (v[1] / v[2]) * px, d: v[2] });
  const at = (p: P3): P2 => { const v = view(p); v[2] = Math.max(v[2], 0.05); return toScreen(v); };
  const line = clamp(h / 620, 0.62, 1.5); // line weight follows the size of the drawing

  const clip = (points: P3[]): P2[] => {
    const v = points.map(view), out: P3[] = [], near = 0.1;
    for (let i = 0; i < v.length; i += 1) {
      const a = v[i], b = v[(i + 1) % v.length];
      if (a[2] >= near) out.push(a);
      if ((a[2] >= near) !== (b[2] >= near)) { const t = (near - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), near]); }
    }
    return out.map(toScreen);
  };
  const path = (pts: P2[], close = true) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); if (close) ctx.closePath(); };

  const poly = (points: P3[], fill: RGB | null, alpha = 1, ink = 0.75, lw = 1) => {
    const pts = clip(points);
    if (pts.length < 3) return;
    path(pts);
    if (fill) { ctx.fillStyle = css(fill, alpha); ctx.fill(); }
    if (ink > 0) { ctx.strokeStyle = css(INK, ink * alpha); ctx.lineWidth = lw * line; ctx.stroke(); }
  };
  const seg = (a: P3, b: P3, colour: RGB = INK, alpha = 0.7, lw = 1, amount = 1) => {
    if (amount <= 0) return;
    const p = at(a), q = at([lerp(a[0], b[0], amount), lerp(a[1], b[1], amount), lerp(a[2], b[2], amount)]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.strokeStyle = css(colour, alpha); ctx.lineWidth = lw * line; ctx.stroke();
  };
  /** A box, drawn as only the faces the viewer can see. */
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: RGB, alpha = 1, ink = 0.7, topColour?: RGB) => {
    if (y1 - y0 < 0.001 || alpha <= 0) return;
    if (eye[0] < x0) poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], shade(c, 0.93), alpha, ink);
    if (eye[0] > x1) poly([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], shade(c, 0.82), alpha, ink);
    if (eye[1] < y0) poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], shade(c, 0.66), alpha, ink);
    if (eye[1] > y1) poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], topColour ?? shade(c, 1.12), alpha, ink);
    if (eye[2] > z1) poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c, alpha, ink);
  };
  /** Something turned on a lathe: bowls, pots, lamp shades. Rings run bottom to top. */
  const lathe = (x: number, z: number, rings: [number, number][], c: RGB, alpha = 1, inside?: RGB) => {
    const r = rings.map(([rad, y]) => { const v = view([x, y, z]); const p = toScreen(v); const k = px / v[2]; const down = Math.abs(eye[1] - y) / Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z); return { x: p.x, y: p.y, rx: rad * k, ry: rad * k * down }; });
    const low = r[0], high = r[r.length - 1];
    ctx.beginPath(); ctx.ellipse(low.x, low.y, Math.max(low.rx, 0.1), Math.max(low.ry, 0.1), 0, 0, Math.PI * 2); ctx.fillStyle = css(shade(c, 0.9), alpha); ctx.fill();
    ctx.beginPath(); r.forEach((q, i) => i ? ctx.lineTo(q.x - q.rx, q.y) : ctx.moveTo(q.x - q.rx, q.y)); [...r].reverse().forEach((q) => ctx.lineTo(q.x + q.rx, q.y)); ctx.closePath();
    const g = ctx.createLinearGradient(low.x - Math.max(low.rx, high.rx), 0, low.x + Math.max(low.rx, high.rx), 0);
    g.addColorStop(0, css(shade(c, 1.1), alpha)); g.addColorStop(1, css(shade(c, 0.76), alpha)); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = css(INK, 0.6 * alpha); ctx.lineWidth = 0.9 * line; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(high.x, high.y, Math.max(high.rx, 0.1), Math.max(high.ry, 0.1), 0, 0, Math.PI * 2);
    if (eye[1] > rings[rings.length - 1][1]) { ctx.fillStyle = css(inside ?? shade(c, 1.15), alpha); ctx.fill(); }
    ctx.stroke();
  };

  const W = s.width, D = s.depth, run = s.modules.length * U, x0 = Math.max(0, (W - run) / 2);
  const coloured = (x: number) => ease(clamp(s.colour * 1.7 - (x / W) * 0.7));
  const tone = (c: RGB, x: number) => mix(PAPER, c, coloured(x));
  const washed = (x: number) => s.from ? ease(clamp(s.wash * 1.7 - (x / W) * 0.7)) : 1;
  const doorOf = (f: Finish) => rgb(doorColours[f.door] ?? doorColours.white), topOf = (f: Finish) => rgb(topColours[f.top] ?? topColours.laminate_oak);
  const doorAt = (x: number) => tone(s.from ? mix(doorOf(s.from), doorOf(s.finish), washed(x)) : doorOf(s.finish), x);
  const topAt = (x: number) => tone(s.from ? mix(topOf(s.from), topOf(s.finish), washed(x)) : topOf(s.finish), x);
  const nowAt = (x: number): Finish => s.from && washed(x) < 0.5 ? s.from : s.finish;
  const metalAt = (x: number) => rgb(handleColours[nowAt(x).handle] ?? handleColours.bar_steel);

  // Light of the hour
  const hour = s.hour, day = clamp(Math.min(span(hour, 5.2, 7), 1 - span(hour, 17.6, 19.8))), night = 1 - day, dusk = clamp(1 - Math.abs(hour - 18) / 1.9), dawn = clamp(1 - Math.abs(hour - 6.6) / 1.4);
  let sky = mix(rgb("#232c44"), rgb("#cfe0e6"), day); sky = mix(sky, rgb("#ffc48c"), Math.max(dusk * 0.9, dawn * 0.7));

  // ---------- Floor ----------
  const fl = (x: number) => mix(PAPER, rgb("#d9c3a1"), coloured(x) * 0.85);
  const g0 = at([0, 0, D / 2]), g1 = at([W, 0, D / 2]);
  const floorPts = clip([[0, 0, 0], [W, 0, 0], [W, 0, D], [0, 0, D]]);
  if (floorPts.length > 2) {
    path(floorPts);
    const g = ctx.createLinearGradient(g0.x, g0.y, g1.x + 0.01, g1.y);
    g.addColorStop(0, css(fl(0))); g.addColorStop(0.5, css(fl(W / 2))); g.addColorStop(1, css(fl(W)));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = css(INK, 0.8); ctx.lineWidth = 1.2 * line; ctx.stroke();
  }
  // Boards when coloured, a 60 cm planning grid while it is still a plan
  const grid = (1 - s.colour) * 0.16 * s.measure;
  if (grid > 0.01) { for (let x = U; x < W - 0.01; x += U) seg([x, 0, 0], [x, 0, D], INK, grid, 0.7); for (let z = U; z < D; z += U) seg([0, 0, z], [W, 0, z], INK, grid, 0.7); }
  if (s.colour > 0.05) {
    const rows = Math.round(D / 0.22);
    for (let i = 0; i <= rows; i += 1) { const z = (i * D) / rows; if (i) seg([0, 0, z], [W, 0, z], TAN, 0.34 * s.colour, 0.8); for (let k = 0; k < 4; k += 1) { const x = ((k + ((i * 0.37) % 1)) * W) / 3.6; if (x > 0.05 && x < W - 0.05 && i < rows) seg([x, 0, z], [x, 0, z + D / rows], TAN, 0.3 * s.colour, 0.8); } }
  }
  // Sunlight through the window, moving with the hour
  const wz0 = 1.15, wz1 = 2.45, wy0 = 1.0, wy1 = 2.1;
  if (s.showWindow && s.light > 0 && s.walls > 0.9) {
    const strength = s.light * clamp(Math.min(span(hour, 5.8, 7.4), 1 - span(hour, 15.5, 18.3))) * 0.62;
    if (strength > 0.01) {
      const reach = lerp(2.0, 0.62, clamp(span(hour, 6.5, 13))), slide = lerp(0.42, -0.42, span(hour, 7, 17));
      const cast = (y: number, z: number): P3 => [clamp(y * reach, 0, W), 0, clamp(z + y * slide, 0, D)];
      for (const [a, b] of [[wz0, (wz0 + wz1) / 2 - 0.03], [(wz0 + wz1) / 2 + 0.03, wz1]]) for (const [c, d] of [[wy0, 1.53], [1.57, wy1]]) poly([cast(c, a), cast(c, b), cast(d, b), cast(d, a)], mix(rgb("#fff3d2"), rgb("#ffd9a0"), dawn), strength, 0);
    }
  }

  // ---------- Walls ----------
  const wh = ROOM * easeOut(s.walls), t = 0.13;
  const cut = mix(INK, rgb("#e9e2d4"), span(s.walls, 0.15, 0.8)); // solid black in plan, as walls are drawn on a floor plan
  const wall = (x: number) => mix(PAPER, rgb("#efe7d9"), coloured(x));
  if (wh < 0.02) { poly([[-t, 0, -t], [W + t, 0, -t], [W + t, 0, 0], [-t, 0, 0]], cut, 1, 0.8); if (s.showWindow) { poly([[-t, 0, 0], [0, 0, 0], [0, 0, wz0], [-t, 0, wz0]], cut, 1, 0.8); poly([[-t, 0, wz1], [0, 0, wz1], [0, 0, D], [-t, 0, D]], cut, 1, 0.8); poly([[-t, 0, wz0], [0, 0, wz0], [0, 0, wz1], [-t, 0, wz1]], PAPER, 1, 0.8); seg([-t / 2, 0, wz0], [-t / 2, 0, wz1], INK, 0.8, 1); } }
  else {
    box(-t, W, 0, wh, -t, 0, wall(W / 2), 1, 0.7, cut);
    if (s.showWindow) {
      if (eye[0] > 0) {
        poly([[0, 0, 0], [0, 0, D], [0, wh, D], [0, wh, 0]], shade(wall(0), 0.955));
        const wb = Math.min(wy0, wh), wt = Math.min(wy1, wh);
        if (wt > wb + 0.05) {
          poly([[0, wb, wz0], [0, wb, wz1], [0, wt, wz1], [0, wt, wz0]], mix(PAPER, sky, Math.max(coloured(0), s.light * 0.8)), 1, 0.8, 1.6);
          seg([0, wb, (wz0 + wz1) / 2], [0, wt, (wz0 + wz1) / 2], INK, 0.75, 1.8); if (wt > 1.6) seg([0, 1.55, wz0], [0, 1.55, wz1], INK, 0.75, 1.8);
          box(0, 0.12, wb - 0.04, wb, wz0 - 0.06, wz1 + 0.06, shade(wall(0), 1.05));
        }
      }
      if (eye[1] > wh) poly([[-t, wh, -t], [0, wh, -t], [0, wh, D], [-t, wh, D]], cut, 1, 0.8);
      if (eye[2] > D) poly([[-t, 0, D], [0, 0, D], [0, wh, D], [-t, wh, D]], mix(cut, rgb("#d8cdb9"), 0.5), 1, 0.8);
    }
  }
  // Tiled splashback
  const tiles = clamp(s.colour * 1.4 - 0.2) * s.uppers, first = s.modules[0] === "tall" ? 1 : 0;
  if (tiles > 0.02 && wh > 1.5) {
    poly([[x0 + first * U, TOP, 0.004], [x0 + run, TOP, 0.004], [x0 + run, UP0, 0.004], [x0 + first * U, UP0, 0.004]], rgb("#f8f5ee"), tiles, 0);
    for (let i = 1; i < 6; i += 1) seg([x0 + first * U, TOP + i * 0.094, 0.005], [x0 + run, TOP + i * 0.094, 0.005], TAN, 0.26 * tiles, 0.7);
    for (let i = 0; i < 6; i += 1) for (let x = x0 + first * U + (i % 2 ? 0.1 : 0.2); x < x0 + run; x += 0.2) seg([x, TOP + i * 0.094, 0.005], [x, Math.min(UP0, TOP + (i + 1) * 0.094), 0.005], TAN, 0.22 * tiles, 0.7);
  }

  // ---------- Plan outlines ----------
  const outline = (points: P3[], amount: number, alpha: number) => {
    if (amount <= 0 || alpha <= 0.01) return;
    const loop = [...points, points[0]], part = amount * points.length;
    ctx.save(); ctx.setLineDash([5 * line, 4 * line]);
    for (let i = 0; i < points.length; i += 1) seg(loop[i], loop[i + 1], TAN, alpha, 1.4, clamp(part - i));
    ctx.restore();
  };
  const n = s.modules.length, each = (i: number, v: number, overlap = 0.5) => clamp(v * (1 + overlap * (n - 1) * 0.35) - i * overlap * 0.35);
  const planAlpha = 0.95 * (1 - clamp(s.colour * 2));
  s.modules.forEach((_, i) => outline([[x0 + i * U, 0.002, 0], [x0 + i * U, 0.002, DEPTH], [x0 + (i + 1) * U, 0.002, DEPTH], [x0 + (i + 1) * U, 0.002, 0]], each(i, s.plan), planAlpha));
  const ix0 = W / 2 - 0.55, ix1 = W / 2 + 1.25, iz0 = 1.75, iz1 = 2.5, hasIsland = s.island > 0 || (D > 3 && s.plan > 0 && s.showWindow);
  if (hasIsland) outline([[ix0, 0.002, iz0], [ix0, 0.002, iz1], [ix1, 0.002, iz1], [ix1, 0.002, iz0]], span(s.plan, 0.55, 1), planAlpha);

  // ---------- Units ----------
  const pull = (x: number, y: number, z: number, wide: number, vertical = false, a = 1) => {
    const handle = nowAt(x).handle;
    if (handle === "handleless") { if (!vertical) seg([x - wide / 2 - 0.12, y + 0.045, z], [x + wide / 2 + 0.12, y + 0.045, z], INK, 0.5 * a, 2.4); return; }
    if (handle === "knob") { const p = at([x, y, z + 0.02]); const r = Math.max(1.1, (0.016 * px) / p.d); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fillStyle = css(tone(metalAt(x), x), a); ctx.fill(); ctx.strokeStyle = css(INK, 0.7 * a); ctx.lineWidth = 0.8 * line; ctx.stroke(); return; }
    const c = mix(INK, metalAt(x), coloured(x)), thick = Math.max(1.3, (0.018 * px) / at([x, y, z]).d) / line;
    if (vertical) seg([x, y - wide / 2, z + 0.02], [x, y + wide / 2, z + 0.02], c, a, thick); else seg([x - wide / 2, y, z + 0.02], [x + wide / 2, y, z + 0.02], c, a, thick);
  };
  const front = (a: number, b: number, lo: number, hi: number, z: number, c: RGB, alpha = 1) => {
    const g = 0.008, style = nowAt(a).door, wood = style === "oak" || style === "pine", shaker = style === "sage" || style === "pine"; if (hi - lo < 0.03) return;
    poly([[a + g, lo + g, z], [b - g, lo + g, z], [b - g, hi - g, z], [a + g, hi - g, z]], c, alpha, 0.7);
    if (shaker && hi - lo > 0.16) { const m = 0.06; poly([[a + m, lo + m, z], [b - m, lo + m, z], [b - m, hi - m, z], [a + m, hi - m, z]], shade(c, 0.965), alpha, 0.38, 0.8); }
    if (wood) for (let k = 1; k < 5; k += 1) seg([a + ((b - a) * k) / 5 + 0.012 * Math.sin(k * 7 + a * 9), lo + 0.02, z], [a + ((b - a) * k) / 5 - 0.01 * Math.sin(k * 3 + b * 5), hi - 0.02, z], TAN, 0.3 * coloured(a), 0.7);
  };
  const order = s.modules.map((_, i) => i).sort((a, b) => Math.abs(x0 + (b + 0.5) * U - eye[0]) - Math.abs(x0 + (a + 0.5) * U - eye[0]));
  const drawerUnits = s.modules.map((m, i) => (m === "drawers" ? i : -1)).filter((i) => i >= 0);
  const opened: (() => void)[] = []; // open drawers stand in front of everything else in the run, so they are drawn last

  // Shadow the run leaves on the floor
  if (s.units > 0.5) poly([[x0, 0.003, DEPTH], [x0 + run, 0.003, DEPTH], [Math.min(W, x0 + run + 0.12), 0.003, DEPTH + 0.2], [x0 + 0.12, 0.003, DEPTH + 0.2]], INK, 0.1 * s.units * clamp(0.35 + s.colour), 0);

  for (const i of order) {
    const m = s.modules[i], grown = settle(each(i, s.units)), a = x0 + i * U, b = a + U, body = doorAt(a);
    if (grown <= 0.01) continue;
    if (m === "tall") {
      const hh = UP1 * grown;
      box(a, b, 0.1 * grown, hh, 0, DEPTH, body);
      box(a, b, 0, 0.1 * grown, 0, DEPTH - 0.05, tone(rgb("#5b5349"), a));
      if (grown > 0.6) { const f = span(grown, 0.6, 0.95); front(a, b, 0.1, 1.2 * grown, DEPTH + 0.002, body, f); front(a, b, 1.2 * grown, hh, DEPTH + 0.002, body, f); pull(b - 0.07, 1.0 * grown, DEPTH, 0.26, true, f); pull(b - 0.07, 1.42 * grown, DEPTH, 0.26, true, f); }
      continue;
    }
    const hh = BASE * grown;
    box(a, b, 0, 0.1 * grown, 0, DEPTH - 0.06, tone(rgb("#5b5349"), a), 1, 0.5);
    box(a, b, 0.1 * grown, hh, 0, DEPTH, body);
    if (grown <= 0.6) continue;
    const f = span(grown, 0.6, 0.95), z = DEPTH + 0.002, low = 0.1;
    if (m === "drawers") {
      const lines = [low, 0.4, 0.64, hh], which = drawerUnits.indexOf(i), out = ease(s.drawers[which] ?? 0) * 0.38;
      for (let k = 0; k < 3; k += 1) {
        const y0 = lines[k], y1 = lines[k + 1], open = k === 2 && out > 0.005;
        if (!open) { front(a, b, y0, y1, z, body, f); pull((a + b) / 2, y1 - 0.075, z, 0.24, false, f); continue; }
        poly([[a + 0.01, y0 + 0.01, z], [b - 0.01, y0 + 0.01, z], [b - 0.01, y1 - 0.01, z], [a + 0.01, y1 - 0.01, z]], rgb("#4a4238"), f, 0.7);
        opened.push(() => {
          const yb = y0 + 0.03, yt = y1 - 0.05, inner = tone(rgb("#e8d9bd"), a);
          poly([[a + 0.03, yb, z], [b - 0.03, yb, z], [b - 0.03, yb, z + out], [a + 0.03, yb, z + out]], shade(inner, 0.86), f, 0.5);
          const left: P3[] = [[a + 0.03, yb, z], [a + 0.03, yt, z], [a + 0.03, yt, z + out], [a + 0.03, yb, z + out]], right: P3[] = [[b - 0.03, yb, z], [b - 0.03, yt, z], [b - 0.03, yt, z + out], [b - 0.03, yb, z + out]];
          poly(eye[0] > (a + b) / 2 ? left : right, shade(inner, 0.95), f, 0.6);
          // The quote itself: a sheet of paper standing in the drawer
          const lift = 0.2 * span(out, 0.16, 0.38), zp = z + out * 0.5;
          poly([[a + 0.13, yb, zp], [b - 0.13, yb, zp], [b - 0.13, yt + lift, zp - 0.05], [a + 0.13, yt + lift, zp - 0.05]], rgb("#ffffff"), f, 0.75);
          for (let q = 0; q < 4; q += 1) seg([a + 0.18, yt + lift - 0.05 - q * 0.045, zp - 0.045], [b - [0.3, 0.18, 0.18, 0.24][q], yt + lift - 0.05 - q * 0.045, zp - 0.045], q === 0 ? OLIVE : INK, 0.6 * f, q === 0 ? 2.2 : 1);
          poly(eye[0] > (a + b) / 2 ? right : left, shade(inner, 0.95), f, 0.6);
          front(a, b, y0, y1, z + out, body, f); pull((a + b) / 2, y1 - 0.075, z + out, 0.24, false, f);
        });
      }
    } else if (m === "oven") {
      const dark = tone(rgb("#2f2d2b"), a);
      front(a, b, low, 0.24, z, body, f);
      poly([[a + 0.015, 0.25, z], [b - 0.015, 0.25, z], [b - 0.015, hh - 0.01, z], [a + 0.015, hh - 0.01, z]], dark, f, 0.8);
      poly([[a + 0.07, 0.31, z], [b - 0.07, 0.31, z], [b - 0.07, 0.62, z], [a + 0.07, 0.62, z]], mix(shade(dark, 1.12), rgb("#e39a4e"), night * s.light * 0.55 * s.life), f, 0.5);
      seg([a + 0.08, 0.68, z + 0.03], [b - 0.08, 0.68, z + 0.03], tone(rgb("#9da2a2"), a), f, 2.6);
      for (let k = 0; k < 4; k += 1) { const p = at([a + 0.13 + k * 0.113, 0.77, z]); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, (0.017 * px) / p.d), 0, Math.PI * 2); ctx.fillStyle = css(rgb("#a8adad"), f); ctx.fill(); }
    } else {
      const mid = (a + b) / 2;
      front(a, mid, low, hh, z, body, f); front(mid, b, low, hh, z, body, f);
      pull(mid - 0.045, hh - 0.18, z, 0.2, true, f); pull(mid + 0.045, hh - 0.18, z, 0.2, true, f);
      if (nowAt(a).handle === "handleless") { seg([a + 0.02, hh - 0.02, z], [b - 0.02, hh - 0.02, z], INK, 0.5 * f, 2.4); }
    }
  }

  // ---------- Worktop: slides along the run ----------
  const slab = (xa: number, xb: number, za: number, zb: number, alpha: number, lift: number) => {
    const c = topAt(xa);
    box(xa, xb, BASE + lift, TOP + lift, za, zb, c, alpha, 0.8, shade(c, 1.08));
    if (["laminate_oak", "solid_wood"].includes(nowAt(xa).top) && alpha > 0.5) for (let k = 1; k < 5; k += 1) seg([xa + 0.02, TOP + lift + 0.001, za + ((zb - za) * k) / 5], [xb - 0.02, TOP + lift + 0.001, za + ((zb - za) * k) / 5 + 0.012 * Math.sin(k * 5)], rgb("#6d4524"), 0.24 * coloured(xa), 0.8);
  };
  const slide = easeOut(span(s.tops, 0, 0.6));
  const wx0 = x0 + first * U, wx1 = x0 + run;
  if (slide > 0) slab(lerp(wx1 + 0.4, wx0, slide), lerp(wx1 + 0.4 + (wx1 - wx0), wx1, slide), 0, 0.62, clamp(slide * 3), (1 - slide) * 0.25);
  const fit = span(s.tops, 0.6, 1);
  if (fit > 0) {
    const sinkAt = s.modules.indexOf("sink"), ovenAt = s.modules.indexOf("oven");
    if (sinkAt >= 0) {
      const a = x0 + sinkAt * U + 0.07, b = a + 0.46;
      poly([[a, TOP + 0.002, 0.13], [b, TOP + 0.002, 0.13], [b, TOP + 0.002, 0.5], [a, TOP + 0.002, 0.5]], tone(rgb("#c9cdcb"), a), fit, 0.8);
      poly([[a + 0.04, TOP + 0.003, 0.17], [b - 0.04, TOP + 0.003, 0.17], [b - 0.04, TOP + 0.003, 0.46], [a + 0.04, TOP + 0.003, 0.46]], tone(rgb("#989e9c"), a), fit, 0.5);
      const mid = (a + b) / 2, c = mix(INK, metalAt(a), coloured(a)), hgt = 0.3 * fit;
      seg([mid, TOP, 0.09], [mid, TOP + hgt, 0.09], c, fit, 3); seg([mid, TOP + hgt, 0.09], [mid, TOP + hgt, 0.27], c, fit, 3); seg([mid, TOP + hgt, 0.27], [mid, TOP + hgt - 0.06, 0.27], c, fit, 3);
    }
    if (ovenAt >= 0) {
      const a = x0 + ovenAt * U;
      poly([[a + 0.03, TOP + 0.004, 0.07], [a + U - 0.03, TOP + 0.004, 0.07], [a + U - 0.03, TOP + 0.004, 0.54], [a + 0.03, TOP + 0.004, 0.54]], tone(rgb("#33302d"), a), fit, 0.8);
      for (const [cx, cz, r] of [[0.18, 0.19, 0.075], [0.42, 0.19, 0.06], [0.18, 0.41, 0.06], [0.42, 0.41, 0.075]]) { const v = view([a + cx, TOP + 0.005, cz]), p = toScreen(v), k = px / v[2], tilt = Math.abs(eye[1] - TOP) / Math.hypot(eye[0] - a - cx, eye[1] - TOP, eye[2] - cz); ctx.beginPath(); ctx.ellipse(p.x, p.y, r * k, r * k * tilt, 0, 0, Math.PI * 2); ctx.strokeStyle = css(coloured(a) > 0.5 ? rgb("#b9b2a8") : INK, 0.85 * fit); ctx.lineWidth = 1.1 * line; ctx.stroke(); }
    }
  }

  for (const draw of opened) draw();

  // ---------- On the worktop ----------
  const life = (k: number) => settle(clamp(s.life * 1.6 - k * 0.12));
  const lifeAlpha = (k: number) => clamp(life(k) * 1.4);
  const board = x0 + (first + 0.45) * U;
  if (s.life > 0 && n > 3) {
    const a = lifeAlpha(1);
    if (n > 5) { const kx = x0 + run - 0.85; lathe(kx, 0.3, [[0.085, TOP], [0.09, TOP + 0.05], [0.065, TOP + 0.17], [0.05, TOP + 0.19]], rgb("#b86f3f"), a); seg([kx - 0.05, TOP + 0.18, 0.3], [kx - 0.09, TOP + 0.26, 0.3], INK, 0.8 * a, 2); seg([kx - 0.09, TOP + 0.26, 0.3], [kx + 0.06, TOP + 0.26, 0.3], INK, 0.8 * a, 2.6); seg([kx + 0.07, TOP + 0.1, 0.3], [kx + 0.15, TOP + 0.17, 0.3], rgb("#8d4f28"), a, 3);
      // Steam: the kettle is on, the room is in use
      for (let k = 0; k < 3; k += 1) { ctx.beginPath(); for (let q = 0; q <= 14; q += 1) { const u = q / 14, p = at([kx + 0.16 + k * 0.02 + 0.022 * (u + 0.3) * Math.sin(u * 7 - s.time * 1.8 + k * 2), TOP + 0.2 + u * 0.36, 0.3]); q ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.strokeStyle = css(INK, 0.2 * a * s.life); ctx.lineWidth = 1.2 * line; ctx.stroke(); } }
    box(board - 0.13, board + 0.13, TOP, TOP + 0.34, 0.02, 0.045, tone(rgb("#b98654"), board), a); lathe(board + 0.02, 0.2, [[0.045, TOP], [0.05, TOP + 0.13]], rgb("#e9e2d4"), a);
    for (let k = 0; k < 4; k += 1) seg([board + 0.02, TOP + 0.12, 0.2], [board + 0.02 + (k - 1.5) * 0.035, TOP + 0.28 + (k % 2) * 0.03, 0.2], k % 2 ? TAN : INK, 0.85 * a, 2.2);
  }
  // Spirit level: nothing is signed off until the bubble sits in the middle
  if (s.levelShow > 0.01) {
    const lx = x0 + (first + 2.35) * U, lift = (1 - easeOut(s.levelShow)) * 0.3, tilt = (1 - s.level) * 0.05, a = clamp(s.levelShow * 2), hw = 0.42, zf = 0.5;
    const bar = (l: number, r: number, y0: number, y1: number, z: number): P3[] => [[lx + l, TOP + lift + y0 + tilt * (l / hw), z], [lx + r, TOP + lift + y0 + tilt * (r / hw), z], [lx + r, TOP + lift + y1 + tilt * (r / hw), z], [lx + l, TOP + lift + y1 + tilt * (l / hw), z]];
    const yellow = rgb("#c8a24a"), tp = bar(-hw, hw, 0.02, 0.1, zf), tb = bar(-hw, hw, 0.02, 0.1, zf - 0.06);
    poly([tp[3], tp[2], tb[2], tb[3]], shade(yellow, 1.14), a); poly(tp, yellow, a, 0.8, 1.2);
    poly(bar(-0.075, 0.075, 0.035, 0.085, zf + 0.002), rgb("#dfeac0"), a, 0.7);
    seg([lx - 0.028, TOP + lift + 0.035, zf + 0.004], [lx - 0.028, TOP + lift + 0.085, zf + 0.004], INK, 0.8 * a, 1.1); seg([lx + 0.028, TOP + lift + 0.035, zf + 0.004], [lx + 0.028, TOP + lift + 0.085, zf + 0.004], INK, 0.8 * a, 1.1);
    const p = at([lx + (1 - s.level) * 0.05, TOP + lift + 0.062, zf + 0.004]); ctx.beginPath(); ctx.ellipse(p.x, p.y, (0.02 * px) / p.d, (0.013 * px) / p.d, 0, 0, Math.PI * 2); ctx.fillStyle = css(mix(rgb("#ffffff"), OLIVE, span(s.level, 0.9, 1)), a); ctx.fill(); ctx.strokeStyle = css(INK, 0.8 * a); ctx.lineWidth = line; ctx.stroke();
  }

  // ---------- Wall units: carried in, then hung ----------
  const hung = s.modules.map((m, i) => ({ m, i })).filter(({ m, i }) => m !== "tall" && i >= first);
  const ovenAt = s.modules.indexOf("oven");
  for (const i of order) {
    const item = hung.find((q) => q.i === i); if (!item) continue;
    const k = i - first, v = each(k, s.uppers), p = settle(v); if (v <= 0) continue;
    const alpha = clamp(v * 4), off = (1 - p) * 0.9, a = x0 + i * U, b = a + U, lift = (1 - p) * 0.12;
    if (i === ovenAt) {
      const c = tone(rgb("#d9d6cf"), a), y = UP0 + 0.12 + lift;
      box(a + 0.17, b - 0.17, y + 0.2, Math.max(y + 0.21, ROOM - 0.12), off, 0.26 + off, c, alpha);
      poly([[a + 0.02, y, 0.46 + off], [b - 0.02, y, 0.46 + off], [b - 0.17, y + 0.2, 0.26 + off], [a + 0.17, y + 0.2, 0.26 + off]], c, alpha);
      if (eye[0] > b) poly([[b - 0.02, y, 0.46 + off], [b - 0.02, y, off], [b - 0.17, y + 0.2, off], [b - 0.17, y + 0.2, 0.26 + off]], shade(c, 0.84), alpha);
      if (eye[0] < a) poly([[a + 0.02, y, 0.46 + off], [a + 0.02, y, off], [a + 0.17, y + 0.2, off], [a + 0.17, y + 0.2, 0.26 + off]], shade(c, 0.93), alpha);
      continue;
    }
    if (ovenAt >= 0 && i > ovenAt) { // open shelves
      const c = topAt(a);
      for (const y of [UP0 + 0.06, UP0 + 0.42]) box(a, b, y + lift, y + 0.035 + lift, off, 0.24 + off, c, alpha);
      if (s.life > 0) { const q = lifeAlpha(2 + k * 0.4); if (i % 2) { lathe(a + 0.2, 0.13, [[0.05, UP0 + 0.095], [0.085, UP0 + 0.17]], rgb("#8fa07f"), q, rgb("#66745a")); lathe(a + 0.43, 0.13, [[0.045, UP0 + 0.095], [0.05, UP0 + 0.23]], rgb("#d8b993"), q); lathe(a + 0.3, 0.13, [[0.09, UP0 + 0.455], [0.1, UP0 + 0.475], [0.1, UP0 + 0.52]], rgb("#f3efe6"), q); }
        else { lathe(a + 0.16, 0.13, [[0.06, UP0 + 0.095], [0.06, UP0 + 0.2]], rgb("#f3efe6"), q); lathe(a + 0.36, 0.13, [[0.04, UP0 + 0.095], [0.075, UP0 + 0.15]], rgb("#b86f3f"), q, rgb("#7f4726")); lathe(a + 0.3, 0.13, [[0.05, UP0 + 0.455], [0.065, UP0 + 0.56]], rgb("#a9643a"), q); for (let g = 0; g < 7; g += 1) { const ang = -1.35 + g * 0.45; seg([a + 0.3, UP0 + 0.55, 0.13], [a + 0.3 + Math.sin(ang) * 0.17, UP0 + 0.57 + Math.cos(ang) * 0.2, 0.13 + (g % 3) * 0.03], rgb("#5d7350"), q, 3.4); } } }
      continue;
    }
    const c = doorAt(a), mid = (a + b) / 2, z = UPD + off + 0.002;
    box(a, b, UP0 + lift, UP1 + lift, off, UPD + off, c, alpha);
    front(a, mid, UP0 + lift, UP1 + lift, z, c, alpha); front(mid, b, UP0 + lift, UP1 + lift, z, c, alpha);
    pull(mid - 0.045, UP0 + 0.14 + lift, z, 0.16, true, alpha); pull(mid + 0.045, UP0 + 0.14 + lift, z, 0.16, true, alpha);
  }

  // ---------- Dimension lines, drawn as on a joiner's plan ----------
  if (s.measure > 0) {
    const a = 0.85 * Math.max(s.dims, 1 - clamp(s.colour * 1.6 - 0.4)), zz = D + 0.28, xx = -0.42;
    if (a > 0.02) {
      const m = easeOut(s.measure), end = W * m;
      seg([0, 0, D + 0.08], [0, 0, zz + 0.1], INK, a * 0.6, 0.9); seg([0, 0, zz], [end, 0, zz], TAN, a, 1.4);
      for (let x = 0; x <= end + 0.001; x += U) { seg([x - 0.05, 0, zz + 0.05], [x + 0.05, 0, zz - 0.05], INK, a, 1.3); }
      if (m > 0.98) { seg([W - 0.05, 0, zz + 0.05], [W + 0.05, 0, zz - 0.05], INK, a, 1.3); seg([W, 0, D + 0.08], [W, 0, zz + 0.1], INK, a * 0.6, 0.9); }
      if (s.showWindow) { seg([xx, 0, 0], [xx, 0, D], TAN, a, 1.4, m); seg([xx - 0.05, 0, -0.05], [xx + 0.05, 0, 0.05], INK, a, 1.3); if (m > 0.98) seg([xx - 0.05, 0, D - 0.05], [xx + 0.05, 0, D + 0.05], INK, a, 1.3); }
      const label = (p: P3, text: string) => { const q = at(p), size = clamp(h * 0.024, 11, 17); ctx.font = `600 ${size}px Inter, "Segoe UI", Roboto, Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = size * 0.62; ctx.strokeStyle = css(rgb("#f9f5ee"), a); ctx.strokeText(text, q.x, q.y); ctx.fillStyle = css(INK, a); ctx.fillText(text, q.x, q.y); };
      if (m > 0.2) label([Math.max(end / 2, Math.min(W / 2, end - 0.62)), 0, zz], `${(end).toFixed(2)} m`); if (s.showWindow && m > 0.6) label([xx, 0, D / 2], `${(D * m).toFixed(2)} m`);
      // The tape itself, running along the wall it measures
      if (m < 0.999) { const p = at([end, 0, zz]); const r = clamp(h * 0.02, 8, 15); ctx.fillStyle = css(OLIVE); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = css(rgb("#f7f3ec")); ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // ---------- Island and stools ----------
  if (s.island > 0) {
    const g = settle(span(s.island, 0, 0.6)), c = tone(OLIVE, ix0), hh = BASE * g;
    if (g > 0.5) poly([[ix0, 0.003, iz1], [ix1, 0.003, iz1], [ix1 + 0.2, 0.003, iz1 + 0.24], [ix0 + 0.2, 0.003, iz1 + 0.24]], INK, 0.1 * g, 0);
    box(ix0, ix1, 0, hh, iz0, iz1, c);
    if (g > 0.8) for (let k = 1; k < 9; k += 1) seg([ix0 + ((ix1 - ix0) * k) / 9, 0.02, iz1 + 0.002], [ix0 + ((ix1 - ix0) * k) / 9, hh - 0.02, iz1 + 0.002], INK, 0.32, 0.8);
    const st = easeOut(span(s.island, 0.45, 0.85)); if (st > 0) { const lift = (1 - st) * 0.5; const c2 = topAt(ix0); box(ix0 - 0.08, ix1 + 0.08, BASE + lift, TOP + 0.01 + lift, iz0 - 0.06, iz1 + 0.24, c2, clamp(st * 2), 0.8, shade(c2, 1.08)); }
    if (s.life > 0 && st === 1) { const q = lifeAlpha(3), bx = ix0 + 1.15, bz = (iz0 + iz1) / 2 + 0.05; lathe(bx, bz, [[0.07, TOP + 0.01], [0.17, TOP + 0.1]], rgb("#efe6d6"), q, rgb("#cdbfa8")); for (const [fx, fz, col] of [[-0.06, 0, "#c0683a"], [0.05, -0.02, "#c98f3c"], [0, 0.05, "#a9502c"]] as [number, number, string][]) { const v = at([bx + fx, TOP + 0.13, bz + fz]); ctx.beginPath(); ctx.arc(v.x, v.y, (0.05 * px) / v.d, 0, Math.PI * 2); ctx.fillStyle = css(rgb(col), q); ctx.fill(); ctx.strokeStyle = css(INK, 0.55 * q); ctx.lineWidth = 0.9 * line; ctx.stroke(); } }
    for (let k = 0; k < 3; k += 1) {
      const q = settle(span(s.island, 0.6 + k * 0.08, 0.92 + k * 0.04)); if (q <= 0) continue;
      const sx = ix0 + 0.32 + k * 0.58, sz = iz1 + 0.34 + (1 - q) * 0.4, al = clamp(q * 2), c3 = tone(rgb("#b98654"), sx);
      for (const [lx, lz] of [[-0.13, -0.12], [0.13, -0.12], [-0.13, 0.12], [0.13, 0.12]]) seg([sx + lx, 0, sz + lz], [sx + lx * 0.7, 0.64, sz + lz * 0.7], mix(INK, rgb("#7c5531"), coloured(sx)), 0.95 * al, 2.6);
      seg([sx - 0.12, 0.24, sz + 0.11], [sx + 0.12, 0.24, sz + 0.11], INK, 0.6 * al, 1.6); lathe(sx, sz, [[0.17, 0.64], [0.175, 0.68]], c3, al);
    }
  }

  // ---------- Pendants ----------
  const lit = s.light * clamp(night * 1.2 + dusk * 0.75) * s.life;
  const lamps: P2[] = [];
  if (s.island > 0 && s.life > 0) for (let k = 0; k < 3; k += 1) {
    const q = settle(clamp(s.life * 1.5 - k * 0.15)), al = clamp(q * 2), lx = ix0 + 0.3 + k * 0.6, lz = (iz0 + iz1) / 2, y = 1.62 + (1 - q) * 0.5;
    seg([lx, y + 0.2, lz], [lx, 2.66, lz], INK, 0.75 * al, 1.1);
    lathe(lx, lz, [[0.15, y], [0.12, y + 0.1], [0.035, y + 0.19]], tone(rgb("#c99a63"), lx), al); lamps.push(at([lx, y, lz]));
  }

  // ---------- The light of the hour, over everything drawn ----------
  if (s.light > 0.01 && s.colour > 0.2) {
    const k = s.light * span(s.colour, 0.2, 0.8);
    // Paint on the spare canvas, keep only what covers the drawing, then blend it in.
    const over = (blend: GlobalCompositeOperation, paint: (c: Ctx) => void) => {
      if (!layer) return;
      layer.save(); layer.globalCompositeOperation = "source-over"; layer.clearRect(0, 0, w, h); paint(layer);
      layer.setTransform(1, 0, 0, 1, 0, 0); layer.globalCompositeOperation = "destination-in"; layer.drawImage(ctx.canvas, 0, 0); layer.restore();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = blend; ctx.drawImage(layer.canvas, 0, 0); ctx.restore();
    };
    const warm = Math.max(dusk, dawn * 0.7);
    if (warm > 0.02 || night > 0.02) over("multiply", (c) => {
      const tint = mix(mix([255, 255, 255], rgb("#ffcf9c"), warm * 0.75), rgb("#5a6285"), night * 0.92);
      c.fillStyle = css(mix([255, 255, 255], tint, k)); c.fillRect(0, 0, w, h);
    });
    if (lit > 0.02) over("screen", (c) => {
      const glow = (p: P2, metres: number, a: number) => { const r = (metres * px) / p.d; if (!(r > 1)) return; const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, css(rgb("#ffd890"), a)); g.addColorStop(0.3, css(rgb("#e8a556"), a * 0.5)); g.addColorStop(1, css(rgb("#d98a3c"), 0)); c.fillStyle = g; c.fillRect(p.x - r, p.y - r, r * 2, r * 2); };
      for (const p of lamps) glow(p, 1.7, 0.55 * lit);
      for (const i of [first, first + 1, first + 2]) if (i < n && s.uppers === 1) glow(at([x0 + (i + 0.5) * U, UP0 - 0.05, 0.12]), 0.8, 0.45 * lit);
    });
    if (lit > 0.02) for (const p of lamps) { const r = (0.16 * px) / p.d; ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.94, Math.max(1, r * 0.2), 0, 0, Math.PI * 2); ctx.fillStyle = css(rgb("#ffe9b8"), 0.95 * lit); ctx.fill(); }
  }
}

// ---------- The story: one number, 0 to 1, takes the scene from an empty plan to a kitchen in use ----------
const camAt = (a: Camera, b: Camera, t: number): Camera => ({ yaw: lerp(a.yaw, b.yaw, t), pitch: lerp(a.pitch, b.pitch, t), frame: lerp(a.frame, b.frame, t), fov: lerp(a.fov, b.fov, t), x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
export const views = {
  plan: { yaw: 0, pitch: 1.5707, frame: 5.0, fov: 0.12, x: 1.9, y: 0, z: 1.85 },
  raised: { yaw: 0.52, pitch: 0.6, frame: 5.5, fov: 0.36, x: 1.95, y: 0.86, z: 1.75 },
  drawers: { yaw: 0.26, pitch: 0.46, frame: 2.75, fov: 0.5, x: 2.1, y: 0.95, z: 0.6 },
  room: { yaw: 0.36, pitch: 0.27, frame: 4.35, fov: 0.5, x: 1.9, y: 0.92, z: 1.7 },
} satisfies Record<string, Camera>;

/** The wall seen almost straight on, sized to the length someone typed in. */
export const wallView = (length: number): Camera => ({ yaw: -0.2, pitch: 0.24, frame: 3.25, wide: length + 0.75, fov: 0.42, x: length / 2 + 0.06, y: 1.0, z: 0.5 });

export function storyScene(p: number, scene: Scene): Scene {
  const s = scene;
  s.measure = span(p, 0.0, 0.15); s.plan = span(p, 0.14, 0.26);
  s.walls = span(p, 0.27, 0.4); s.units = span(p, 0.3, 0.46); s.tops = span(p, 0.4, 0.5); s.uppers = span(p, 0.42, 0.53); s.colour = span(p, 0.46, 0.6);
  s.drawers = [span(p, 0.62, 0.67), span(p, 0.64, 0.69), span(p, 0.66, 0.71)].map((v) => v * (1 - span(p, 0.77, 0.82))) as [number, number, number];
  s.levelShow = span(p, 0.8, 0.84) * (1 - span(p, 0.93, 0.95)); s.level = settle(span(p, 0.83, 0.92));
  s.island = span(p, 0.84, 0.95); s.life = span(p, 0.88, 0.99);
  s.hour = lerp(10, 17.7, ease(span(p, 0.9, 1))); s.light = span(p, 0.5, 0.62);
  const toRaised = ease(span(p, 0.24, 0.44)), toDrawers = ease(span(p, 0.56, 0.66)), toRoom = ease(span(p, 0.77, 0.9));
  s.cam = camAt(camAt(camAt(views.plan, views.raised, toRaised), views.drawers, toDrawers), views.room, toRoom);
  return s;
}
