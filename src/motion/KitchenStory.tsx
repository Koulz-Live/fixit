import { useRef, useState } from "react";
import KitchenCanvas, { motionOff } from "./KitchenCanvas";
import { clamp, defaultScene, storyScene } from "./kitchenScene";

// "How Fixit works", told by one drawing. The four steps are the app's own, and each has something in the
// drawing that stands for it: a tape for the sizes, a plan that becomes units for the mockup,
// three open drawers for three quotes, and a spirit level for a job that is checked before it is done.
const steps = [
  { title: "Send photos and sizes", line: "A few photos and rough measurements are enough to start.", from: 0, still: 0.17 },
  { title: "See a mockup and a rough price", line: "An image-generation model shows the finish in your room, with a price range.", from: 0.23, still: 0.6 },
  { title: "Compare local quotes", line: "Installers quote on the same clear brief, so you can weigh them side by side.", from: 0.6, still: 0.74 },
  { title: "Accept and track the job", line: "Every step, photo and quote stays in one place until the last unit is level.", from: 0.79, still: 1 },
];
const label = "Drawing of a kitchen: the room is measured, units rise from the floor plan and take their finish, three drawers open with a quote in each, and the finished kitchen is lit for the evening.";

export default function KitchenStory() {
  const section = useRef<HTMLElement>(null), scene = useRef(defaultScene()), shown = useRef(-1);
  const [active, setActive] = useState(0);
  const [pinned] = useState(() => !motionOff());

  const frame = (time: number, delta: number) => {
    const box = section.current?.getBoundingClientRect();
    if (!box) return null;
    const target = clamp(-box.top / Math.max(1, box.height - window.innerHeight));
    const gap = target - shown.current;
    if (shown.current < 0) shown.current = target; else if (Math.abs(gap) < 0.0005) { if (scene.current.life <= 0 || shown.current < 0.88) return null; } else shown.current += gap * (1 - Math.exp(-delta * 8));
    const p = shown.current, step = steps.reduce((found, item, index) => (p >= item.from ? index : found), 0);
    setActive(step); // React skips the update when the step has not changed
    scene.current.time = time;
    return storyScene(p, scene.current);
  };

  if (!pinned) return <section className="ks ks-still fx-section" aria-labelledby="fx-how">
    <div className="fx-section-head"><h2 id="fx-how">How Fixit works</h2><p>Clear from the first photo to the final fitting.</p></div>
    <ol className="ks-stills">{steps.map((step, index) => <li key={step.title}><KitchenCanvas frame={() => null} still={() => storyScene(step.still, defaultScene())} label={`Drawing for step ${index + 1}: ${step.title}`} /><span>{index + 1}</span><b>{step.title}</b><small>{step.line}</small></li>)}</ol>
  </section>;

  return <section className="ks" ref={section} aria-labelledby="fx-how">
    <div className="ks-pin">
      <div className="ks-copy">
        <span className="fx-eyebrow">From floor plan to first supper</span>
        <h2 id="fx-how">How Fixit works</h2>
        <ol>{steps.map((step, index) => <li key={step.title} className={index === active ? "now" : index < active ? "done" : ""} aria-current={index === active ? "step" : undefined}><i aria-hidden="true">{index + 1}</i><div><b>{step.title}</b><p>{step.line}</p></div></li>)}</ol>
        <small className="ks-note">Illustration drawn by Fixit. Your own mockup is made from your photos.</small>
      </div>
      <KitchenCanvas className="ks-canvas" frame={frame} still={() => storyScene(0, scene.current)} label={label} />
    </div>
  </section>;
}
