import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { api } from "./lib/api";

type Mode = "client" | "artisan";
type WorkType = "repair" | "assembly" | "installation" | "repair_and_installation";

const workTypeLabels: Record<WorkType, string> = {
  repair: "Repair",
  assembly: "Assembly",
  installation: "Fitted installation",
  repair_and_installation: "Repair + installation",
};

const money = (n = 0) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" }).format(n / 100);
const error = (e: unknown) => axios.isAxiosError(e) ? e.response?.data?.error ?? e.message : "Action failed";
const imageBytes = (dataUrl: string) => Math.floor((dataUrl.split(",")[1]?.length ?? 0) * 0.75);

async function optimisePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Use JPG, PNG or WebP photos.");
  if (file.size > 12_000_000) throw new Error("Each source photo must be 12 MB or smaller.");
  const source = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("One of the photos could not be read."));
      element.src = source;
    });
    const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    let result = "";
    for (const quality of [0.82, 0.72, 0.62, 0.52]) {
      result = canvas.toDataURL("image/jpeg", quality);
      if (imageBytes(result) <= 850_000) break;
    }
    return result;
  } finally {
    URL.revokeObjectURL(source);
  }
}

export default function FurnitureWorkStudio({ user, signOutPath }: { user: { name: string; email: string }; signOutPath: string }) {
  const [data, setData] = useState<any>({ projects: [], bomItems: [], milestones: [] });
  const [mode, setMode] = useState<Mode>("client");
  const [workType, setWorkType] = useState<WorkType>("repair");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [result, setResult] = useState<any>();
  const [items, setItems] = useState<any[]>([]);
  const load = useCallback(async () => {
    const { data: workspace } = await api.get("/furniture");
    setData(workspace);
    setSelected((value: string) => value || workspace.projects?.[0]?.id || "");
  }, []);

  useEffect(() => { load().catch((cause) => setMessage(error(cause))); }, [load]);
  const project = useMemo(() => data.projects?.find((item: any) => item.id === selected), [data, selected]);
  useEffect(() => {
    if (project) setItems(data.bomItems.filter((item: any) => item.bom_id === project.bom_id).map((item: any) => ({
      ...item,
      unitCost: item.unit_cost_minor / 100,
      itemName: item.item_name,
      wastePercent: item.waste_percent,
      supplierNote: item.supplier_note,
    })));
  }, [project, data.bomItems]);

  async function choosePhotos(files?: FileList | null) {
    if (!files?.length) return;
    if (files.length > 4) return setMessage("Choose no more than four photos for one work request.");
    setBusy(true);
    setMessage("");
    try {
      const prepared: string[] = [];
      for (const file of Array.from(files)) prepared.push(await optimisePhoto(file));
      if (prepared.reduce((total, photo) => total + imageBytes(photo), 0) > 3_100_000) throw new Error("The combined photos remain too large. Choose fewer photos.");
      setPhotos(prepared);
      setMessage(`${prepared.length} guided photo${prepared.length === 1 ? "" : "s"} ready for analysis.`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The photos could not be prepared.");
    }
    setBusy(false);
  }

  async function analyze() {
    setBusy(true);
    setMessage("");
    try {
      const { data: generated } = await api.post("/furniture-work-ai", { description, photos, workType });
      setResult(generated.result);
      setItems(generated.result.billOfMaterials.map((item: any) => ({ ...item, unitCost: 0 })));
      await load();
      setSelected(generated.artifact.projectId);
      setMessage("AI work card created. A verified artisan must confirm the site, measurements, supplied parts, fixings and safety before quoting.");
    } catch (cause) {
      setMessage(error(cause));
    }
    setBusy(false);
  }

  async function act(action: string, payload: any) {
    setBusy(true);
    setMessage("");
    try {
      const { data: response } = await api.post("/furniture", { action, ...payload });
      setMessage(action === "approve_bom" ? `Official quote ${response.result.quoteNumber} sent to the client.` : action === "accept_quote" ? `Quote accepted. Job ${response.result.jobNumber} created from the approved work card.` : action === "complete_job" ? `Work completed. Invoice ${response.result.invoiceNumber} issued and posted to the ledger.` : "Milestone and evidence checklist completed.");
      await load();
    } catch (cause) {
      setMessage(error(cause));
    }
    setBusy(false);
  }

  function patchItem(index: number, key: string, value: any) {
    setItems((current) => current.map((item, position) => position === index ? { ...item, [key]: value } : item));
  }

  const milestones = data.milestones?.filter((milestone: any) => milestone.job_id === project?.job_id) ?? [];
  return <main className="fur-shell">
    <aside className="fur-side">
      <a href="/marketplace" className="mp-brand"><span>F</span><strong>FIXIT FURNITURE</strong><small>repair · assembly · installation</small></a>
      <div className="fur-mode"><button className={mode === "client" ? "active" : ""} onClick={() => setMode("client")}>Client</button><button className={mode === "artisan" ? "active" : ""} onClick={() => setMode("artisan")}>Artisan</button></div>
      <nav><button className="active">01 · Work studio</button><a href="/assistant">02 · AI assistant</a><a href="/finance">03 · Financial statements</a><a href="/marketplace">04 · Marketplace</a></nav>
      <div className="fur-user"><b>{user.name}</b><small>{user.email}</small><a href={signOutPath}>Sign out ↗</a></div>
    </aside>
    <section className="fur-main">
      <header><div><span>ALL FURNITURE TYPES · HUMAN-APPROVED WORK</span><h1>{mode === "client" ? "Furniture work studio" : "Artisan production desk"}</h1></div><div className="fur-status"><i /> AI drafts · Humans approve</div></header>
      {message && <div className="fur-message">{message}<button onClick={() => setMessage("")}>×</button></div>}
      <div className="fur-projects"><button className={!selected ? "active" : ""} onClick={() => { setSelected(""); setResult(undefined); }}>+ New work request</button>{data.projects?.map((item: any) => <button key={item.id} className={selected === item.id ? "active" : ""} onClick={() => { setSelected(item.id); setResult(undefined); }}><b>FW-{String(item.project_number).padStart(5, "0")}</b><span>{item.title}</span><i>{(item.work_type ?? "repair").replaceAll("_", " ")} · {item.status.replaceAll("_", " ")}</i></button>)}</div>
      {!selected && mode === "client" ? <section className="fur-new">
        <div className="fur-upload">
          <span>01 · GUIDED PHOTOS</span>
          <label className={photos.length ? "ready" : ""}><input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => choosePhotos(event.target.files)} />{photos.length ? <><b>{photos.length} photos ready</b><small>Room, units, hardware and access can be analysed together</small></> : <><b>Add up to four views</b><small>Show the room, installation wall, purchased units/components and access route</small></>}</label>
          {photos.length > 0 && <div className="fur-photo-grid">{photos.map((photo, index) => <img src={photo} alt={`Selected site view ${index + 1}`} key={index} />)}</div>}
          <p>Do not photograph people, identity documents, security-system details or unrelated private possessions.</p>
        </div>
        <div className="fur-brief">
          <span>02 · CHOOSE THE WORK</span>
          <div className="fur-work-types">{(Object.keys(workTypeLabels) as WorkType[]).map((type) => <button type="button" className={workType === type ? "active" : ""} onClick={() => setWorkType(type)} key={type}>{workTypeLabels[type]}</button>)}</div>
          <h2>From photos to a structured work card.</h2>
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={7} placeholder="Describe what was purchased or damaged, the room or installation area, what must be assembled or fitted, known measurements, missing parts and the outcome you want…" />
          <button disabled={busy || !photos.length || description.trim().length < 10} onClick={analyze}>{busy ? "Preparing the work card…" : "Generate work card & draft BOM →"}</button>
          <p>Photos cannot confirm exact measurements, concealed utilities, wall strength, suitable anchors, supplied-part completeness or structural safety. A verified artisan must conduct the required physical checks and approve the quotation.</p>
        </div>
      </section> : project ? <Workspace mode={mode} project={project} result={result} items={items} patchItem={patchItem} setItems={setItems} milestones={milestones} busy={busy} act={act} /> : <div className="fur-empty">Switch to Client mode to create a furniture work request.</div>}
    </section>
  </main>;
}

function Workspace({ mode, project, result, items, patchItem, setItems, milestones, busy, act }: { mode: Mode; project: any; result: any; items: any[]; patchItem: (i: number, k: string, v: any) => void; setItems: (x: any[]) => void; milestones: any[]; busy: boolean; act: (a: string, p: any) => void }) {
  const [labour, setLabour] = useState(0);
  const [markup, setMarkup] = useState(0);
  const material = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitCost) * (1 + Number(item.wastePercent ?? 0) / 100), 0);
  const subtotal = material + labour + markup;
  const stage = project.status;
  const site = project.site_assessment ?? result?.siteAssessment;
  const workType = String(project.work_type ?? result?.workType ?? "repair").replaceAll("_", " ");
  return <>
    <section className="fur-overview">
      <div><span>{workType.toUpperCase()} WORK CARD</span><h2>{project.title}</h2><p>{project.scope}</p><div className="fur-tags"><b>{project.furniture_type}</b><b>{project.installation_area ?? "other area"}</b><b>{stage.replaceAll("_", " ")}</b><b>{project.photo_count ?? result?.photoCount ?? 1} photo view(s)</b></div></div>
      <aside><span>WORKFLOW</span>{["AI draft", "Artisan site check + BOM", "Client approval", "Work + evidence", "Invoice + ledger"].map((label, index) => <div className={index < (["brief_draft", "artisan_review"].includes(stage) ? 1 : stage === "quoted" ? 2 : stage === "accepted" ? 3 : stage === "in_production" ? 4 : 5) ? "done" : ""} key={label}><i>{index + 1}</i><b>{label}</b></div>)}</aside>
    </section>
    {site && <section className="fur-site-check"><div><span>SITE VERIFICATION</span><h3>{site.siteSurveyRequired ? "Physical survey required before final pricing" : "Artisan verification still required"}</h3><p>Supplied parts: {String(site.partsCompleteness ?? "unknown").replaceAll("_", " ")} · Units: {String(site.unitSupplyStatus ?? "unknown").replaceAll("_", " ")}</p></div><ul>{(site.artisanVerificationChecklist ?? []).slice(0, 6).map((item: string) => <li key={item}>{item}</li>)}</ul></section>}
    {mode === "artisan" && ["brief_draft", "artisan_review"].includes(stage) && <section className="fur-bom">
      <header><div><span>ARTISAN SITE CHECK AND REVIEW REQUIRED</span><h2>Verify, edit and price the bill of materials</h2></div><button onClick={() => setItems([...items, { category: "Material", itemName: "", specification: "", quantity: 1, unit: "each", unitCost: 0, wastePercent: 0, supplierNote: "" }])}>+ Add item</button></header>
      <p className="fur-warning">Confirm measurements, product instructions, component completeness, wall/substrate conditions, concealed-service risk, access and safe fixings on site. AI suggestions are not installation instructions.</p>
      <div className="bom-table"><div><span>Material / component</span><span>Qty</span><span>Unit</span><span>Unit cost</span><span>Waste</span><span>Total</span></div>{items.map((item, index) => <article key={index}><div><input value={item.itemName} onChange={(event) => patchItem(index, "itemName", event.target.value)} /><input value={item.specification} onChange={(event) => patchItem(index, "specification", event.target.value)} placeholder="Verified specification" /></div><input type="number" min=".001" step=".001" value={item.quantity} onChange={(event) => patchItem(index, "quantity", Number(event.target.value))} /><input value={item.unit} onChange={(event) => patchItem(index, "unit", event.target.value)} /><input type="number" min="0" step=".01" value={item.unitCost} onChange={(event) => patchItem(index, "unitCost", Number(event.target.value))} /><input type="number" min="0" max="100" value={item.wastePercent} onChange={(event) => patchItem(index, "wastePercent", Number(event.target.value))} /><b>{money(Math.round(Number(item.quantity) * Number(item.unitCost) * 100 * (1 + Number(item.wastePercent ?? 0) / 100)))}</b></article>)}</div>
      <div className="bom-price"><label>Labour (R)<input type="number" min="0" value={labour} onChange={(event) => setLabour(Number(event.target.value))} /></label><label>Markup / overhead (R)<input type="number" min="0" value={markup} onChange={(event) => setMarkup(Number(event.target.value))} /></label><div><span>Materials</span><b>{money(Math.round(material * 100))}</b><span>Subtotal</span><b>{money(Math.round(subtotal * 100))}</b><span>VAT · 15%</span><b>{money(Math.round(subtotal * 15))}</b><strong>Quotation total</strong><strong>{money(Math.round(subtotal * 115))}</strong></div></div>
      <form className="fur-terms" onSubmit={(event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); act("approve_bom", { bomId: project.bom_id, items, labour, markup, vatRate: .15, ...values }); }}><label>Timeline<input name="timeline" placeholder="e.g. 5 working days after site readiness" required /></label><label>Warranty<input name="warranty" placeholder="e.g. 6 months workmanship" required /></label><label>Payment terms<input name="paymentTerms" placeholder="e.g. 50% deposit, balance on handover" required /></label><label>Valid until<input name="validUntil" type="date" required /></label><button disabled={busy || !items.length}>Approve BOM & send official quote →</button></form>
    </section>}
    {mode === "client" && stage === "quoted" && <section className="fur-decision"><span>OFFICIAL ARTISAN QUOTATION</span><h2>{project.quote_number}</h2><strong>{money(project.quote_total)}</strong><p>The artisan has physically reviewed the required scope, materials, labour and terms. Accepting creates a job aligned with this work card and its evidence milestones.</p><button disabled={busy} onClick={() => act("accept_quote", { quoteId: project.quote_id })}>Accept quotation & create job →</button></section>}
    {["accepted", "in_production"].includes(stage) && <section className="fur-milestones"><header><span>ASSEMBLY / INSTALLATION / REPAIR EVIDENCE</span><h2>Job milestones</h2></header>{milestones.map((milestone: any, index: number) => <article key={milestone.id}><i>{String(index + 1).padStart(2, "0")}</i><div><b>{milestone.title}</b><p>{milestone.description}</p></div><span>{milestone.status.replaceAll("_", " ")}</span>{mode === "artisan" && milestone.status !== "completed" && <button disabled={busy} onClick={() => act("complete_milestone", { milestoneId: milestone.id })}>Complete evidence gate</button>}</article>)}{mode === "artisan" && milestones.length > 0 && milestones.every((milestone: any) => milestone.status === "completed") && <button className="fur-complete" disabled={busy} onClick={() => act("complete_job", { jobId: project.job_id })}>Complete work, issue invoice & post ledger →</button>}</section>}
    {stage === "invoiced" && <section className="fur-invoice"><span>WORK COMPLETED · INVOICE ISSUED</span><h2>{project.invoice_number}</h2><strong>{money(project.amount_due_minor)}</strong><p>The invoice is linked to the accepted quotation and work card. Revenue, VAT and the client receivable are represented in the artisan's double-entry ledger.</p><a href="/finance">Open financial statements →</a></section>}
    {result && <div className="fur-ai-note">AI confidence: {Math.round(result.confidence * 100)}%. Physical artisan verification remains mandatory.</div>}
  </>;
}
