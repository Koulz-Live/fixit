import { useRef, useState } from "react";
import KitchenCanvas, { motionOff } from "./KitchenCanvas";
import { clamp, defaultScene, doorColours, doorNames, ease, lerp, topColours, topNames, views, type Finish } from "./kitchenScene";
import { saveFinish } from "./finish";

// One kitchen through one day. The light is the metaphor: this is the room a home keeps coming back to.
const moments: [number, string][] = [[6, "Kettle on, before anyone else is up"], [8, "Lunch boxes and a quick breakfast"], [12, "Calls and homework at the island"], [17, "Supper on the hob"], [19.5, "Last cup, lights low"]];
const clock = (hour: number) => { const minutes = Math.round((hour * 60) / 15) * 15; return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`; };
const START = 7, END = 21;

export default function KitchenDay() {
  const [finish, setFinish] = useState<Finish>({ door: "sage", top: "laminate_oak", handle: "knob" });
  const [hour, setHour] = useState(START);
  const scene = useRef({ ...defaultScene(), cam: { ...views.room } }), wash = useRef(1), live = useRef(START), held = useRef(motionOff()), shown = useRef(0), pointer = useRef(0), turn = useRef(0);

  function pick(change: Partial<Finish>) {
    const next = { ...finish, ...change };
    scene.current.from = { ...finish }; wash.current = 0;
    setFinish(next); saveFinish(next);
  }
  function setTime(value: number) { held.current = true; live.current = value; setHour(value); }

  const build = () => { const s = scene.current; s.finish = finish; s.hour = live.current; s.wash = 1; return s; };
  const frame = (time: number, delta: number) => {
    const s = scene.current;
    if (!held.current) { // plays through the day once, until someone takes the slider
      shown.current = clamp(shown.current + delta / 15);
      live.current = lerp(START, END, shown.current);
      const quarter = Math.round(live.current * 4) / 4; setHour(quarter);
      if (shown.current >= 1) held.current = true;
    }
    s.hour += (live.current - s.hour) * (1 - Math.exp(-delta * 7));
    wash.current = clamp(wash.current + delta / 0.9); s.wash = wash.current; if (wash.current >= 1) s.from = undefined;
    turn.current += (pointer.current - turn.current) * (1 - Math.exp(-delta * 4));
    s.cam = { ...views.room, yaw: views.room.yaw + turn.current * 0.16, pitch: views.room.pitch + 0.02 * Math.sin(time * 0.25) };
    s.finish = finish; s.time = time; s.life = ease(1);
    return s;
  };
  const moment = moments.reduce((found, item) => (hour >= item[0] ? item : found), moments[0])[1];

  return <section className="kd" aria-labelledby="fx-day">
    <div className="kd-grid">
      <div className="kd-copy" data-reveal>
        <span className="fx-eyebrow">Design it for real life</span>
        <h2 id="fx-day">The room your home keeps coming back to.</h2>
        <p>Move through the day and try a finish. Your picks are waiting when you start a request.</p>
        <fieldset><legend>Doors <em>{doorNames[finish.door]}</em></legend><div className="kd-swatches">{Object.keys(doorNames).map((code) => <button key={code} type="button" aria-pressed={finish.door === code} aria-label={doorNames[code]} title={doorNames[code]} onClick={() => pick({ door: code })} style={{ ["--c" as string]: doorColours[code] }} />)}</div></fieldset>
        <fieldset><legend>Worktop <em>{topNames[finish.top]}</em></legend><div className="kd-swatches">{Object.keys(topNames).map((code) => <button key={code} type="button" aria-pressed={finish.top === code} aria-label={topNames[code]} title={topNames[code]} onClick={() => pick({ top: code })} style={{ ["--c" as string]: topColours[code] }} />)}</div></fieldset>
        <a className="fx-btn fx-btn-dark" href="/kitchen">Start with this finish <span aria-hidden="true">→</span></a>
      </div>
      <div className="kd-stage" onPointerMove={(event) => { const box = event.currentTarget.getBoundingClientRect(); pointer.current = event.pointerType === "mouse" ? (event.clientX - box.left) / box.width - 0.5 : 0; }} onPointerLeave={() => { pointer.current = 0; }}>
        <KitchenCanvas className="kd-canvas" frame={frame} still={build} redraw={`${finish.door}|${finish.top}|${hour}`} label={`Drawing of a kitchen with ${doorNames[finish.door]} doors and a ${topNames[finish.top]} worktop.`} />
        <div className="kd-time">
          <output htmlFor="fx-hour"><b>{clock(hour)}</b><span>{moment}</span></output>
          <input id="fx-hour" type="range" min="6" max="22" step="0.25" value={hour} aria-label="Time of day" aria-valuetext={`${clock(hour)}, ${moment}`} onChange={(event) => setTime(Number(event.target.value))} style={{ ["--at" as string]: `${((hour - 6) / 16) * 100}%` }} />
        </div>
      </div>
    </div>
    <small className="kd-note">Drawn by Fixit from set shapes and colours. Real finishes, sizes and prices come with your request.</small>
  </section>;
}
