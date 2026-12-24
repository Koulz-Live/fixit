import type { ReactNode } from "react";

// Line drawings that draw themselves (pathLength is 1, so one CSS rule covers every line).
const L = ({ d, at = 0, className }: { d: string; at?: number; className?: string }) => <path d={d} pathLength={1} className={`la-line${className ? ` ${className}` : ""}`} style={{ ["--d" as string]: `${at}s` }} />;
const Sheet = ({ children, name, box = "0 0 320 220" }: { children: ReactNode; name: string; box?: string }) => <svg viewBox={box} className={`la la-${name}`} aria-hidden="true" focusable="false">{children}</svg>;

/** Where a kitchen request starts. On hover the doors open, the flat-pack becomes a unit, the dropped door is re-hung. */
export function StartArt({ art }: { art: "cabinets" | "box" | "tools" }) {
  if (art === "cabinets") return <Sheet name="cabinets">
    <L d="M30 34H290V88H30Z" /><L d="M30 126H290" at={0.3} /><L d="M30 133H290V194H30Z" at={0.4} /><L d="M30 200H290" at={0.5} />
    {[30, 95, 160, 225].map((x, i) => <g key={x}><rect className="la-in" x={x + 4} y="38" width="57" height="46" /><path className="la-shelf" d={`M${x + 4} 62h57M${x + 14} 62v-12h9v12M${x + 30} 62v-8h14v8`} /><g className="la-door" style={{ transformOrigin: `${i % 2 ? x + 62 : x + 3}px 61px`, ["--i" as string]: i }}><rect x={x + 3} y="37" width="59" height="48" /><path d={`M${i % 2 ? x + 11 : x + 54} 68v9`} /></g></g>)}
    {[30, 95, 160, 225].map((x, i) => <g key={x} className="la-drawer" style={{ ["--i" as string]: i }}><rect x={x + 3} y="137" width="59" height="17" /><path d={`M${x + 24} 145h18`} /></g>)}
    {[30, 95, 160, 225].map((x) => <path key={x} d={`M${x + 3} 158h59v32h-59zM${x + 27} 166h11`} />)}
  </Sheet>;
  if (art === "box") return <Sheet name="box">
    <g className="la-pack"><path d="M80 78 160 46 240 78 160 110Z" /><path d="M80 78V160L160 194 240 160V78M160 110V194" /><path d="M120 62 200 94" /><path d="M182 158h30v-18h-30z" transform="skewY(-22) translate(0 74)" /></g>
    <g className="la-unit"><path className="la-side" d="M96 52V188" /><path className="la-side la-side-r" d="M224 52V188" /><path className="la-lid" d="M90 46H230V54H90Z" /><path className="la-base" d="M96 182H224V190H96Z" /><path className="la-shelves" d="M96 96H224M96 140H224" /></g>
  </Sheet>;
  return <Sheet name="tools">
    <path d="M96 30H224V194H96Z" /><path d="M96 112H224" /><g className="la-hang"><rect x="100" y="34" width="120" height="74" /><path d="M208 84v14" /><circle cx="106" cy="46" r="3" /><circle cx="106" cy="96" r="3" /></g><path d="M100 116h120v74h-120zM208 126v14" />
    <g className="la-driver"><path d="M44 92 78 60M78 60l8-3-3 8" /><path d="M24 112 44 92l7 7-20 20a5 5 0 0 1-7-7z" /></g><path className="la-plumb" d="M252 34V160M247 160h10l-5 16z" />
  </Sheet>;
}

/** The dashboard: a house plan with the kitchen at its centre, and the four steps of a job walked through it. */
export function JobPlan() {
  return <div className="jp"><svg viewBox="0 0 520 360" role="img" aria-label="Floor plan of a home. A route enters at the front door and passes four points, search, quote, appoint and verify, ending in the kitchen.">
    <g className="jp-room"><rect x="286" y="28" width="206" height="176" /></g>
    <g className="jp-wall"><L d="M28 28H492V332H300" /><L d="M240 332H28V28" at={0.1} /><L d="M286 28V86M286 138V204H372M424 204H492" at={0.5} /><L d="M28 204H120M172 204H286" at={0.6} /><L d="M286 204V236M286 288V332" at={0.7} /></g>
    <g className="jp-thin">
      <L d="M240 332A60 60 0 0 1 300 332" at={0.9} /><L d="M286 86A52 52 0 0 0 234 138H286" at={0.9} /><L d="M120 204A52 52 0 0 1 172 256V204" at={1} /><L d="M372 204A52 52 0 0 1 424 256V204" at={1} />
      <L d="M296 38H482V66H324V120H296Z" at={1.1} /><L d="M344 42h26v18h-26zM398 40h34v22h-34zM302 82h16v26h-16z" at={1.3} /><L d="M366 112H460V150H366Z" at={1.3} />
      <L d="M52 52h92v36H52zM52 64h92M196 48h66v14h-66z" at={1.2} /><L d="M52 232h70v78H52zM60 238h54v16H60z" at={1.3} /><L d="M196 118a22 22 0 1 0 .1 0" at={1.3} /><L d="M408 262h60v46h-60z" at={1.3} />
      {[382, 412, 442].map((x) => <circle key={x} cx={x} cy="164" r="7" />)}
    </g>
    <path className="jp-route-bed" d="M270 352V262H206V160H262C290 160 270 112 312 112H340C352 112 352 92 372 92H414" /><path className="jp-route" pathLength={1} d="M270 352V262H206V160H262C290 160 270 112 312 112H340C352 112 352 92 372 92H414" />
    {[[270, 300, "1", "Search", "end"], [206, 236, "2", "Quote", "start"], [240, 160, "3", "Appoint", "middle"], [414, 92, "4", "Verify", "start"]].map(([x, y, n, text, anchor], i) => <g key={n} className="jp-stop" style={{ ["--d" as string]: `${1.5 + i * 0.45}s` }}><circle cx={x} cy={y} r="13" /><text x={x} y={Number(y) + 4.5} textAnchor="middle">{n}</text><text className="jp-name" x={anchor === "start" ? Number(x) + 20 : anchor === "end" ? Number(x) - 20 : x} y={anchor === "middle" ? Number(y) + 32 : Number(y) + 5} textAnchor={anchor as "start"}>{text}</text></g>)}
    <text className="jp-label" x="389" y="194" textAnchor="middle">KITCHEN</text>
  </svg></div>;
}

/** Repairs desk: one cupboard, drawn for the kind of work chosen. */
export function WorkArt({ type }: { type: string }) {
  const kind = ["repair", "assembly", "installation", "repair_and_installation"].includes(type) ? type : "repair";
  const words: Record<string, [string, string]> = {
    repair: ["Repair", "The broken part is put right and set back level."],
    assembly: ["Assembly", "Loose panels close up into one square unit."],
    installation: ["Fitted installation", "The piece lifts to its marks and the bubble centres."],
    repair_and_installation: ["Repair + installation", "First the broken part is put right, then the piece goes up level."],
  };
  const [title, line] = words[kind];
  return <figure className={`wa wa-${kind}`} key={kind}>
    <svg viewBox="0 0 420 300" role="img" aria-label={`Drawing: ${line}`}>
      <g className="wa-guide"><path d="M20 268H400" /><path d="M70 40V268M350 40V268" strokeDasharray="3 5" /><path d="M110 62H310" strokeDasharray="6 5" className="wa-mark" /></g>
      <g className="wa-unit">
        <path className="wa-panel wa-back" d="M130 72H290V232H130Z" />
        <path className="wa-panel wa-left" d="M122 64H134V240H122Z" /><path className="wa-panel wa-right" d="M286 64H298V240H286Z" />
        <path className="wa-panel wa-top" d="M118 56H302V68H118Z" /><path className="wa-panel wa-bottom" d="M122 232H298V244H122Z" />
        <path className="wa-panel wa-shelf" d="M134 148H286V156H134Z" />
        <g className="wa-pots"><path d="M150 148v-22h18v22zM176 148c0-16 26-16 26 0zM228 148v-34h12v34zM246 148v-24h16v24z" /><path d="M152 232v-30h34v30zM200 232c0-24 40-24 40 0z" /></g>
        <g className="wa-door"><rect x="134" y="70" width="75" height="160" /><rect x="144" y="82" width="55" height="136" /><circle cx="199" cy="152" r="3.4" /></g>
        <g className="wa-door-2"><rect x="211" y="70" width="75" height="160" /><rect x="221" y="82" width="55" height="136" /><circle cx="221" cy="152" r="3.4" /></g>
      </g>
      <g className="wa-screws"><path d="M96 90h16M96 86v8M96 214h16M96 210v8M324 90h-16M324 86v8M324 214h-16M324 210v8" /></g>
      <g className="wa-level"><rect x="140" y="30" width="140" height="16" rx="3" /><rect className="wa-vial" x="190" y="33" width="40" height="10" rx="5" /><path d="M203 33v10M217 33v10" /><ellipse className="wa-bubble" cx="210" cy="38" rx="5" ry="3.2" /></g>
    </svg>
    <figcaption><b>{title}</b><span>{line}</span></figcaption>
  </figure>;
}
