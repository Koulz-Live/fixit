import { useRef } from "react";
import KitchenCanvas from "./KitchenCanvas";
import { clamp, defaultScene, ease, lerp, storyScene, views } from "./kitchenScene";

/** The kitchen desk's opening drawing: the plan becomes the room in a few seconds, then follows the pointer. */
export default function KitchenHero() {
  const scene = useRef(defaultScene()), clockRef = useRef(0), turn = useRef(0), pointer = useRef(0);
  const frame = (time: number, delta: number) => {
    clockRef.current += delta;
    // Same story as the home page, without the open drawers and at the pace of someone who has work to do.
    const t = clamp(clockRef.current / 5.2), p = t < 0.72 ? lerp(0.1, 0.6, t / 0.72) : lerp(0.82, 1, (t - 0.72) / 0.28);
    const s = storyScene(p, scene.current);
    s.drawers = [0, 0, 0]; s.levelShow = 0; s.hour = 10; s.time = time;
    turn.current += (pointer.current - turn.current) * (1 - Math.exp(-delta * 4));
    const settleIn = ease(clamp((clockRef.current - 3.0) / 1.9)), from = t < 0.72 ? { ...s.cam } : views.raised;
    s.cam = { yaw: lerp(from.yaw, views.room.yaw, settleIn) + turn.current * 0.2, pitch: lerp(from.pitch, views.room.pitch, settleIn), frame: lerp(from.frame, views.room.frame, settleIn), fov: lerp(from.fov, views.room.fov, settleIn), x: lerp(from.x, views.room.x, settleIn), y: lerp(from.y, views.room.y, settleIn), z: lerp(from.z, views.room.z, settleIn) };
    return s;
  };
  const still = () => { const s = storyScene(1, scene.current); s.hour = 10; return s; };
  return <div className="kh" onPointerMove={(event) => { const box = event.currentTarget.getBoundingClientRect(); pointer.current = event.pointerType === "mouse" ? (event.clientX - box.left) / box.width - 0.5 : 0; }} onPointerLeave={() => { pointer.current = 0; }}>
    <KitchenCanvas className="kh-canvas" frame={frame} still={still} label="Drawing of a kitchen going from floor plan to finished room" />
  </div>;
}
