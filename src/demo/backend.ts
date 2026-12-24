// Answers every data request while demo mode is on, from the sample data in this tab.
// The answers have the same shape as the real API and database functions, so the pages are the real pages.

import { readDemoData, writeDemoData } from "../lib/demo";
import { drawing } from "./art";
import { DEMO_VERSION, RATES, buildDemo, impactFacts, isoDay, makeQuote, managementAccounts, milestoneTitles, postCompletedJob, priceBand, sampleWorkCard, wholeRand, type DemoData, type DemoJob, type DemoRequest, type Line } from "./data";

let cache: DemoData | null = null;
function load(): DemoData {
  if (cache) return cache;
  try { const saved = JSON.parse(readDemoData() ?? "null") as DemoData | null; if (saved?.version === DEMO_VERSION) return (cache = saved); } catch { /* start again below */ }
  cache = buildDemo(); save();
  return cache;
}
function save() {
  if (!cache) return;
  // Uploaded pictures are the largest part. If the tab runs out of space, keep the records and drop the pictures.
  if (!writeDemoData(JSON.stringify(cache))) writeDemoData(JSON.stringify({ ...cache, media: {} }));
}
class DemoError extends Error {}
const fail = (message: string): never => { throw new DemoError(message); };
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const nowIso = () => new Date().toISOString();
const nextId = (demo: DemoData, prefix: string) => `${prefix}-${(demo.counter += 1)}`;
const userName = (demo: DemoData, id: string) => demo.users.find((u) => u.id === id)?.name ?? "Demo user";
const artisan = (demo: DemoData, id: string) => demo.artisans.find((a) => a.id === id)!;
const makerFor = (demo: DemoData, category: string) => category === "suit" ? demo.tailorId : demo.installerId;
const rand = (minor: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 }).format(minor / 100);

/* ---------- database functions the pages call directly ---------- */
export async function rpc(name: string, args: any): Promise<{ data: any; error: { message: string } | null }> {
  try { const demo = load(); const data = call(demo, name, args); if (!name.startsWith("get_")) save(); return { data: copy(data ?? null), error: null }; }
  catch (cause) { return { data: null, error: { message: cause instanceof Error ? cause.message : "Demo request failed" } }; }
}

function call(demo: DemoData, name: string, args: any): any {
  switch (name) {
    case "get_impact_facts": return impactFacts(demo);
    case "get_design_workspace": return designWorkspace(demo, args.p_category);
    case "set_design_maker_profile": { const a = artisan(demo, demo.installerId); a.name = String(args.p_trading_name).trim(); a.area = [args.p_city, args.p_province].filter(Boolean).join(", "); return { artisanTenantId: a.id }; }
    case "create_design_request": return createRequest(demo, args);
    case "submit_design_quote": return submitQuote(demo, args);
    case "accept_design_quote": return acceptQuote(demo, args.p_quote_id);
    case "complete_design_milestone": return completeMilestone(demo, args);
    case "cancel_design_request": { const r = requestById(demo, args.p_request_id); if (!["open", "quoted"].includes(r.status)) fail("FORBIDDEN"); r.status = "cancelled"; r.updatedAt = nowIso(); r.quotes.forEach((q) => { if (q.status === "submitted") q.status = "declined"; }); return null; }
    default: return fail("Not available in demo mode.");
  }
}

const requestById = (demo: DemoData, id: string): DemoRequest => demo.requests.find((r) => r.id === id) ?? fail("FORBIDDEN");

function designWorkspace(demo: DemoData, category: "kitchen" | "suit") {
  const makerId = makerFor(demo, category), maker = artisan(demo, makerId);
  const seen = demo.requests.filter((r) => r.category === category && (r.userId === demo.buyerId || ["open", "quoted"].includes(r.status) || r.quotes.some((q) => q.artisanId === makerId)));
  return {
    category, maker: { tenantId: makerId, tradingName: maker.name, categories: [category], area: maker.area }, catalogue: demo.catalogue.filter((c) => c.category === category),
    requests: seen.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((r) => {
      const isMine = r.userId === demo.buyerId, job = demo.jobs.find((j) => j.id === r.jobId);
      return {
        ...r, isMine, buyerName: userName(demo, r.userId),
        quotes: r.quotes.filter((q) => q.status !== "withdrawn" && (isMine || q.artisanId === makerId)).sort((a, b) => a.totalMinor - b.totalMinor).map((q) => ({ ...q, isMine: q.artisanId === makerId, makerName: artisan(demo, q.artisanId).name, makerArea: artisan(demo, q.artisanId).area })),
        job: job && (isMine || job.artisanId === makerId) ? { id: job.id, jobNumber: job.jobNumber, status: job.status, isMaker: job.artisanId === makerId, makerName: artisan(demo, job.artisanId).name, milestones: job.milestones } : null,
      };
    }),
  };
}

function createRequest(demo: DemoData, args: any) {
  const kitchen = args.p_category === "kitchen";
  if (!args.p_privacy_ack || String(args.p_title ?? "").trim().length < 3) fail("INVALID_REQUEST");
  const id = nextId(demo, "req"), band = kitchen ? priceBand(args.p_starting_point, args.p_selections?.tier, args.p_wall_length, args.p_unit_count) : null;
  demo.requests.push({
    id, requestNumber: Math.max(0, ...demo.requests.filter((r) => r.category === args.p_category).map((r) => r.requestNumber)) + 1, category: args.p_category, userId: demo.buyerId, startingPoint: kitchen ? args.p_starting_point : null, title: String(args.p_title).trim(), description: String(args.p_description ?? ""), areaLabel: args.p_area_label || demo.users.find((u) => u.id === demo.buyerId)!.area,
    wallLengthM: args.p_wall_length, unitCount: args.p_unit_count, selections: args.p_selections ?? {}, measurements: args.p_measurements ?? {}, photoPaths: args.p_photo_paths ?? [], mockups: [], priceBand: band, workCard: null, status: "open", createdAt: nowIso(), updatedAt: nowIso(), quotes: [], jobId: null,
  });
  return { id, priceBand: band };
}

function submitQuote(demo: DemoData, args: any) {
  const request = requestById(demo, args.p_request_id), makerId = makerFor(demo, request.category);
  if (!["open", "quoted"].includes(request.status)) fail("FORBIDDEN");
  const items: Line[] = args.p_line_items.map((l: any) => ({ ...l, lineTotalMinor: Math.round(l.quantity * l.unitPriceMinor) }));
  request.quotes.forEach((q) => { if (q.artisanId === makerId && q.status === "submitted") q.status = "withdrawn"; });
  const quote = makeQuote(nextId(demo, "quote"), makerId, "submitted", items, nowIso(), { validUntil: args.p_valid_until, timeline: args.p_timeline, guarantee: args.p_guarantee, paymentTerms: args.p_payment_terms, notes: args.p_notes ?? "" });
  quote.vatMinor = Math.round(quote.subtotalMinor * args.p_vat_rate); quote.totalMinor = quote.subtotalMinor + quote.vatMinor;
  quote.quoteNumber = `${request.category === "kitchen" ? "KQ" : "SQ"}-${String(request.requestNumber).padStart(5, "0")}-${request.quotes.length + 1}`;
  request.quotes.push(quote); request.status = "quoted"; request.updatedAt = nowIso();
  return { quoteId: quote.id, quoteNumber: quote.quoteNumber, totalMinor: quote.totalMinor };
}

function acceptQuote(demo: DemoData, quoteId: string) {
  const request = demo.requests.find((r) => r.quotes.some((q) => q.id === quoteId)) ?? fail("FORBIDDEN"), quote = request.quotes.find((q) => q.id === quoteId)!;
  if (quote.status !== "submitted" || !["open", "quoted"].includes(request.status)) fail("FORBIDDEN");
  request.quotes.forEach((q) => { if (q.status === "submitted") q.status = q.id === quoteId ? "accepted" : "declined"; });
  const id = nextId(demo, "job"), supply = quote.lineItems.filter((l) => l.unit === "set").reduce((n, l) => n + l.lineTotalMinor, 0), install = request.category === "kitchen" && request.startingPoint !== "repair", supplied = request.startingPoint === "new_install" && supply > 0;
  const cost = wholeRand(supply * 0.78), tops = supplied ? wholeRand(cost * 0.27) : 0;
  const job: DemoJob = {
    id, jobNumber: `${request.category === "kitchen" ? "KIT" : "SUIT"}-${new Date().getFullYear()}-${String(request.requestNumber).padStart(5, "0")}`, requestId: request.id, projectId: null, kind: install ? "installation" : request.category === "suit" ? "suit" : "repair", title: request.title, userId: request.userId, artisanId: quote.artisanId, status: "accepted", acceptedAt: nowIso(), completedAt: null, quoteId,
    milestones: milestoneTitles(request.category, request.startingPoint).map((title, i) => ({ id: `${id}-s${i + 1}`, title, description: "Add a photo of the finished stage for the buyer", status: "pending", sequence: i + 1, targetAt: new Date(Date.now() + (i + 1) * 2 * 86_400_000).toISOString(), evidence: [] })),
    subtotalMinor: quote.subtotalMinor, unitsCostMinor: supplied ? cost - tops : 0, topsCostMinor: tops, partsCostMinor: supplied ? 0 : cost, artisanPayMinor: install ? Math.min(quote.subtotalMinor - supply, RATES.installPerKitchen) : wholeRand((quote.subtotalMinor - supply) * 0.9), deliveryCostMinor: 0,
    units: install ? request.unitCount ?? request.priceBand?.units ?? 7 : 0, origin: supplied ? "local" : null, unitSupplierId: supplied ? "sup-local-kzn" : null, crew: 2, days: install ? 2 : 1,
  };
  demo.jobs.push(job); request.status = "accepted"; request.jobId = id; request.updatedAt = nowIso();
  takeDeposit(demo, job);
  return { jobId: id, jobNumber: job.jobNumber };
}

const half = (job: DemoJob) => Math.round((job.subtotalMinor * 1.15) / 2);
const post = (demo: DemoData, description: string, source: string, evidence: string, lines: [string, number, number, string?][], date = isoDay(new Date())) => demo.journal.push({ id: nextId(demo, "je"), date, description, source, evidence, lines: lines.filter((l) => l[1] || l[2]).map(([code, debit, credit, jobId]) => ({ code, debit, credit, jobId: jobId ?? null })) });
const takeDeposit = (demo: DemoData, job: DemoJob) => { if (half(job)) post(demo, `Deposit for ${job.jobNumber}`, "payment", "source_document_supported", [["1000", half(job), 0], ["2200", 0, half(job)]]); };

// Finishing a job in the demo posts it to the finance page and counts it on the impact page.
function finishJob(demo: DemoData, job: DemoJob) {
  job.status = "completed"; job.completedAt = nowIso();
  postCompletedJob(demo, job, isoDay(new Date()));
  if (half(job)) post(demo, `Deposit used for ${job.jobNumber}`, "payment", "source_document_supported", [["2200", half(job), 0], ["1100", 0, half(job)]]);
  artisan(demo, job.artisanId).jobsDone += 1;
}

function completeMilestone(demo: DemoData, args: any) {
  const job = demo.jobs.find((j) => j.milestones.some((m) => m.id === args.p_milestone_id)) ?? fail("FORBIDDEN"), milestone = job.milestones.find((m) => m.id === args.p_milestone_id)!;
  milestone.status = "completed";
  if (args.p_note?.trim() || args.p_photo_path) milestone.evidence.push({ description: args.p_note?.trim() || "Milestone completed", path: args.p_photo_path, createdAt: nowIso() });
  const open = job.milestones.filter((m) => m.status !== "completed").length, request = demo.requests.find((r) => r.id === job.requestId);
  if (open) job.status = "in_progress"; else finishJob(demo, job);
  if (request) { request.status = open ? "in_progress" : "completed"; request.updatedAt = nowIso(); }
  return { openMilestones: open };
}

/* ---------- pictures ---------- */
export async function upload(path: string, file: Blob) {
  const demo = load();
  demo.media[path] = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
  save();
  return { data: { path }, error: null };
}
export async function signedUrls(paths: string[]) {
  const demo = load();
  return { data: paths.map((path) => ({ path, signedUrl: demo.media[path] ?? drawing(path) ?? "" })), error: null };
}

/* ---------- the server's /api routes ---------- */
export async function http(method: string, url: string, body: any, params: any): Promise<{ status: number; data: any }> {
  try {
    const demo = load();
    const data = route(demo, method, url, body, params);
    if (method !== "GET") save();
    return { status: 200, data: data instanceof Blob ? data : copy(data) };
  } catch (cause) { return { status: cause instanceof DemoError ? 400 : 500, data: { error: cause instanceof Error ? cause.message : "Demo request failed" } }; }
}

function route(demo: DemoData, method: string, url: string, body: any, params: any): any {
  const read = method === "GET";
  switch (url) {
    case "/access": return read ? access(demo) : changeRole(demo, body);
    case "/marketplace": return read ? marketplace(demo) : addServiceRequest(demo, body);
    case "/admin": return read ? admin(demo) : adminAction(demo, body);
    case "/security": return read ? security(demo) : securityAction(demo, body);
    case "/finance": return read ? managementAccounts(demo, params.start, params.end) : financeAction(demo, body);
    case "/finance-export": return financeExport(demo, params.start, params.end, params.format);
    case "/finance-ai": return { commentary: commentary(demo, body.start, body.end) };
    case "/furniture": return read ? { projects: [...demo.projects].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), bomItems: demo.bomItems, milestones: demo.jobs.filter((j) => j.projectId).flatMap((j) => j.milestones.map((m) => ({ id: m.id, job_id: j.id, title: m.title, description: m.description, status: m.status, target_at: m.targetAt }))) } : furnitureAction(demo, body);
    case "/furniture-work-ai": return furnitureDraft(demo, body);
    case "/design-ai": return designSample(demo, body);
    case "/assistant-context": return assistantContext(demo);
    case "/tenant-assistant": return { result: assistantSample(demo, body), artifact: { artifactId: nextId(demo, "artifact") } };
    case "/assistant-actions": if (body.action === "publish_service_request") addServiceRequest(demo, body); return { result: "ok" };
    default: return fail("Not available in demo mode.");
  }
}

const permissions = ["actions.approve", "actions.request", "ai.governance.read", "audit.read", "cases.assign", "cases.create", "cases.read", "cases.update", "finance.oversight.read", "operations.metrics.read", "platform.configure", "platform.diagnostics", "platform.recovery", "roles.manage", "security.events.read", "security.incidents.manage", "security.metrics.read", "tenants.manage", "tenants.read", "users.manage", "users.read", "verification.read", "verification.review"];

function access(demo: DemoData) {
  const row = (id: string, email: string, displayName: string, platformRole: string | null, lastSeen: string) => ({ id, email, displayName, status: "active", tenantRole: "tenant_user", platformRole, adminStatus: platformRole ? "active" : null, lastSeenAt: Math.floor(new Date(lastSeen).getTime() / 1000) });
  return {
    viewer: { tenantRole: "tenant_user", platformRole: "super_admin", tenantId: "demo", tenantName: "Demo workspace", tenantStatus: "active", permissions },
    members: [...demo.users.map((u) => row(u.id, u.email, u.name, u.adminRole, u.lastSeenAt)), ...demo.artisans.map((a, i) => row(a.id, a.email, a.name, null, new Date(new Date(demo.builtAt).getTime() - (i % 9) * 86_400_000).toISOString()))],
    audit: demo.accessAudit,
  };
}
function changeRole(demo: DemoData, body: any) {
  const user = demo.users.find((u) => u.id === body.targetUserId) ?? fail("Artisans can't hold an admin tier in the demo."), to = body.role === "tenant_user" ? null : body.role;
  demo.accessAudit.unshift({ id: nextId(demo, "aud"), action: "platform_role.changed", fromRole: user.adminRole, toRole: body.role, createdAt: Math.floor(Date.now() / 1000), actorName: "You (demo)", targetName: user.name });
  user.adminRole = to; return { ok: true };
}

function marketplace(demo: DemoData) {
  const buyerJobs = demo.jobs.filter((j) => j.userId === demo.buyerId), kitchen = demo.requests.filter((r) => r.userId === demo.buyerId);
  const maker = artisan(demo, demo.installerId), makerJobs = demo.jobs.filter((j) => j.artisanId === maker.id);
  const invoiceTotal = (j: DemoJob) => Math.round(j.subtotalMinor * 1.15), unpaid = (j: DemoJob) => !demo.journal.some((e) => e.description === `Payment received for ${j.jobNumber}`);
  const stage = (j: DemoJob) => j.milestones.filter((m) => m.status === "completed").length, active = (list: DemoJob[]) => list.filter((j) => j.status !== "completed"), done = (list: DemoJob[]) => list.filter((j) => j.status === "completed").sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
  const quoted = kitchen.filter((r) => r.status === "quoted"), due = done(buyerJobs).filter(unpaid), makerQuotes = demo.requests.flatMap((r) => r.quotes.filter((q) => q.artisanId === maker.id && q.status === "submitted").map((q) => ({ r, q })));
  const pay = done(makerJobs).reduce((n, j) => n + j.artisanPayMinor, 0), wip = active(makerJobs).reduce((n, j) => n + j.artisanPayMinor, 0);
  const day = (v: string) => new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short" }), rowsOr = <T,>(rows: T[]) => rows.slice(0, 12);
  return {
    context: {}, assignments: [{ tenantId: demo.buyerId, tenantName: userName(demo, demo.buyerId), tenantType: "client_organization", roleCode: "user_client" }, { tenantId: maker.id, tenantName: maker.name, tenantType: "artisan_business", roleCode: "user_artisan" }], requests: demo.serviceRequests, featureFlags: {},
    demo: {
      artisans: demo.artisans.map((a) => ({ id: a.id, name: a.name, initials: a.initials, discipline: a.trade, skills: a.skills, area: a.area, rate: a.rateRand, jobs: a.jobsDone, rating: a.rating, reviews: a.reviews, verified: a.qualification === "verified", available: a.available, color: a.color })),
      clientName: userName(demo, demo.buyerId), artisanName: maker.name,
      client: {
        quotesToReview: quoted.reduce((n, r) => n + r.quotes.filter((q) => q.status === "submitted").length, 0), activeJobs: active(buyerJobs).length, outstandingMinor: due.reduce((n, j) => n + invoiceTotal(j), 0), outstandingCount: due.length,
        work: active(buyerJobs).slice(0, 4).map((j) => ({ title: j.title, meta: `${artisan(demo, j.artisanId).name} · Job ${j.jobNumber}`, stage: `Step ${stage(j)} of ${j.milestones.length}`, percent: Math.round((stage(j) / j.milestones.length) * 100), color: artisan(demo, j.artisanId).color, initials: artisan(demo, j.artisanId).initials })),
        Quotes: rowsOr(quoted.map((r) => ({ title: r.title, meta: `${r.quotes.length} quotes to compare`, value: `${rand(Math.min(...r.quotes.map((q) => q.totalMinor)))} to ${rand(Math.max(...r.quotes.map((q) => q.totalMinor)))}` }))),
        Jobs: rowsOr([...active(buyerJobs), ...done(buyerJobs)].map((j) => ({ title: j.title, meta: `${artisan(demo, j.artisanId).name} · ${j.jobNumber}`, value: j.status === "completed" ? "Completed" : `${Math.round((stage(j) / j.milestones.length) * 100)}%` }))),
        Invoices: rowsOr(done(buyerJobs).map((j) => ({ title: `Invoice for ${j.jobNumber}`, meta: `${j.title} · ${day(j.completedAt!)}`, value: `${rand(invoiceTotal(j))} ${unpaid(j) ? "due" : "paid"}` }))),
        Reviews: rowsOr(done(buyerJobs).filter((j) => artisan(demo, j.artisanId).rating).map((j) => ({ title: j.title, meta: `Finished job · ${artisan(demo, j.artisanId).name}`, value: `★ ${artisan(demo, j.artisanId).rating}` }))),
      },
      artisan: {
        earnedMinor: pay, openQuotesMinor: makerQuotes.reduce((n, x) => n + x.q.totalMinor, 0), openQuotes: makerQuotes.length, wipMinor: wip, activeJobs: active(makerJobs).length, averageMinor: Math.round(pay / Math.max(1, done(makerJobs).length)), jobsDone: done(makerJobs).length,
        work: [...active(makerJobs), ...done(makerJobs)].slice(0, 5).map((j) => ({ title: j.title, meta: userName(demo, j.userId), status: j.status.replace("_", " "), value: rand(j.artisanPayMinor) })),
        lists: {
          Profile: [{ title: maker.name, meta: `${maker.trade} · ${maker.area}`, value: maker.qualification === "verified" ? "Verified" : "Verification pending" }, { title: "Skills", meta: maker.skills.join(", "), value: `R${maker.rateRand}/hr` }],
          Opportunities: demo.requests.filter((r) => r.category === "kitchen" && ["open", "quoted"].includes(r.status)).map((r) => ({ title: r.title, meta: `${r.areaLabel} · ${userName(demo, r.userId)}`, value: r.priceBand ? `${rand(r.priceBand.totalLow)} to ${rand(r.priceBand.totalHigh)}` : r.status })),
          Quotes: makerQuotes.map(({ r, q }) => ({ title: `${q.quoteNumber} · ${r.title}`, meta: `Sent ${day(q.createdAt)} · valid until ${day(q.validUntil)}`, value: rand(q.totalMinor) })),
          Clients: [...new Set(makerJobs.map((j) => j.userId))].map((id) => ({ title: userName(demo, id), meta: demo.users.find((u) => u.id === id)!.area, value: `${makerJobs.filter((j) => j.userId === id).length} job(s)` })),
          Jobs: [...active(makerJobs), ...done(makerJobs)].map((j) => ({ title: `${j.jobNumber} · ${j.title}`, meta: userName(demo, j.userId), value: j.status.replace("_", " ") })),
          Calendar: active(makerJobs).flatMap((j) => j.milestones.filter((m) => m.status !== "completed").slice(0, 2).map((m) => ({ title: m.title, meta: j.title, value: day(m.targetAt) }))),
          "Time & expenses": done(makerJobs).map((j) => ({ title: j.title, meta: `${j.crew} people for ${j.days} day(s)`, value: rand(j.artisanPayMinor) })),
          Invoices: done(makerJobs).map((j) => ({ title: `Payment for ${j.jobNumber}`, meta: day(j.completedAt!), value: `${rand(j.artisanPayMinor)} paid` })),
          Finance: [{ title: "Earned in the sample year", meta: `${done(makerJobs).length} finished jobs`, value: rand(pay) }, { title: "Work under way", meta: `${active(makerJobs).length} jobs`, value: rand(wip) }],
          Reviews: [{ title: "Average rating", meta: `${maker.reviews} reviews from ${maker.jobsDone} finished jobs`, value: maker.rating ? `★ ${maker.rating}` : "New" }],
        },
      },
    },
  };
}
function addServiceRequest(demo: DemoData, body: any) {
  const id = nextId(demo, "sr"), minor = (v: unknown) => Math.round(Number(v ?? 0) * 100), trade = String(body.discipline ?? "carpentry");
  if (String(body.title ?? "").trim().length < 5 || !String(body.areaLabel ?? "").trim() || minor(body.budgetMax) < minor(body.budgetMin)) fail("Please provide a valid title, description, area and budget range.");
  demo.serviceRequests.unshift({ id, title: body.title, description: body.description, discipline: trade[0].toUpperCase() + trade.slice(1), areaLabel: body.areaLabel, status: "published", budgetMinMinor: minor(body.budgetMin), budgetMaxMinor: minor(body.budgetMax), currencyCode: "ZAR", createdAt: Math.floor(Date.now() / 1000) });
  return { id };
}

function admin(demo: DemoData) {
  const open = demo.cases.filter((c) => !["resolved", "closed"].includes(c.status));
  return {
    viewer: { role: "super_admin", permissions },
    metrics: { openCases: open.length, slaBreaches: open.filter((c) => new Date(c.sla_due_at) < new Date()).length, pendingActions: demo.actions.filter((a) => a.status === "pending").length, pendingVerifications: demo.verifications.filter((v) => v.status === "pending").length, activeTenants: demo.users.length + demo.artisans.length, securityHigh24h: security(demo).metrics.highRisk24h },
    cases: demo.cases, actions: demo.actions, verifications: demo.verifications, configuration: demo.configuration,
    tenants: [...demo.users.map((u) => ({ id: u.id, name: u.name, tenant_type: u.organisation ? "client_organization" : "client_individual", status: "active", country_code: "ZA", created_at: u.joinedAt })), ...demo.artisans.map((a) => ({ id: a.id, name: a.name, tenant_type: "artisan_business", status: "active", country_code: "ZA", created_at: a.joinedAt }))],
    aiGovernance: { runs24h: demo.modelRuns.reduce((n, r) => n + r.count, 0), approved24h: demo.approvals24h, byCapability: demo.modelRuns },
  };
}
function adminAction(demo: DemoData, body: any) {
  const you = "You (demo)";
  if (body.action === "create_case") { const n = Math.max(...demo.cases.map((c) => c.case_number)) + 1; demo.cases.unshift({ id: nextId(demo, "case"), case_number: n, title: body.title, category: body.category, severity: body.severity, status: "open", description: body.description, sla_due_at: new Date(Date.now() + 86_400_000).toISOString(), created_at: nowIso(), updated_at: nowIso(), tenant_id: null, tenant_name: null, owner_user_id: "you", owner_name: you }); }
  else if (body.action === "update_case") { const c = demo.cases.find((x) => x.id === body.caseId) ?? fail("NOT_FOUND"); c.status = body.status; c.updated_at = nowIso(); }
  else if (body.action === "request_action") demo.actions.unshift({ id: nextId(demo, "act"), action_type: body.actionType, target_type: body.targetType, target_id: body.targetId, reason_code: body.reasonCode, justification: body.justification, risk_level: body.riskLevel, status: "pending", requested_at: nowIso(), requested_by: "you", requester_name: you });
  else if (body.action === "decide_action") { const a = demo.actions.find((x) => x.id === body.requestId) ?? fail("NOT_FOUND"); if (a.requested_by === "you") fail("DUAL_CONTROL_REQUIRED"); a.status = body.decision; }
  else if (body.action === "save_configuration") { let value: unknown; try { value = JSON.parse(body.value); } catch { fail("Configuration value must be valid JSON"); } const old = demo.configuration.find((c) => c.configuration_key === body.key); demo.configuration = demo.configuration.filter((c) => c !== old); demo.configuration.unshift({ id: nextId(demo, "cfg"), configuration_key: body.key, version: (old?.version ?? 0) + 1, value, status: "active", reason: body.reason, created_at: nowIso() }); }
  else fail("Invalid admin action");
  return { result: "ok" };
}

function security(demo: DemoData) {
  const now = Date.now(), day = demo.events.filter((e) => now - new Date(e.occurred_at).getTime() < 86_400_000), open = demo.incidents.filter((i) => !["recovered", "closed"].includes(i.status));
  const contained = demo.incidents.filter((i) => i.contained_at).map((i) => (new Date(i.contained_at).getTime() - new Date(i.detected_at).getTime()) / 3_600_000);
  return {
    viewer: { canManage: true, userId: "you" },
    metrics: { events24h: day.length, highRisk24h: day.filter((e) => ["high", "critical"].includes(e.severity)).length, denied24h: day.filter((e) => ["denied", "challenged", "rate_limited"].includes(e.outcome)).length, openIncidents: open.length, overdue: open.filter((i) => (i.status === "reported" && new Date(i.respond_by).getTime() < now) || new Date(i.resolve_by).getTime() < now).length, escalated: open.filter((i) => i.escalation_level >= 2).length, closed90d: demo.incidents.filter((i) => i.closed_at).length, meanHoursToContain: contained.length ? Math.round((contained.reduce((a, b) => a + b, 0) / contained.length) * 10) / 10 : null },
    daily: demo.daily, events: demo.events, incidents: [...open, ...demo.incidents.filter((i) => !open.includes(i))], csf: demo.csf,
  };
}
function securityAction(demo: DemoData, body: any) {
  const you = "You (demo)", at = nowIso();
  if (body.action === "assess_csf") { const row = demo.csf.find((r) => r.category_code === body.code) ?? fail("NOT_FOUND"); Object.assign(row, { current_tier: body.current, target_tier: body.target, evidence: body.evidence, assessed_at: at }); return { result: body.code }; }
  if (body.action === "create_incident") {
    const id = nextId(demo, "inc"), hours: Record<string, [number, number, number]> = { critical: [1, 24, 2], high: [4, 72, 1], medium: [24, 168, 0], low: [72, 336, 0], info: [72, 336, 0] }, [respond, resolve, level] = hours[body.severity], later = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    demo.incidents.unshift({ id, incident_number: Math.max(...demo.incidents.map((i) => i.incident_number)) + 1, title: body.title, severity: body.severity, status: "reported", summary: body.summary, category: body.category, csf_function: body.csfFunction, escalation_level: level, detected_at: at, respond_by: later(respond), resolve_by: later(resolve), triaged_at: null, contained_at: null, recovered_at: null, closed_at: null, affected_assets: body.affectedAssets || null, personal_data_involved: Boolean(body.personalData), payment_data_involved: Boolean(body.paymentData), root_cause: null, lessons_learned: null, source_event_id: body.sourceEventId ?? null, created_at: at, updated_at: at, owner_user_id: "you", owner_name: you, timeline: [{ id: `${id}-0`, at, kind: "created", note: null, actor: you }] });
    return { result: id };
  }
  const incident = demo.incidents.find((i) => i.id === body.incidentId) ?? fail("NOT_FOUND");
  const log = (kind: string, from: unknown, to: unknown, note: unknown) => incident.timeline.unshift({ id: nextId(demo, "log"), at, kind, from: from ?? null, to: to ?? null, note: note || null, actor: you });
  if (body.action === "status") { if (body.status === "closed" && !(incident.root_cause && incident.lessons_learned)) fail("REVIEW_REQUIRED_BEFORE_CLOSE"); log("status", incident.status, body.status, body.note); incident.status = body.status; const stamp = ({ triaged: "triaged_at", contained: "contained_at", recovered: "recovered_at", closed: "closed_at" } as Record<string, string>)[body.status]; if (stamp) incident[stamp] = at; }
  else if (body.action === "escalate") { log("escalation", String(incident.escalation_level), String(body.level), body.note); incident.escalation_level = body.level; }
  else if (body.action === "take_ownership") { log("assignment", null, null, null); incident.owner_user_id = "you"; incident.owner_name = you; }
  else if (body.action === "review") { incident.root_cause = body.rootCause; incident.lessons_learned = body.lessons; log("review", null, null, null); }
  else log(body.action, null, null, body.note);
  incident.updated_at = at; return { result: incident.id };
}

function financeAction(demo: DemoData, body: any) {
  const amount = Math.round(Number(body.amount) * 100), date = String(body.date ?? ""), text = String(body.description ?? "Entry");
  if (!date || !(amount > 0)) fail("A valid date and positive amount are required.");
  if (body.action === "invoice") { const vat = Math.round(amount * 0.15); post(demo, text, "invoice", "platform_generated", [["1100", amount + vat, 0], ["4000", 0, amount], ["2100", 0, vat]], date); }
  else if (body.action === "payment") post(demo, text, "payment", "platform_generated", [["1000", amount, 0], ["1100", 0, amount]], date);
  else if (body.action === "contribution") post(demo, text, "owner_contribution", "platform_generated", [["1000", amount, 0], ["3000", 0, amount]], date);
  else if (body.action === "expense") { post(demo, text, "expense", "platform_generated", [[body.accountCode, amount, 0], ["1000", 0, amount]], date); demo.expenses.push({ id: nextId(demo, "exp"), expense_date: date, supplier_name: body.supplierName || null, description: text, amount_minor: amount, account_code: body.accountCode, evidence_status: body.evidenceReference ? "source_document_supported" : "artisan_confirmed" }); }
  else fail("Unsupported finance action");
  return { result: "ok" };
}

function commentary(demo: DemoData, start: string, end: string) {
  const m = managementAccounts(demo, start, end), s = m.summary, best = [...m.monthly].sort((a, b) => b.revenueMinor - a.revenueMinor)[0], materials = m.accounts.find((a) => a.code === "5000")?.balanceMinor ?? 0, pct = (n: number) => s.revenueMinor ? Math.round((n / s.revenueMinor) * 100) : 0;
  return {
    headline: `Sample commentary: ${s.profitMinor >= 0 ? "a small profit" : "a loss"} of ${rand(Math.abs(s.profitMinor))}`,
    summary: `Sample revenue is ${rand(s.revenueMinor)} and costs are ${rand(s.expensesMinor)}, a margin of ${pct(s.profitMinor)}%. Materials take ${pct(materials)}% of revenue. The busiest month is ${best ? new Date(best.month).toLocaleDateString("en-ZA", { month: "long" }) : "not known"}.`,
    strengths: [], risks: [], actions: ["Agree better unit prices with suppliers, since materials are the largest cost.", `Match the ${m.evidence.unreconciledEntries} open journals to the bank.`, "Collect balances at handover to keep receivables low."],
    accountantReview: "Written for the demo from sample figures. No language model was called.",
  };
}

function financeExport(demo: DemoData, start: string, end: string, format: string) {
  const m = managementAccounts(demo, start, end), r = (n: number) => (n / 100).toFixed(2);
  const rows: string[][] = [["SAMPLE DATA. NOT FIXIT'S RESULTS"], ["Fixit management accounts, demo mode"], [`${start} to ${end}`, "ZAR"], [""], ["Revenue", r(m.summary.revenueMinor)], ["Operating costs", r(m.summary.expensesMinor)], ["Net result", r(m.summary.profitMinor)], ["Assets", r(m.summary.assetsMinor)], ["Liabilities", r(m.summary.liabilitiesMinor)], ["Net assets", r(m.summary.assetsMinor - m.summary.liabilitiesMinor)], [""], ["Account balances"], ...m.accounts.map((a) => [a.code, a.name, a.type, r(a.balanceMinor)]), [""], ["Job margins", "Revenue", "Costs", "Margin"], ...m.jobs.map((j) => [j.jobNumber ?? "", j.title ?? "", r(j.revenueMinor), r(j.costsMinor), r(j.marginMinor)]), [""], [m.disclaimer]];
  if (format === "csv") return new Blob([rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n")], { type: "text/csv" });
  return new Blob([pdf(rows.map((row) => row.join("  |  ")))], { type: "application/pdf" });
}
function pdf(lines: string[]) {
  const clean = (s: string) => s.replace(/[()\\]/g, "\\$&").replace(/[^\x20-\x7e]/g, " "), wrapped = lines.flatMap((l) => l.match(/.{1,100}(\s|$)/g) ?? [""]), pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += 52) pages.push(wrapped.slice(i, i + 52));
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  pages.forEach((page, p) => {
    const text = [`BT /F1 8 Tf 50 815 Td (SAMPLE DATA, page ${p + 1} of ${pages.length}) Tj ET`, ...page.map((l, i) => `BT /F1 ${p === 0 && i < 2 ? 13 : 9} Tf 50 ${790 - i * 14} Td (${clean(l)}) Tj ET`)].join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + p * 2} 0 R >>`, `<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  });
  let out = "%PDF-1.4\n"; const offsets: number[] = [];
  objects.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  return `${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
}

/* ---------- Repairs page ---------- */
function furnitureAction(demo: DemoData, body: any) {
  const byJob = (id: string) => demo.projects.find((p) => p.job_id === id) ?? fail("FORBIDDEN");
  if (body.action === "approve_bom") {
    const p = demo.projects.find((x) => x.bom_id === body.bomId) ?? fail("FORBIDDEN"), materials = Math.round(body.items.reduce((n: number, i: any) => n + Number(i.quantity) * Number(i.unitCost) * 100 * (1 + Number(i.wastePercent ?? 0) / 100), 0)), subtotal = materials + Math.round(Number(body.labour) * 100) + Math.round(Number(body.markup) * 100);
    demo.bomItems = demo.bomItems.filter((i) => i.bom_id !== p.bom_id).concat(body.items.map((i: any, n: number) => ({ id: nextId(demo, "bi"), bom_id: p.bom_id, category: i.category, item_name: i.itemName, specification: i.specification, quantity: Number(i.quantity), unit: i.unit, unit_cost_minor: Math.round(Number(i.unitCost) * 100), waste_percent: Number(i.wastePercent ?? 0), supplier_note: "", sequence_no: n + 1 })));
    Object.assign(p, { status: "quoted", materials_minor: materials, labour_minor: Math.round(Number(body.labour) * 100), markup_minor: Math.round(Number(body.markup) * 100), quote_id: `${p.id}-q`, quote_number: `FQ-${String(p.project_number).padStart(5, "0")}`, quote_status: "submitted", quote_total: Math.round(subtotal * 1.15), updated_at: nowIso() });
    return { result: { quoteNumber: p.quote_number } };
  }
  if (body.action === "accept_quote") {
    const p = demo.projects.find((x) => x.quote_id === body.quoteId) ?? fail("FORBIDDEN"), id = nextId(demo, "job"), maker = demo.artisans.find((a) => a.trade === "Furniture repair")!;
    const job: DemoJob = { id, jobNumber: `FUR-${new Date().getFullYear()}-${String(p.project_number).padStart(5, "0")}`, requestId: null, projectId: p.id, kind: "furniture", title: p.title, userId: demo.buyerId, artisanId: maker.id, status: "accepted", acceptedAt: nowIso(), completedAt: null, quoteId: null, milestones: ["Site check and photos", "Repair or assembly", "Finish and fit", "Handover"].map((title, i) => ({ id: `${id}-s${i + 1}`, title, description: "Add a photo and a short note as evidence", status: "pending", sequence: i + 1, targetAt: new Date(Date.now() + i * 2 * 86_400_000).toISOString(), evidence: [] })), subtotalMinor: p.materials_minor + p.labour_minor + p.markup_minor, unitsCostMinor: 0, topsCostMinor: 0, partsCostMinor: p.materials_minor, artisanPayMinor: p.labour_minor, deliveryCostMinor: 0, units: 0, origin: null, unitSupplierId: null, crew: 1, days: 1 };
    demo.jobs.push(job); Object.assign(p, { status: "accepted", quote_status: "accepted", job_id: id, updated_at: nowIso() }); takeDeposit(demo, job);
    return { result: { jobNumber: job.jobNumber } };
  }
  if (body.action === "complete_milestone") { const job = demo.jobs.find((j) => j.milestones.some((m) => m.id === body.milestoneId)) ?? fail("FORBIDDEN"); job.milestones.find((m) => m.id === body.milestoneId)!.status = "completed"; job.status = "in_progress"; const p = byJob(job.id); p.status = "in_production"; p.updated_at = nowIso(); return { result: {} }; }
  if (body.action === "complete_job") { const job = demo.jobs.find((j) => j.id === body.jobId) ?? fail("FORBIDDEN"), p = byJob(job.id); finishJob(demo, job); Object.assign(p, { status: "invoiced", invoice_number: `INV-F${String(p.project_number).padStart(4, "0")}`, amount_due_minor: Math.round(job.subtotalMinor * 1.15) - half(job), updated_at: nowIso() }); return { result: { invoiceNumber: p.invoice_number } }; }
  return fail("Unsupported furniture workflow action");
}
function furnitureDraft(demo: DemoData, body: any) {
  const n = Math.max(...demo.projects.map((p) => p.project_number)) + 1, id = nextId(demo, "proj"), bom = `${id}-bom`, title = String(body.description).split(/[.\n]/)[0].slice(0, 70), items = [{ category: "Material", itemName: "Timber or board", specification: "Match the existing piece", quantity: 1, unit: "sheet", wastePercent: 5, supplierNote: "" }, { category: "Material", itemName: "Fixings and glue", specification: "To suit the wall and the piece", quantity: 1, unit: "set", wastePercent: 0, supplierNote: "" }];
  const site = { siteSurveyRequired: true, partsCompleteness: "unknown", unitSupplyStatus: "unknown", artisanVerificationChecklist: ["Measure on site", "Check the wall and services", "Confirm the finish with the client"] };
  demo.bomItems.push(...items.map((i, k) => ({ id: `${bom}-${k}`, bom_id: bom, category: i.category, item_name: i.itemName, specification: i.specification, quantity: i.quantity, unit: i.unit, unit_cost_minor: 0, waste_percent: i.wastePercent, supplier_note: "", sequence_no: k + 1 })));
  demo.projects.unshift({ id, project_number: n, title, furniture_type: "furniture", work_type: body.workType, installation_area: "kitchen", photo_count: body.photos?.length ?? 1, status: "brief_draft", description: body.description, scope: `Sample scope for the demo: ${title}.`, bom_id: bom, job_id: null, created_at: nowIso(), updated_at: nowIso(), site_assessment: site, quote_id: null, quote_total: null, amount_due_minor: null });
  return { result: { title, scope: title, workType: body.workType, siteAssessment: site, billOfMaterials: items, confidence: 0, photoCount: body.photos?.length ?? 1, demo: true }, artifact: { projectId: id } };
}

function designSample(demo: DemoData, body: any) {
  const request = requestById(demo, body.requestId);
  if (body.action === "work_card") { request.workCard = sampleWorkCard(request); return { ok: true }; }
  if (request.mockups.length >= 2) fail("MOCKUP_LIMIT_REQUEST");
  const s = request.selections, tops = ["laminate_oak", "laminate_stone", "quartz_white", "solid_wood"], second = request.mockups.length > 0;
  request.mockups.push({ id: nextId(demo, "mock"), usedPhoto: true, path: request.category === "suit" ? `demo/mockup/suit/${s.fabric}/${second ? "b" : "a"}` : `demo/mockup/${s.door ?? "white"}/${second ? tops[(tops.indexOf(s.worktop) + 1) % tops.length] : s.worktop ?? "laminate_oak"}/${s.handle ?? "bar_steel"}`, caption: "Sample picture for the demo, standing in for a generated mockup. No image model was called." });
  request.updatedAt = nowIso(); return { ok: true };
}

/* ---------- digital assistant ---------- */
function assistantContext(demo: DemoData) {
  const mine = demo.requests.filter((r) => r.userId === demo.buyerId), jobs = demo.jobs.filter((j) => j.userId === demo.buyerId);
  return {
    context: {}, quotes: mine.filter((r) => r.status === "quoted").flatMap((r) => r.quotes.map((q) => ({ id: q.id, quote_number: `${q.quoteNumber} · ${artisan(demo, q.artisanId).name}`, status: `${r.title}, ${q.status}`, total_minor: q.totalMinor, currency_code: "ZAR", valid_until: q.validUntil }))),
    jobs: [...jobs].sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed")).slice(0, 12).map((j) => ({ id: j.id, job_number: j.jobNumber, title: j.title, status: j.status, accepted_quote_id: j.quoteId ?? j.id })),
    invoices: jobs.filter((j) => j.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)).slice(0, 12).map((j) => ({ id: j.id, invoice_number: `INV-${j.jobNumber}`, job_id: j.id, total_minor: Math.round(j.subtotalMinor * 1.15), currency_code: "ZAR", due_at: j.completedAt })),
  };
}
function assistantSample(demo: DemoData, body: any): any {
  const job = demo.jobs.find((j) => j.id === (body.jobId ?? body.invoiceId));
  switch (body.action) {
    case "service_request_draft": return { title: String(body.description).split(/[.\n]/)[0].slice(0, 70), tradeCategory: /tap|leak|sink|water|pipe/i.test(body.description) ? "plumbing" : /plug|light|oven|power/i.test(body.description) ? "electrical" : "carpentry", scope: String(body.description), urgency: "soon", accessConstraints: ["Agree a time when someone is home"], safetyConsiderations: ["Turn off the water or power at the main switch if there is a leak or a spark"], budgetQuestions: ["Are replacement parts included in the budget?"], clarificationQuestions: ["How long has this been happening?", "Can you add a photo of the whole unit?"], photoObservations: body.photo ? ["A photo was added. The demo does not analyse it."] : [], confidence: 0 };
    case "quote_comparison": { const quotes = demo.requests.flatMap((r) => r.quotes).filter((q) => body.quoteIds.includes(q.id)); if (quotes.length < 2) fail("SELECT_AT_LEAST_TWO_QUOTES"); return { overview: `${quotes.length} sample quotes, from ${rand(Math.min(...quotes.map((q) => q.totalMinor)))} to ${rand(Math.max(...quotes.map((q) => q.totalMinor)))} including VAT.`, comparisons: quotes.map((q) => ({ quoteId: `${q.quoteNumber} · ${artisan(demo, q.artisanId).name}`, summary: q.lineItems.map((l) => `${l.description}: ${rand(l.lineTotalMinor)}`).join("; "), exclusions: ["Tiling and painting"], warranty: q.guarantee, timeline: q.timeline, paymentTerms: q.paymentTerms, unusualCosts: [], missingInformation: ["Removal of the old kitchen"] })), decisionQuestions: ["Is the start date firm?", "Who removes the old units?"], accountabilityNotice: "You choose the quote. This only lists the differences." }; }
    case "job_plan": return { milestones: (job?.milestones ?? []).map((m, i) => ({ title: m.title, description: "Proposed step", targetDayOffset: (i + 1) * 2, checklist: [{ label: "Stage finished", requiredEvidence: "photo and note" }] })), assumptions: [], outstandingDecisions: ["Confirm the start date with the installer"] };
    case "job_summary": { const done = job?.milestones.filter((m) => m.status === "completed") ?? [], left = job?.milestones.filter((m) => m.status !== "completed") ?? []; return { progressSummary: `${done.length} of ${job?.milestones.length ?? 0} steps are finished on ${job?.title}.`, completed: done.map((m) => m.title), outstanding: left.map((m) => m.title), evidenceGaps: done.filter((m) => !m.evidence.length).map((m) => `${m.title}: no photo or note yet`), expenseSummary: `The accepted price is ${rand(Math.round((job?.subtotalMinor ?? 0) * 1.15))} including VAT.`, outstandingDecisions: left.length ? ["Agree the next visit"] : [] }; }
    case "message_draft": return { subject: `About ${job?.title}`, body: `Hi,\n\n${body.intent}\n\nCould you reply with a date that works for you?\n\nThank you`, reviewNotes: ["Check any date or amount before you send it"] };
    case "invoice_explanation": { const total = Math.round((job?.subtotalMinor ?? 0) * 1.15); return { overview: `This invoice is for ${job?.title}, job ${job?.jobNumber}.`, totalExplanation: `${rand(job?.subtotalMinor ?? 0)} for the work, plus ${rand(total - (job?.subtotalMinor ?? 0))} VAT, gives ${rand(total)}.`, paymentStatus: "See the Invoices list for what is paid and what is due.", dueDateExplanation: "The balance is due at handover.", questionsToAsk: ["Does the price match the accepted quote?"], accountabilityNotice: "This is an explanation, not approval to pay." }; }
    default: return fail("Unsupported assistant action");
  }
}
