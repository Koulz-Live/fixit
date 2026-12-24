import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { api } from "./lib/api";
import { supabase } from "./lib/supabase";
import { photos } from "./lib/photos";
import AppSidebar from "./AppSidebar";
import { isDemo } from "./lib/demo";
import KitchenHero from "./motion/KitchenHero";
import KitchenPreview from "./motion/KitchenPreview";
import { StartArt } from "./motion/LineArt";
import { savedFinish } from "./motion/finish";

// Kitchens (install precut units, repairs) and made-to-measure suits on one request engine:
// request -> indicative price band -> generated mockup -> maker quotes -> accept -> job milestones.

type Category = "kitchen" | "suit";
type View = "buyer" | "maker";
type CatalogueItem = { id: string; category: Category; item_type: string; code: string; name: string; description: string; brand: string | null; rate_minor: number | null; low_minor: number | null; high_minor: number | null; factor: number | null; unit: string | null; source: string | null; source_read_on: string | null };
type Quote = { id: string; quoteNumber: string; status: string; subtotalMinor: number; vatMinor: number; totalMinor: number; validUntil: string | null; isMine: boolean; makerName: string; makerArea: string | null; lineItems: { description: string; quantity: number; unit: string; unitPriceMinor: number; lineTotalMinor: number }[]; timeline: string; guarantee: string; paymentTerms: string; notes: string };
type Milestone = { id: string; title: string; description: string; status: string; sequence: number; targetAt: string; evidence: { description: string; path: string | null; createdAt: string }[] };
type PriceBand = { units: number; unitsEstimated: boolean; supplyLow: number; supplyHigh: number; installLow: number; installHigh: number; totalLow: number; totalHigh: number; pricesReadOn: string; basis: { label: string; detail: string; source: string }[] };
type DesignRequest = {
  id: string; requestNumber: number; category: Category; startingPoint: string | null; title: string; description: string; areaLabel: string; wallLengthM: number | null; unitCount: number | null;
  selections: Record<string, string>; measurements: Record<string, number | string>; photoPaths: string[]; priceBand: PriceBand | null; workCard: any; status: string; jobId: string | null;
  createdAt: string; isMine: boolean; buyerName: string; mockups: { id: string; path: string; usedPhoto: boolean; caption?: string }[]; quotes: Quote[];
  job: { id: string; jobNumber: string; status: string; isMaker: boolean; makerName: string; milestones: Milestone[] } | null;
};
type Workspace = { category: Category; maker: { tenantId: string | null; tradingName: string | null; categories: Category[]; area: string | null }; catalogue: CatalogueItem[]; requests: DesignRequest[] };

const BUCKET = "design-media";
const copy = {
  kitchen: { name: "Kitchens", maker: "Installer", aMaker: "an installer", makers: "installers", job: "installation" },
  suit: { name: "Suits", maker: "Tailor", aMaker: "a tailor", makers: "tailors", job: "tailoring" },
} as const;
const startingPoints = [
  { code: "new_install", label: "New kitchen", detail: "I still need to buy precut units and want them fitted" },
  { code: "units_bought", label: "Units already bought", detail: "Precut units are bought and need assembling and fitting" },
  { code: "repair", label: "Repair my kitchen", detail: "Doors, hinges, drawers, edging or worktop need fixing" },
];
const measurementFields = [
  ["height", "Height"], ["chest", "Chest"], ["waist", "Waist"], ["hips", "Hips"], ["shoulder", "Shoulder width"], ["sleeve", "Sleeve length"], ["inseam", "Inside leg"],
] as const;
const provinces = ["Gauteng", "Western Cape", "KwaZulu-Natal", "Eastern Cape", "Free State", "Limpopo", "Mpumalanga", "North West", "Northern Cape"];

const rand = (minor = 0) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 }).format(minor / 100);
const range = (low: number, high: number) => low === high ? rand(low) : `${rand(low)} to ${rand(high)}`;
const date = (value?: string | null) => value ? new Date(value).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "";
const label = (value?: string | null) => (value ?? "").replaceAll("_", " ");
const imageBytes = (dataUrl: string) => Math.floor((dataUrl.split(",")[1]?.length ?? 0) * 0.75);

const errorText: Record<string, string> = {
  MOCKUP_LIMIT_REQUEST: "This request already has two mockups, the most for one request.",
  MOCKUP_LIMIT_DAILY: "You have made six mockups in the last day. Try again tomorrow.",
  MOCKUP_LIMIT_PLATFORM: "Fixit has reached today's mockup limit. Try again tomorrow.",
  MOCKUP_LIMIT_MONTHLY: "Fixit has reached this month's mockup budget.",
  MOCKUP_NOT_FOR_REPAIRS: "Mockups are for new kitchens and bought units, not repairs.",
  OPENAI_NOT_CONFIGURED: "Generated work cards and mockups are not set up on this deployment.",
  INVALID_SELECTION: "One of the choices is no longer available. Pick again.",
  FORBIDDEN: "You don't have access to that.",
  "Failed to fetch": "Fixit couldn't reach the server. Check your connection and try again.",
};
function problem(cause: unknown) {
  const raw = axios.isAxiosError(cause) ? cause.response?.data?.error ?? cause.message : cause instanceof Error ? cause.message : typeof cause === "object" && cause && "message" in cause ? String((cause as any).message) : "Something went wrong";
  const key = Object.keys(errorText).find((code) => String(raw).includes(code));
  return key ? errorText[key] : String(raw);
}

async function optimisePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Use JPG, PNG or WebP photos.");
  if (file.size > 15_000_000) throw new Error("Each photo must be 15 MB or smaller.");
  const source = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => { const element = new Image(); element.onload = () => resolve(element); element.onerror = () => reject(new Error("One of the photos could not be read.")); element.src = source; });
    const scale = Math.min(1, 1536 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    let result = "";
    for (const quality of [0.82, 0.72, 0.62, 0.52]) { result = canvas.toDataURL("image/jpeg", quality); if (imageBytes(result) <= 900_000) break; }
    return result;
  } finally { URL.revokeObjectURL(source); }
}

async function uploadImage(folder: "requests" | "evidence", dataUrl: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in again to upload photos.");
  // Decode in place: the site's Content-Security-Policy blocks fetch() on data: URLs.
  const bytes = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) buffer[i] = bytes.charCodeAt(i);
  const blob = new Blob([buffer], { type: "image/jpeg" });
  const path = `${data.user.id}/${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return path;
}

function useSignedUrls(paths: string[]) {
  const key = paths.join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const list = key ? key.split("|") : [];
    if (!list.length) return;
    let live = true;
    supabase.storage.from(BUCKET).createSignedUrls(list, 3600).then(({ data }) => {
      if (live && data) setUrls(Object.fromEntries(data.filter((item) => item.signedUrl).map((item) => [item.path ?? "", item.signedUrl])));
    });
    return () => { live = false; };
  }, [key]);
  return urls;
}

export default function DesignStudio({ user, signOutPath, category }: { user: { name: string; email: string }; signOutPath: string; category: Category }) {
  const [view, setView] = useState<View>(() => (localStorage.getItem("fixit.design.view") as View) || "buyer");
  const [data, setData] = useState<Workspace | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [composing, setComposing] = useState(false);
  const [startWith, setStartWith] = useState("new_install");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data: workspace, error } = await supabase.rpc("get_design_workspace", { p_category: category });
    if (error) throw error;
    setData(workspace as Workspace);
  }, [category]);
  useEffect(() => { setData(null); setSelected(""); setComposing(false); load().catch((cause) => setMessage(problem(cause))); }, [load]);
  useEffect(() => { localStorage.setItem("fixit.design.view", view); setSelected(""); setComposing(false); }, [view]);

  async function run<T>(task: () => Promise<T>, success?: string) {
    setBusy(true); setMessage("");
    try { const result = await task(); if (success) setMessage(success); await load(); return result; }
    catch (cause) { setMessage(problem(cause)); return undefined; }
    finally { setBusy(false); }
  }

  const isMaker = Boolean(data?.maker.tenantId);
  const mine = useMemo(() => data?.requests.filter((request) => request.isMine) ?? [], [data]);
  const queue = useMemo(() => data?.requests.filter((request) => (Boolean(data.maker.tenantId) && ["open", "quoted"].includes(request.status)) || request.quotes.some((quote) => quote.isMine) || Boolean(request.job?.isMaker)) ?? [], [data]);
  const list = view === "buyer" ? mine : queue;
  const current = list.find((request) => request.id === selected);
  const words = copy[category];

  return <main className="ds-shell fx-app mo-page">
    <AppSidebar user={user} signOutPath={signOutPath} title="I'm here as">
      <div className="fx-side-switch" role="tablist" aria-label="Who you are here">
        <button role="tab" aria-selected={view === "buyer"} className={view === "buyer" ? "active" : ""} onClick={() => setView("buyer")}>Buyer</button>
        <button role="tab" aria-selected={view === "maker"} className={view === "maker" ? "active" : ""} onClick={() => setView("maker")}>{words.maker}</button>
      </div>
    </AppSidebar>
    <div className="ds-page">
    <div className="ds-trust" aria-label="How Fixit works">
      <span><i aria-hidden="true">✓</i>Rough price before quotes</span>
      <span><i aria-hidden="true">✓</i>Compare {words.makers} side by side</span>
      <span><i aria-hidden="true">✓</i>Track every step with photos</span>
    </div>
    {message && <div className="ds-message" role="status">{message}<button aria-label="Dismiss" onClick={() => setMessage("")}>×</button></div>}
    {!data ? <div className="ds-empty" aria-busy="true">Loading…</div>
      : view === "maker" && !isMaker ? <MakerProfile category={category} workspace={data} busy={busy} onSave={(values) => run(async () => { const { error } = await supabase.rpc("set_design_maker_profile", values); if (error) throw error; }, `You're set up as ${words.aMaker}. Open requests show below.`)} />
      : composing ? <NewRequest category={category} catalogue={data.catalogue} busy={busy} initialStart={startWith} onCancel={() => setComposing(false)} onCreate={async (input) => {
          const id = await run(async () => {
            const photoPaths: string[] = [];
            for (const photo of input.photos) photoPaths.push(await uploadImage("requests", photo));
            const { data: created, error } = await supabase.rpc("create_design_request", { ...input.fields, p_photo_paths: photoPaths });
            if (error) throw error;
            return (created as { id: string }).id;
          }, category === "kitchen" ? "Request sent. A work card for the installer is being generated from your photos." : `Request sent to ${words.makers}.`);
          if (id) {
            setComposing(false); setSelected(id);
            if (category === "kitchen" && input.photos.length) api.post("/design-ai", { action: "work_card", requestId: id }, { timeout: 120_000 }).then(load).catch(() => setMessage("Your request was sent, but the work card could not be generated. Installers can still quote."));
          }
        }} />
      : current ? <RequestDetail request={current} view={view} category={category} catalogue={data.catalogue} busy={busy} onBack={() => setSelected("")} run={run} />
      : <RequestList category={category} view={view} requests={list} maker={data.maker} onOpen={setSelected} onNew={(start?: string) => { setStartWith(start ?? "new_install"); setComposing(true); }} />}
    </div>
  </main>;
}

const startTiles = [
  { code: "new_install", title: "New kitchen", line: "Choose your finish and see it in your own room.", art: "cabinets" },
  { code: "units_bought", title: "Units already bought", line: "Flat-pack units assembled, levelled and fitted.", art: "box" },
  { code: "repair", title: "Repairs and touch-ups", line: "Doors, hinges, drawers, edging and worktops.", art: "tools" },
] as const;

function TileArt({ art }: { art: "cabinets" | "box" | "tools" | "suit" }) {
  if (art === "cabinets") return <svg viewBox="0 0 120 80" aria-hidden="true"><rect x="8" y="10" width="104" height="18" rx="2"/><rect x="8" y="44" width="104" height="28" rx="2"/><path d="M8 40h104M34 10v18M60 10v18M86 10v18M34 44v28M60 44v28M86 44v28M28 18v4M54 18v4M80 18v4M106 18v4M28 52h0M30 52v6M56 52v6M82 52v6"/><rect x="66" y="36" width="24" height="4" rx="1"/></svg>;
  if (art === "box") return <svg viewBox="0 0 120 80" aria-hidden="true"><path d="M20 30l40-16 40 16-40 16z"/><path d="M20 30v32l40 16 40-16V30M60 46v32"/><path d="M40 22l40 16"/><rect x="72" y="52" width="16" height="10" rx="1"/></svg>;
  if (art === "tools") return <svg viewBox="0 0 120 80" aria-hidden="true"><rect x="16" y="14" width="48" height="56" rx="2"/><path d="M56 26v6M56 52v6M22 42h12"/><path d="M78 64l22-22M96 30a8 8 0 1 0 8 8l-6-2-2-6z"/><path d="M74 20l14 14-4 4-14-14z"/></svg>;
  return <svg viewBox="0 0 120 80" aria-hidden="true"><path d="M44 8l16 12 16-12 18 8 6 56H20l6-56z"/><path d="M60 20v52M44 8l8 30-8 8M76 8l-8 30 8 8M60 44h0"/><circle cx="60" cy="50" r="1.5"/><circle cx="60" cy="60" r="1.5"/></svg>;
}

function RequestList({ category, view, requests, maker, onOpen, onNew }: { category: Category; view: View; requests: DesignRequest[]; maker: Workspace["maker"]; onOpen: (id: string) => void; onNew: (start?: string) => void }) {
  const words = copy[category];
  return <section className="ds-list">
    {view === "buyer" ? <>
      <div className={`ds-hero ${category === "kitchen" ? "ds-hero-drawn" : "ds-hero-photo"}`} style={category === "kitchen" ? undefined : { ["--fx-hero" as string]: `url("${photos.suit.src}")` }}>
        {category === "kitchen" && <KitchenHero />}
        <span className="ds-eyebrow">{category === "kitchen" ? "Precut units · Installation · Repairs" : "Made to measure"}</span>
        <h1>{category === "kitchen" ? <>Your kitchen,<br />fitted properly.</> : <>A suit made<br />for you.</>}</h1>
        <p>{category === "kitchen" ? "Send photos and rough sizes. See a mockup and a rough price, then compare quotes from local installers." : "Pick a style and fabric, add your measurements, and compare quotes from local tailors."}</p>
        {category === "suit" && <button className="ds-primary" onClick={() => onNew()}>Start a suit request <span aria-hidden="true">→</span></button>}
      </div>
      {category === "kitchen" ? <div className="ds-section"><h2>Where are you starting?</h2><p className="ds-sub">Pick one to begin your request.</p>
        <div className="ds-tiles">{startTiles.map((tile) => <button key={tile.code} className="ds-tile" onClick={() => onNew(tile.code)}><div className="ds-tile-art"><StartArt art={tile.art} /></div><b>{tile.title}</b><small>{tile.line}</small><em>Start <span aria-hidden="true">→</span></em></button>)}</div>
      </div> : <div className="ds-section"><ol className="ds-steps"><li><b>Style and fabric</b><small>Six styles, six fabrics</small></li><li><b>Your measurements</b><small>Guided, in centimetres</small></li><li><b>Compare tailors</b><small>Price, fittings, timeline</small></li><li><b>Fittings tracked</b><small>From first fitting to collection</small></li></ol></div>}
      <div className="ds-section"><h2>My requests</h2></div>
    </> : <div className="ds-hero ds-hero-maker"><span className="ds-eyebrow">{words.maker} desk{maker.tradingName ? ` · ${maker.tradingName}` : ""}{maker.area ? ` · ${maker.area}` : ""}</span><h1>Requests to quote</h1><p>Open {category === "kitchen" ? "kitchen" : "suit"} requests, your quotes and your jobs.</p></div>}
    {requests.length === 0 ? <div className="ds-empty">{view === "buyer" ? "No requests yet. Your requests and quotes will show here." : "No open requests right now."}</div>
      : <div className="ds-cards">{requests.map((request) => {
        const myQuote = request.quotes.find((quote) => quote.isMine);
        return <button key={request.id} className="ds-card" onClick={() => onOpen(request.id)}>
          <div className="ds-card-art" aria-hidden="true"><TileArt art={category === "suit" ? "suit" : request.startingPoint === "repair" ? "tools" : request.startingPoint === "units_bought" ? "box" : "cabinets"} /></div>
          <span className="ds-num">{category === "kitchen" ? "KR" : "SR"}-{String(request.requestNumber).padStart(5, "0")}</span>
          <b>{request.title}</b>
          <small>{[label(request.startingPoint), request.areaLabel].filter(Boolean).join(" · ")}</small>
          <div className="ds-card-foot"><StatusPill status={request.status} />{view === "buyer" ? <em>{request.quotes.filter((quote) => quote.status !== "declined").length} quote(s)</em> : <em>{myQuote ? `Your quote ${rand(myQuote.totalMinor)} · ${myQuote.status}` : "Not quoted yet"}</em>}</div>
        </button>;
      })}</div>}
  </section>;
}

function StatusPill({ status }: { status: string }) {
  return <i className={`ds-pill ds-pill-${status}`}>{label(status)}</i>;
}

function Chips({ items, value, onChange }: { items: CatalogueItem[]; value?: string; onChange: (code: string) => void }) {
  return <div className="ds-chips">{items.map((item) => <button type="button" key={item.code} className={value === item.code ? "active" : ""} onClick={() => onChange(item.code)}>{item.name}{item.rate_minor && item.unit === "per_metre" ? <small>about {rand(item.rate_minor)}/m</small> : null}</button>)}</div>;
}

type NewRequestInput = { photos: string[]; fields: Record<string, unknown> };
function NewRequest({ category, catalogue, busy, initialStart, onCancel, onCreate }: { category: Category; catalogue: CatalogueItem[]; busy: boolean; initialStart?: string; onCancel: () => void; onCreate: (input: NewRequestInput) => void }) {
  const of = (type: string) => catalogue.filter((item) => item.item_type === type);
  const [start, setStart] = useState(initialStart ?? "new_install");
  const [photos, setPhotos] = useState<string[]>([]);
  const [selections, setSelections] = useState<Record<string, string>>((): Record<string, string> => {
    if (category === "suit") return { style: "two_piece", fabric: "navy_wool" };
    // Start with the finish tried out on the home page, if the catalogue still has it.
    const saved = savedFinish(), known = (type: string, code: string | undefined, fallback: string) => code && of(type).some((item) => item.code === code) ? code : fallback;
    return { tier: "budget", door: known("door", saved.door, "white"), worktop: known("worktop", saved.top, "laminate_oak"), handle: known("handle", saved.handle, "bar_steel") };
  });
  const [length, setLength] = useState("3");
  const [units, setUnits] = useState("");
  const [area, setArea] = useState("");
  const [notes, setNotes] = useState("");
  const [title, setTitle] = useState("");
  const [measurements, setMeasurements] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => { window.scrollTo(0, 0); }, []); // the form opens at its first question, not half way down
  const pick = (type: string) => (code: string) => setSelections((current) => ({ ...current, [type]: code }));

  async function choose(files?: FileList | null) {
    if (!files?.length) return;
    if (files.length + photos.length > 4) { setNote("Add up to four photos."); return; }
    try {
      const prepared = [...photos];
      for (const file of Array.from(files)) prepared.push(await optimisePhoto(file));
      setPhotos(prepared); setNote("");
    } catch (cause) { setNote(cause instanceof Error ? cause.message : "The photos could not be prepared."); }
  }

  const needsLength = category === "kitchen" && start === "new_install";
  const valid = consent && (category === "suit" ? Boolean(selections.style && selections.fabric) && measurementFields.some(([key]) => Number(measurements[key]) > 0) : photos.length > 0 && (needsLength ? Number(length) > 0 : Number(length) > 0 || Number(units) > 0));
  const autoTitle = category === "kitchen" ? `${startingPoints.find((item) => item.code === start)?.label}${Number(length) > 0 ? `, ${length}m` : ""}` : `${of("style").find((item) => item.code === selections.style)?.name ?? "Suit"} in ${of("fabric").find((item) => item.code === selections.fabric)?.name ?? ""}`;

  function submit() {
    const kitchenSelections = start === "new_install" || start === "units_bought" ? Object.fromEntries(Object.entries(selections).filter(([key]) => start === "new_install" || key !== "tier")) : {};
    onCreate({ photos, fields: {
      p_category: category, p_starting_point: category === "kitchen" ? start : null, p_title: title.trim() || autoTitle, p_description: notes, p_area_label: area,
      p_wall_length: category === "kitchen" && Number(length) > 0 ? Number(length) : null, p_unit_count: category === "kitchen" && Number(units) > 0 ? Math.round(Number(units)) : null,
      p_selections: category === "kitchen" ? kitchenSelections : selections,
      p_measurements: category === "suit" ? Object.fromEntries(Object.entries(measurements).filter(([, value]) => Number(value) > 0).map(([key, value]) => [key, Number(value)])) : {},
      p_privacy_ack: consent,
    } });
  }

  const nameOf = (type: string, code?: string) => of(type).find((item) => item.code === code)?.name;
  const finish = useMemo(() => ({ door: selections.door ?? "white", top: selections.worktop ?? "laminate_oak", handle: selections.handle ?? "bar_steel" }), [selections.door, selections.worktop, selections.handle]);
  const drawn = category === "kitchen" && start !== "repair";

  return <section className={`ds-form${drawn ? " ds-form-drawn" : ""}`}>
    <button className="ds-back" onClick={onCancel}>← Back</button>
    <h1>{category === "kitchen" ? "New kitchen request" : "New suit request"}</h1>
    {category === "kitchen" ? <>
      <fieldset><legend>1 · What do you need?</legend>
        <div className="ds-starts">{startingPoints.map((item) => <button type="button" key={item.code} className={start === item.code ? "active" : ""} onClick={() => setStart(item.code)}><b>{item.label}</b><small>{item.detail}</small></button>)}</div>
      </fieldset>
      <fieldset><legend>2 · Photos</legend>
        <p className="ds-hint">{start === "repair" ? "Show the damage close up and the whole kitchen." : start === "units_bought" ? "Show the wall where the units go, and the boxed units." : "Show the wall where the kitchen goes, straight on."} Up to four.</p>
        <label className="ds-drop"><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { choose(event.target.files); event.target.value = ""; }} /><b>{photos.length ? "Add another photo" : "Take or choose photos"}</b></label>
        {photos.length > 0 && <div className="ds-thumbs">{photos.map((photo, index) => <figure key={index}><img src={photo} alt={`Photo ${index + 1}`} /><button type="button" onClick={() => setPhotos(photos.filter((_, position) => position !== index))}>Remove</button></figure>)}</div>}
      </fieldset>
      <fieldset><legend>3 · Rough sizes</legend>
        <div className="ds-row"><label>Wall length (metres)<input inputMode="decimal" value={length} onChange={(event) => setLength(event.target.value)} placeholder="e.g. 3" /></label><label>Number of units (if known)<input inputMode="numeric" value={units} onChange={(event) => setUnits(event.target.value)} placeholder="e.g. 8" /></label></div>
        {Number(length) > 12 && <p className="ds-sub" role="status">{length} m is long for one wall. Check it's in metres.</p>}
      </fieldset>
      {drawn && <KitchenPreview length={Number(length)} finish={finish} names={{ door: nameOf("door", selections.door), top: nameOf("worktop", selections.worktop), handle: nameOf("handle", selections.handle) }} />}
      {start !== "repair" && <fieldset><legend>4 · Look and finish</legend>
        {start === "new_install" && <><h3>Unit range</h3><Chips items={of("tier")} value={selections.tier} onChange={pick("tier")} /></>}
        <h3>Doors</h3><Chips items={of("door")} value={selections.door} onChange={pick("door")} />
        <h3>Worktop</h3><Chips items={of("worktop")} value={selections.worktop} onChange={pick("worktop")} />
        <h3>Handles</h3><Chips items={of("handle")} value={selections.handle} onChange={pick("handle")} />
      </fieldset>}
    </> : <>
      <fieldset><legend>1 · Style</legend><Chips items={of("style")} value={selections.style} onChange={pick("style")} /></fieldset>
      <fieldset><legend>2 · Fabric</legend><Chips items={of("fabric")} value={selections.fabric} onChange={pick("fabric")} /></fieldset>
      <fieldset><legend>3 · Measurements (cm)</legend>
        <p className="ds-hint">Measure over a fitted shirt with a soft tape. Height without shoes; chest at the fullest point; waist at your belt line; sleeve from shoulder seam to wrist; inside leg from crotch to ankle. The tailor checks everything at the first fitting.</p>
        <div className="ds-measure">{measurementFields.map(([key, name]) => <label key={key}>{name}<input inputMode="decimal" value={measurements[key] ?? ""} onChange={(event) => setMeasurements({ ...measurements, [key]: event.target.value })} /></label>)}</div>
      </fieldset>
    </>}
    <fieldset><legend>{category === "kitchen" ? (start === "repair" ? "4" : "5") : "4"} · Details</legend>
      <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={autoTitle} /></label>
      <label>Area<input value={area} onChange={(event) => setArea(event.target.value)} placeholder="e.g. Soweto, Gauteng" /></label>
      <label>Anything else<textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={category === "kitchen" ? "e.g. sink must stay where it is, units are Modukitchen" : "e.g. for a wedding in March, slim fit"} /></label>
    </fieldset>
    <label className="ds-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>{category === "kitchen" ? "My photos and details are shared only with Fixit and the installers who quote on this request, and are processed by OpenAI models to generate the work card and mockup. I won't photograph people, ID documents or alarm panels." : "My measurements and details are shared only with Fixit and the tailors who quote on this request."}</span></label>
    {note && <p className="ds-warn">{note}</p>}
    <button className="ds-primary" disabled={busy || !valid} onClick={submit}>{busy ? "Sending…" : "Send request"} →</button>
  </section>;
}

function PriceBandCard({ band }: { band: PriceBand }) {
  const [open, setOpen] = useState(false);
  return <section className="ds-band">
    <span>ROUGH PRICE · INDICATIVE</span>
    <strong>{range(band.totalLow, band.totalHigh)}</strong>
    <dl>
      {band.supplyHigh > 0 && <><dt>Units, worktop and sink</dt><dd>{range(band.supplyLow, band.supplyHigh)}</dd></>}
      <dt>Installation{band.supplyHigh === 0 ? " or repair" : ""} ({band.units} units{band.unitsEstimated ? ", estimated" : ""})</dt><dd>{range(band.installLow, band.installHigh)}</dd>
    </dl>
    <p>Not a quote. Installers send real prices after seeing your photos. Retail prices read {date(band.pricesReadOn)}; {band.installLow === band.installHigh ? "installation is a set rate for a whole kitchen, for now." : "installation and repair rates are placeholders until confirmed."}</p>
    <button className="ds-link" onClick={() => setOpen(!open)}>{open ? "Hide" : "How we worked this out"}</button>
    {open && <ul>{band.basis.map((item) => <li key={item.label}><b>{item.label}:</b> {item.detail}. <small>{item.source}</small></li>)}</ul>}
  </section>;
}

function RequestDetail({ request, view, category, catalogue, busy, onBack, run }: { request: DesignRequest; view: View; category: Category; catalogue: CatalogueItem[]; busy: boolean; onBack: () => void; run: <T>(task: () => Promise<T>, success?: string) => Promise<T | undefined> }) {
  const words = copy[category];
  const paths = [...request.photoPaths, ...request.mockups.map((mockup) => mockup.path), ...(request.job?.milestones.flatMap((milestone) => milestone.evidence.map((item) => item.path).filter(Boolean) as string[]) ?? [])];
  const urls = useSignedUrls(paths);
  const [making, setMaking] = useState(false);
  const name = (type: string) => catalogue.find((item) => item.item_type === type && item.code === request.selections[type])?.name;
  const liveQuotes = request.quotes.filter((quote) => quote.status !== "declined" || !request.isMine);
  const canMock = request.isMine && ["open", "quoted"].includes(request.status) && request.startingPoint !== "repair" && request.mockups.length < 2;
  const myQuote = request.quotes.find((quote) => quote.isMine && quote.status !== "withdrawn");

  async function makeMockup() {
    setMaking(true);
    await run(() => api.post("/design-ai", { action: "mockup", requestId: request.id }, { timeout: 130_000 }), "Mockup ready. It's an illustration, not a design the installer has checked.");
    setMaking(false);
  }

  return <section className="ds-detail">
    <button className="ds-back" onClick={onBack}>← All requests</button>
    <header><span className="ds-num">{category === "kitchen" ? "KR" : "SR"}-{String(request.requestNumber).padStart(5, "0")} · {date(request.createdAt)}{!request.isMine ? ` · ${request.buyerName}` : ""}</span><h1>{request.title}</h1><div className="ds-tags"><StatusPill status={request.status} />{request.startingPoint && <i>{label(request.startingPoint)}</i>}{request.wallLengthM && <i>{request.wallLengthM}m wall</i>}{request.unitCount && <i>{request.unitCount} units</i>}{request.areaLabel && <i>{request.areaLabel}</i>}</div></header>

    <div className="ds-grid">
      <div>
        {request.photoPaths.length > 0 && <div className="ds-gallery">{request.photoPaths.map((path) => urls[path] ? <img key={path} src={urls[path]} alt="Buyer's photo" /> : <div key={path} className="ds-ph" />)}</div>}
        <section className="ds-specs">
          {Object.keys(request.selections).length > 0 && <dl>{Object.keys(request.selections).map((key) => <div key={key}><dt>{label(key === "tier" ? "unit range" : key)}</dt><dd>{name(key) ?? request.selections[key]}</dd></div>)}</dl>}
          {Object.keys(request.measurements ?? {}).length > 0 && <dl>{measurementFields.filter(([key]) => request.measurements[key]).map(([key, title]) => <div key={key}><dt>{title}</dt><dd>{String(request.measurements[key])} cm</dd></div>)}</dl>}
          {request.description && <p>{request.description}</p>}
        </section>
        {(request.mockups.length > 0 || canMock) && <section className="ds-mockups">
          <span>{isDemo() ? "SAMPLE MOCKUP · ILLUSTRATION ONLY" : "MODEL-GENERATED MOCKUP · ILLUSTRATION ONLY"}</span>
          {request.mockups.map((mockup) => urls[mockup.path] ? <figure key={mockup.id}><img src={urls[mockup.path]} alt={mockup.caption ? "Sample mockup drawing" : category === "kitchen" ? "Model-generated mockup of the fitted kitchen" : "Model-generated picture of the chosen suit"} /><figcaption>{mockup.caption ?? (category === "kitchen" ? "Generated by an OpenAI image model from your photo and choices. Final units, layout and sizes come from the installer." : "Generated by an OpenAI image model from your style and fabric choices. Not a picture of you.")}</figcaption></figure> : <div key={mockup.id} className="ds-ph ds-ph-wide" />)}
          {canMock && <button className="ds-secondary" disabled={busy || making} onClick={makeMockup}>{making ? "Making your mockup (up to a minute)…" : request.mockups.length ? "Make another version" : category === "kitchen" ? "See it in my kitchen" : "See this suit"}</button>}
        </section>}
      </div>
      <div>
        {request.priceBand && <PriceBandCard band={request.priceBand} />}
        {request.workCard && <WorkCard card={request.workCard} />}
        {request.category === "kitchen" && !request.workCard && request.photoPaths.length > 0 && request.status === "open" && <p className="ds-hint">The work card for installers appears here once it has been generated from the photos.</p>}
      </div>
    </div>

    {request.job ? <JobPanel request={request} urls={urls} busy={busy} run={run} />
      : view === "buyer" ? <section className="ds-quotes">
        <span>QUOTES FROM {words.makers.toUpperCase()}</span>
        {liveQuotes.length === 0 ? <p className="ds-hint">No quotes yet. {words.makers[0].toUpperCase() + words.makers.slice(1)} on Fixit can see this request now.</p>
          : <div className="ds-compare">{liveQuotes.map((quote, index) => <article key={quote.id} className={index === 0 && liveQuotes.length > 1 ? "ds-best" : ""}>
            {index === 0 && liveQuotes.length > 1 && <em>Lowest total</em>}
            <h3>{quote.makerName}</h3><small>{quote.makerArea ?? ""}</small>
            <strong>{rand(quote.totalMinor)}</strong><small>{quote.vatMinor > 0 ? `incl. VAT ${rand(quote.vatMinor)}` : "no VAT charged"}</small>
            <dl><dt>Timeline</dt><dd>{quote.timeline || "—"}</dd><dt>Guarantee</dt><dd>{quote.guarantee || "—"}</dd><dt>Payment</dt><dd>{quote.paymentTerms || "—"}</dd>{quote.validUntil && <><dt>Valid until</dt><dd>{date(quote.validUntil)}</dd></>}</dl>
            <ul>{quote.lineItems.map((item, position) => <li key={position}><span>{item.quantity} × {item.description}</span><b>{rand(item.lineTotalMinor)}</b></li>)}</ul>
            {quote.notes && <p>{quote.notes}</p>}
            <button className="ds-primary" disabled={busy || quote.status !== "submitted"} onClick={() => run(async () => { const { error } = await supabase.rpc("accept_design_quote", { p_quote_id: quote.id }); if (error) throw error; }, `Quote accepted. ${quote.makerName} has the job.`)}>Accept this quote</button>
          </article>)}</div>}
        {["open", "quoted"].includes(request.status) && <button className="ds-link ds-danger" disabled={busy} onClick={() => { if (confirm("Cancel this request? Quotes on it will be declined.")) run(async () => { const { error } = await supabase.rpc("cancel_design_request", { p_request_id: request.id }); if (error) throw error; }, "Request cancelled."); }}>Cancel request</button>}
      </section>
      : <QuoteForm request={request} category={category} catalogue={catalogue} myQuote={myQuote} busy={busy} run={run} />}
  </section>;
}

function WorkCard({ card }: { card: any }) {
  const list = (title: string, items?: string[]) => items?.length ? <><h4>{title}</h4><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></> : null;
  return <section className="ds-workcard">
    <span>{card.demo ? "SAMPLE WORK CARD" : "MODEL-GENERATED WORK CARD"} · INSTALLER CHECKS ON SITE</span>
    <h3>{card.title}</h3><p>{card.scope}</p>
    {card.unitsToFit?.length > 0 && <><h4>Units to fit</h4><ul>{card.unitsToFit.map((item: any, index: number) => <li key={index}>{item.quantity ? `${item.quantity} × ` : ""}{item.item}{item.note ? ` (${item.note})` : ""}</li>)}</ul></>}
    {card.fixingsAndConsumables?.length > 0 && <><h4>Fixings and consumables</h4><ul>{card.fixingsAndConsumables.map((item: any, index: number) => <li key={index}>{item.quantity ? `${item.quantity} ` : ""}{item.item}{item.note ? ` (${item.note})` : ""}</li>)}</ul></>}
    {list("Touch-ups", card.touchUps)}{list("Check on site", card.installerSiteChecks)}{list("Questions for the buyer", card.questionsForBuyer)}
    <small>{card.demo ? "Written for the demo. No language model was called." : `Drafted by an OpenAI language model from the photos. Model-reported confidence ${Math.round(Number(card.confidence ?? 0) * 100)}%, not a measured accuracy.`}</small>
  </section>;
}

type Line = { description: string; quantity: string; unit: string; unitPrice: string };
function QuoteForm({ request, category, catalogue, myQuote, busy, run }: { request: DesignRequest; category: Category; catalogue: CatalogueItem[]; myQuote?: Quote; busy: boolean; run: <T>(task: () => Promise<T>, success?: string) => Promise<T | undefined> }) {
  const fromBand = (): Line[] => {
    if (category === "suit") return [{ description: `${request.title}, made to measure`, quantity: "1", unit: "suit", unitPrice: "" }, { description: "Fittings and alterations", quantity: "2", unit: "fitting", unitPrice: "" }];
    const units = request.unitCount ?? request.priceBand?.units ?? 8;
    // Rates come from the catalogue: a fixed amount for a whole kitchen, or a rate per unit for repairs.
    const rate = (code: string) => { const minor = catalogue.find((item) => item.item_type === "rate" && item.code === code)?.rate_minor; return minor ? String(minor / 100) : ""; };
    const whole = request.startingPoint !== "repair" && rate("install_per_kitchen");
    const lines: Line[] = [whole ? { description: `Fit the whole kitchen: ${units} units, worktop, touch-ups and clean-up`, quantity: "1", unit: "kitchen", unitPrice: whole } : { description: request.startingPoint === "repair" ? "Repairs and adjustments" : "Assemble, level and fix units", quantity: String(units), unit: "unit", unitPrice: rate("install_per_unit") }];
    if (whole) return lines; // one fixed amount covers the lot; the installer can still add lines
    if (request.startingPoint !== "repair") lines.push({ description: "Fit worktop and cut-outs", quantity: "1", unit: "job", unitPrice: "" });
    lines.push({ description: "Touch-ups, edging and clean-up", quantity: "1", unit: "job", unitPrice: "" });
    return lines;
  };
  const [lines, setLines] = useState<Line[]>(() => myQuote ? myQuote.lineItems.map((item) => ({ description: item.description, quantity: String(item.quantity), unit: item.unit, unitPrice: String(item.unitPriceMinor / 100) })) : fromBand());
  const [vat, setVat] = useState(myQuote ? myQuote.vatMinor > 0 : false);
  const [timeline, setTimeline] = useState(myQuote?.timeline ?? (category === "kitchen" ? "2 working days once units are on site" : "3 weeks, two fittings"));
  const [guarantee, setGuarantee] = useState(myQuote?.guarantee ?? (category === "kitchen" ? "12 months on workmanship" : "Free alterations for 3 months"));
  const [payment, setPayment] = useState(myQuote?.paymentTerms ?? `50% deposit, balance on handover.${isDemo() ? "" : " Paid directly, not through the app."}`);
  const [validUntil, setValidUntil] = useState(() => myQuote?.validUntil?.slice(0, 10) ?? new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState(myQuote?.notes ?? "");
  const subtotal = lines.reduce((sum, line) => sum + Math.round(Number(line.quantity) * Number(line.unitPrice) * 100 || 0), 0);
  const total = subtotal + (vat ? Math.round(subtotal * 0.15) : 0);
  const valid = lines.length > 0 && lines.every((line) => line.description.trim().length > 1 && Number(line.quantity) > 0 && Number(line.unitPrice) >= 0 && line.unitPrice !== "");
  const patch = (index: number, key: keyof Line, value: string) => setLines(lines.map((line, position) => position === index ? { ...line, [key]: value } : line));
  const closed = !["open", "quoted"].includes(request.status);

  return <section className="ds-quoteform">
    <span>{myQuote ? `YOUR QUOTE ${myQuote.quoteNumber} · ${label(myQuote.status).toUpperCase()}` : "YOUR QUOTE"}</span>
    {closed ? <p className="ds-hint">{myQuote?.status === "declined" ? "The buyer chose another quote." : "This request is closed."}</p> : <>
      <p className="ds-hint">For each line, give the quantity, then the price each in rand.</p>
      <div className="ds-lines">{lines.map((line, index) => <div key={index} className="ds-line">
        <input aria-label="Description" value={line.description} onChange={(event) => patch(index, "description", event.target.value)} placeholder="Work or item" />
        <input aria-label="Quantity" inputMode="decimal" value={line.quantity} onChange={(event) => patch(index, "quantity", event.target.value)} />
        <input aria-label="Price each (R)" inputMode="decimal" value={line.unitPrice} onChange={(event) => patch(index, "unitPrice", event.target.value)} placeholder="R each" />
        <b>{rand(Math.round(Number(line.quantity) * Number(line.unitPrice) * 100 || 0))}</b>
        <button type="button" aria-label="Remove line" onClick={() => setLines(lines.filter((_, position) => position !== index))}>×</button>
      </div>)}</div>
      <div className="ds-row"><button type="button" className="ds-link" onClick={() => setLines([...lines, { description: "", quantity: "1", unit: "each", unitPrice: "" }])}>+ Add line</button>{category === "kitchen" && <button type="button" className="ds-link" onClick={() => setLines(fromBand())}>Start again from the rough price</button>}</div>
      <label className="ds-check"><input type="checkbox" checked={vat} onChange={(event) => setVat(event.target.checked)} /> I'm VAT registered (add 15%)</label>
      <div className="ds-totals"><span>Subtotal</span><b>{rand(subtotal)}</b>{vat && <><span>VAT 15%</span><b>{rand(Math.round(subtotal * 0.15))}</b></>}<span>Total</span><strong>{rand(total)}</strong></div>
      <label>Timeline<input value={timeline} onChange={(event) => setTimeline(event.target.value)} /></label>
      <label>Guarantee<input value={guarantee} onChange={(event) => setGuarantee(event.target.value)} /></label>
      <label>Payment terms<input value={payment} onChange={(event) => setPayment(event.target.value)} /></label>
      <label>Valid until<input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></label>
      <label>Note to the buyer<textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What's included and what isn't" /></label>
      <button className="ds-primary" disabled={busy || !valid} onClick={() => run(async () => {
        const { error } = await supabase.rpc("submit_design_quote", { p_request_id: request.id, p_line_items: lines.map((line) => ({ description: line.description, quantity: Number(line.quantity), unit: line.unit, unitPriceMinor: Math.round(Number(line.unitPrice) * 100) })), p_vat_rate: vat ? 0.15 : 0, p_timeline: timeline, p_guarantee: guarantee, p_payment_terms: payment, p_valid_until: validUntil, p_notes: notes });
        if (error) throw error;
      }, myQuote ? "Quote updated and sent to the buyer." : "Quote sent to the buyer.")}>{myQuote ? "Send updated quote" : "Send quote"} · {rand(total)} →</button>
    </>}
  </section>;
}

function JobPanel({ request, urls, busy, run }: { request: DesignRequest; urls: Record<string, string>; busy: boolean; run: <T>(task: () => Promise<T>, success?: string) => Promise<T | undefined> }) {
  const job = request.job!;
  const accepted = request.quotes.find((quote) => quote.status === "accepted");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const next = job.milestones.find((milestone) => milestone.status !== "completed");
  return <section className="ds-job">
    <span>JOB {job.jobNumber} · {label(job.status).toUpperCase()}</span>
    <h2>{job.isMaker ? "Your job" : `${job.makerName} has the job`}{accepted ? ` · ${rand(accepted.totalMinor)}` : ""}</h2>
    {accepted && <p className="ds-hint">{accepted.paymentTerms} No payments go through Fixit yet.</p>}
    <ol>{job.milestones.map((milestone) => <li key={milestone.id} className={milestone.status === "completed" ? "done" : milestone.id === next?.id ? "now" : ""}>
      <div><b>{milestone.title}</b><small>{milestone.status === "completed" ? "Done" : `Target ${date(milestone.targetAt)}`}</small></div>
      {milestone.evidence.map((item, index) => <div key={index} className="ds-evidence">{item.path && urls[item.path] && <img src={urls[item.path]} alt="Job evidence" />}<p>{item.description}</p></div>)}
      {job.isMaker && milestone.id === next?.id && <div className="ds-complete">
        <input placeholder="Note for the buyer (optional)" value={notes[milestone.id] ?? ""} onChange={(event) => setNotes({ ...notes, [milestone.id]: event.target.value })} />
        <label className="ds-drop ds-drop-small"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => { const file = event.target.files?.[0]; if (file) setPhotos({ ...photos, [milestone.id]: await optimisePhoto(file) }); }} /><span>{photos[milestone.id] ? "Photo added ✓" : "Add a photo"}</span></label>
        <button className="ds-primary" disabled={busy} onClick={() => run(async () => {
          const path = photos[milestone.id] ? await uploadImage("evidence", photos[milestone.id]) : null;
          const { error } = await supabase.rpc("complete_design_milestone", { p_milestone_id: milestone.id, p_note: notes[milestone.id] ?? "", p_photo_path: path });
          if (error) throw error;
        }, `${milestone.title}: done.`)}>Mark done</button>
      </div>}
    </li>)}</ol>
  </section>;
}

function MakerProfile({ category, workspace, busy, onSave }: { category: Category; workspace: Workspace; busy: boolean; onSave: (values: Record<string, unknown>) => void }) {
  const words = copy[category];
  const [name, setName] = useState(() => {
    // Don't suggest the auto-made "<person> Artisan Services" name: buyers see this name on quotes.
    const current = workspace.maker.tradingName ?? "";
    return / Artisan Services$/.test(current) ? "" : current;
  });
  const [categories, setCategories] = useState<Category[]>(() => Array.from(new Set([...(workspace.maker.categories ?? []), category])));
  const [province, setProvince] = useState("Gauteng");
  const [city, setCity] = useState("");
  const toggle = (value: Category) => setCategories(categories.includes(value) ? categories.filter((item) => item !== value) : [...categories, value]);
  return <section className="ds-form">
    <h1>Quote as {words.aMaker}</h1>
    <p className="ds-hint">Set up your business once. Buyers see your trading name and area on each quote.</p>
    <label>Trading name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Thabo's Kitchen Fitting" /></label>
    <fieldset><legend>What you quote for</legend>
      <label className="ds-check"><input type="checkbox" checked={categories.includes("kitchen")} onChange={() => toggle("kitchen")} /> Kitchen installation and repairs</label>
      <label className="ds-check"><input type="checkbox" checked={categories.includes("suit")} onChange={() => toggle("suit")} /> Tailoring</label>
    </fieldset>
    <div className="ds-row"><label>Province<select value={province} onChange={(event) => setProvince(event.target.value)}>{provinces.map((item) => <option key={item}>{item}</option>)}</select></label><label>Town or suburb<input value={city} onChange={(event) => setCity(event.target.value)} /></label></div>
    <button className="ds-primary" disabled={busy || name.trim().length < 2 || !categories.includes(category)} onClick={() => onSave({ p_trading_name: name, p_categories: categories, p_province: province, p_city: city })}>Save and see requests →</button>
  </section>;
}
