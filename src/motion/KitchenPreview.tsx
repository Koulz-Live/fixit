import { useEffect, useRef } from "react";
import KitchenCanvas from "./KitchenCanvas";
import { clamp, defaultScene, lerp, modulesFor, wallView, type Finish, type Scene } from "./kitchenScene";

/** Draws the kitchen someone is describing in the request form, and redraws the part they change. */
export default function KitchenPreview({ length, finish, names }: { length: number; finish: Finish; names: { door?: string; top?: string; handle?: string } }) {
  const wall = clamp(Number.isFinite(length) && length > 0 ? length : 3, 0.6, 9), count = Math.max(1, Math.floor(wall / 0.6 + 0.001));
  const make = (): Scene => ({ ...defaultScene(), island: 0, showWindow: false, depth: 1.25, light: 0, plan: 0, dims: 1, modules: modulesFor(count), width: wall, cam: wallView(wall), finish });
  const scene = useRef<Scene>(make()), age = useRef(0), shownWall = useRef(wall), quiet = useRef(false);
  const key = `${finish.door}|${finish.top}|${finish.handle}`, before = useRef(finish), washing = useRef(1);

  // A new length measures the wall again and sets the units out afresh; a new finish only washes over them.
  useEffect(() => { age.current = 0; quiet.current = false; }, [count, wall]);
  useEffect(() => { if (before.current !== finish) { scene.current.from = before.current; before.current = finish; washing.current = 0; quiet.current = false; } }, [key]); // eslint-disable-line

  const frame = (time: number, delta: number) => {
    if (quiet.current) return null;
    const s = scene.current, t = (age.current += delta);
    shownWall.current += (wall - shownWall.current) * (1 - Math.exp(-delta * 7));
    s.width = Math.abs(shownWall.current - wall) < 0.004 ? wall : shownWall.current;
    s.modules = modulesFor(Math.max(1, Math.min(count, Math.floor(s.width / 0.6 + 0.02))));
    s.cam = wallView(s.width); s.finish = finish; s.time = time;
    s.measure = clamp(t / 0.7); s.units = clamp(lerp(0.35, 1, t / 0.9)); s.tops = clamp((t - 0.35) / 0.8); s.life = clamp((t - 1.1) / 0.7); s.uppers = clamp((t - 0.6) / 0.9);
    washing.current = clamp(washing.current + delta / 0.8); s.wash = washing.current; if (washing.current >= 1) s.from = undefined;
    if (t > 2.2 && washing.current >= 1 && s.width === wall) quiet.current = true;
    return s;
  };
  return <figure className="kp">
    <figcaption><b>Your kitchen so far</b><span>{Number(wall.toFixed(2))} m wall</span></figcaption>
    <KitchenCanvas className="kp-canvas" frame={frame} still={make} redraw={`${wall}|${key}`} label={`Drawing of units along a ${wall} metre wall: ${[names.door && `${names.door} doors`, names.top && `${names.top} worktop`, names.handle && `${names.handle} handles`].filter(Boolean).join(", ")}.`} />
    <ul>{names.door && <li>{names.door}</li>}{names.top && <li>{names.top}</li>}{names.handle && <li>{names.handle}</li>}</ul>
    <small>A sketch of your choices, not a design. The installer checks the sizes and layout on site.</small>
  </figure>;
}
