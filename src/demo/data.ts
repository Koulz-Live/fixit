// Demo mode data set. Everything here is invented: people, businesses, prices, incidents and results.
// It is built in the browser from a fixed seed, so it never touches the Fixit database.
//
// One list of jobs drives everything. The finance ledger, the localisation and impact figures, the artisan
// profiles and the kitchen pages are all worked out from that same list, so their totals agree.
// tests/demo-data.test.mjs checks that.
//
// Its only imports are types, so the test can run it directly with Node.

import type { ImpactFacts, ImpactMonth } from "../impact";

export type Province = "Gauteng" | "Western Cape" | "KwaZulu-Natal" | "Eastern Cape" | "Limpopo" | "Mpumalanga" | "Free State" | "North West" | "Northern Cape";
type Origin = "imported" | "assembled_locally" | "local";
type Size = "EME" | "QSE" | "Large";
export type AdminRole = "tier_1_admin" | "tier_2_admin" | "tier_3_admin" | "manager" | "executive" | "auditor" | "super_admin";

export type DemoUser = { id: string; name: string; organisation: string | null; channel: "End user" | "Housing developer" | "Student accommodation" | "Reseller"; email: string; area: string; province: Province; adminRole: AdminRole | null; joinedAt: string; lastSeenAt: string };
export type DemoArtisan = { id: string; name: string; initials: string; trade: string; skills: string[]; province: Province; area: string; email: string; rateRand: number; rating: number; reviews: number; jobsDone: number; color: string; available: string; size: Size; blackOwned51: boolean; qualification: "verified" | "pending" | "none"; trainees: number; traineesPassed: number; joinedAt: string; verifiedAt: string | null; traineesAt: string | null; passedAt: string | null };
export type DemoSupplier = { id: string; name: string; supplies: string; province: Province | null; size: Size; blackOwned51: boolean; origin: Origin | null };
export type Line = { description: string; quantity: number; unit: string; unitPriceMinor: number; lineTotalMinor: number };
export type DemoQuote = { id: string; quoteNumber: string; artisanId: string; status: "submitted" | "accepted" | "declined" | "withdrawn"; subtotalMinor: number; vatMinor: number; totalMinor: number; validUntil: string; createdAt: string; lineItems: Line[]; timeline: string; guarantee: string; paymentTerms: string; notes: string };
export type DemoMilestone = { id: string; title: string; description: string; status: "pending" | "completed"; sequence: number; targetAt: string; evidence: { description: string; path: string | null; createdAt: string }[] };
export type DemoRequest = {
  id: string; requestNumber: number; category: "kitchen" | "suit"; userId: string; startingPoint: "new_install" | "units_bought" | "repair" | null; title: string; description: string; areaLabel: string;
  wallLengthM: number | null; unitCount: number | null; selections: Record<string, string>; measurements: Record<string, number>; photoPaths: string[]; mockups: { id: string; path: string; usedPhoto: boolean; caption: string }[];
  priceBand: any; workCard: any; status: "open" | "quoted" | "accepted" | "in_progress" | "completed" | "cancelled"; createdAt: string; updatedAt: string; quotes: DemoQuote[]; jobId: string | null;
};
export type DemoJob = {
  id: string; jobNumber: string; requestId: string | null; projectId: string | null; kind: "installation" | "repair" | "furniture" | "suit"; title: string; userId: string; artisanId: string; status: "accepted" | "in_progress" | "completed";
  acceptedAt: string; completedAt: string | null; milestones: DemoMilestone[]; quoteId: string | null;
  // Rand values in cents, all before VAT.
  subtotalMinor: number; unitsCostMinor: number; topsCostMinor: number; partsCostMinor: number; artisanPayMinor: number; deliveryCostMinor: number;
  units: number; origin: Origin | null; unitSupplierId: string | null; crew: number; days: number;
};
export type JournalLine = { code: string; debit: number; credit: number; jobId: string | null };
export type JournalEntry = { id: string; date: string; description: string; source: string; evidence: string; lines: JournalLine[] };
export type DemoExpense = { id: string; expense_date: string; supplier_name: string | null; description: string; amount_minor: number; account_code: string; evidence_status: string };
export type DemoData = {
  version: number; builtAt: string; historyStart: string; periodStart: string; buyerId: string; installerId: string; tailorId: string;
  users: DemoUser[]; artisans: DemoArtisan[]; suppliers: DemoSupplier[]; catalogue: any[]; requests: DemoRequest[]; jobs: DemoJob[]; projects: any[]; bomItems: any[];
  journal: JournalEntry[]; expenses: DemoExpense[]; serviceRequests: any[]; verifications: any[]; cases: any[]; actions: any[]; configuration: any[]; modelRuns: { capability: string; count: number }[]; approvals24h: number;
  accessAudit: any[]; incidents: any[]; events: any[]; daily: any[]; csf: any[]; media: Record<string, string>; counter: number;
};

export const DEMO_VERSION = 3;

// Rates. They mirror the catalogue_items rows in the database.
// Installation is a fixed amount for a whole kitchen, whatever its length (K, 24 December 2026).
export const RATES = { installPerKitchen: 500_000, repairPerUnit: 72_000, installSpread: 1.25, supplySpread: 1.2, sinkLow: 94_400, sinkHigh: 436_900, unitsPerMetre: 2.333, tiers: { budget: 390_000, mid: 440_000, premium: 920_000 } as Record<string, number> };
const VAT = 0.15;

export const ACCOUNTS: Record<string, { name: string; type: "asset" | "liability" | "equity" | "revenue" | "expense" }> = {
  "1000": { name: "Bank", type: "asset" }, "1100": { name: "Trade receivables", type: "asset" }, "1200": { name: "Materials inventory", type: "asset" },
  "2000": { name: "Trade payables", type: "liability" }, "2100": { name: "VAT control", type: "liability" }, "2200": { name: "Customer deposits", type: "liability" },
  "3000": { name: "Owner capital", type: "equity" }, "4000": { name: "Service revenue", type: "revenue" },
  "3900": { name: "Results of earlier periods", type: "equity" },
  "5000": { name: "Direct materials", type: "expense" }, "5100": { name: "Direct labour", type: "expense" }, "5200": { name: "Subcontractors", type: "expense" },
  "6000": { name: "Vehicle and travel", type: "expense" }, "6100": { name: "Tools and equipment", type: "expense" }, "6200": { name: "Platform and payment fees", type: "expense" }, "6900": { name: "Other operating expenses", type: "expense" },
};

/* ---------- small helpers ---------- */
function randomiser(seed: number) {
  let a = seed;
  const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, between: (low: number, high: number) => low + next() * (high - low), int: (low: number, high: number) => Math.floor(low + next() * (high - low + 1)), pick: <T>(list: T[]): T => list[Math.floor(next() * list.length)] };
}
type Random = ReturnType<typeof randomiser>;
const DAY = 86_400_000;
export const isoDay = (value: Date | string) => { const d = new Date(value); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const wholeRand = (minor: number) => Math.round(minor / 100) * 100; // costs are whole rand, so the totals on screen add up exactly
const tens = (minor: number) => Math.round(minor / 1000) * 1000; // nearest R10
const r500 = 50_000;
const down = (value: number) => Math.floor(value / r500) * r500;
const up = (value: number) => Math.ceil(value / r500) * r500;
const rands = (minor: number) => `R${String(Math.floor(minor / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);

/* ---------- people and businesses ---------- */
const userSeed: [string, string | null, DemoUser["channel"], string, Province, AdminRole | null][] = [
  ["Naledi K.", "Brelmoor Student Living", "Student accommodation", "Braamfontein", "Gauteng", null],
  ["Mandla G.", "Velmoria Homes", "Housing developer", "Midrand", "Gauteng", null],
  ["Elmarie J.", "Quintaro Developments", "Housing developer", "Somerset West", "Western Cape", null],
  ["Bongani X.", "Ostrava Ridge Estates", "Housing developer", "Ballito", "KwaZulu-Natal", null],
  ["Precious L.", "Tarquinel Housing", "Housing developer", "Centurion", "Gauteng", null],
  ["Yusuf P.", "Collegia Rooms", "Student accommodation", "Observatory", "Western Cape", null],
  ["Thandeka W.", "Campusvale Residences", "Student accommodation", "Glenwood", "KwaZulu-Natal", null],
  ["Gert H.", "Kelvane Kitchen Resale", "Reseller", "Germiston", "Gauteng", null],
  ["Ayanda T.", null, "End user", "Soweto", "Gauteng", null],
  ["Riaan B.", null, "End user", "Roodepoort", "Gauteng", "tier_1_admin"],
  ["Zanele M.", null, "End user", "Tembisa", "Gauteng", "tier_2_admin"],
  ["Farhana I.", null, "End user", "Lenasia", "Gauteng", "tier_3_admin"],
  ["Themba N.", null, "End user", "Pretoria East", "Gauteng", "manager"],
  ["Lindiwe S.", null, "End user", "Khayelitsha", "Western Cape", "executive"],
  ["Kavita R.", null, "End user", "Phoenix", "KwaZulu-Natal", "auditor"],
  ["Chantel A.", null, "End user", "Mitchells Plain", "Western Cape", null],
  ["Sipho D.", null, "End user", "Umlazi", "KwaZulu-Natal", null],
  ["Nosipho Q.", null, "End user", "Gqeberha", "Eastern Cape", null],
  ["Tshepo R.", null, "End user", "Polokwane", "Limpopo", null],
  ["Johan E.", null, "End user", "Mbombela", "Mpumalanga", null],
];

const trades = {
  install: { name: "Kitchen installation", suffix: ["Kitchen Fitting", "Kitchens", "Kitchen Installers"], skills: [["Flat-pack units", "Levelling", "Worktops"], ["Fitted kitchens", "Sinks", "Doors"], ["Unit assembly", "Cut-outs", "Handles"]], rate: [380, 520] },
  cabinet: { name: "Cabinet repairs", suffix: ["Cupboard Repairs", "Cabinet Care"], skills: [["Hinges", "Drawer runners", "Doors"], ["Water damage", "Edging", "Refacing"]], rate: [320, 440] },
  tops: { name: "Worktops", suffix: ["Worktops"], skills: [["Laminate", "Joints", "Cut-outs"], ["Quartz", "Polishing", "Sinks"]], rate: [420, 580] },
  furniture: { name: "Furniture repair", suffix: ["Furniture Repairs"], skills: [["Tables", "Chairs", "Refinishing"], ["Upholstery", "Frames", "Beds"]], rate: [300, 430] },
  plumbing: { name: "Plumbing", suffix: ["Plumbing"], skills: [["Kitchen sinks", "Mixers", "Leaks"]], rate: [450, 560] },
  electrical: { name: "Electrical", suffix: ["Electrical"], skills: [["Oven circuits", "Lighting", "Extractors"]], rate: [480, 620] },
  tiling: { name: "Tiling", suffix: ["Tiling"], skills: [["Splashbacks", "Grouting", "Floors"]], rate: [340, 420] },
  tailoring: { name: "Tailoring", suffix: ["Tailoring"], skills: [["Suits", "Fittings", "Alterations"]], rate: [350, 460] },
} as const;
type Trade = keyof typeof trades;

const stems = ["Lumveka", "Zandoro", "Khetavo", "Nolimba", "Brakvale", "Mzantika", "Tavuleni", "Oudelind", "Siyandra", "Vukarano", "Pelotwane", "Kaapsend", "Umzavela", "Dolferen", "Ndalovu", "Isivako", "Rooiveld", "Makhantle", "Thulavani", "Grensholt", "Zibonela Row", "Lesakane", "Hartvlei", "Qhamisa", "Bophelind", "Swartrand", "Nkandora", "Velaphila", "Morubisi", "Karoolyn", "Ezintako", "Letsibane", "Duinkraal", "Phumeza Row", "Tshirelo Bay", "Witklip Lane", "Ubuhlani", "Sekhotla", "Kloofmeer", "Amandoro", "Rethabela", "Bergsiede", "Inkwazela", "Molapisi", "Vaalhoek", "Sibanyeka", "Ditlhare", "Langspruit Row", "Nomvelani", "Koringhuis"];
const tradePlan: [Trade, Province[]][] = [
  ["install", ["Gauteng", "Gauteng", "Western Cape", "KwaZulu-Natal", "Gauteng", "Gauteng", "Western Cape", "KwaZulu-Natal", "Gauteng", "Gauteng", "Eastern Cape", "Limpopo", "Mpumalanga", "Gauteng", "Western Cape", "KwaZulu-Natal", "Gauteng", "Free State"]],
  ["cabinet", ["Gauteng", "Western Cape", "KwaZulu-Natal", "Gauteng", "Gauteng", "Eastern Cape", "Limpopo", "Mpumalanga", "Western Cape", "KwaZulu-Natal", "Gauteng", "North West"]],
  ["tops", ["Gauteng", "Western Cape", "KwaZulu-Natal", "Gauteng", "Eastern Cape"]],
  ["furniture", ["Gauteng", "Western Cape", "KwaZulu-Natal", "Gauteng", "Free State", "Northern Cape"]],
  ["plumbing", ["Gauteng", "Western Cape", "KwaZulu-Natal", "North West"]],
  ["electrical", ["Gauteng", "Western Cape"]],
  ["tiling", ["Gauteng"]],
  ["tailoring", ["Gauteng", "KwaZulu-Natal"]],
];
const towns: Record<Province, string[]> = { Gauteng: ["Randburg", "Soweto", "Kempton Park", "Pretoria West", "Alberton", "Tembisa", "Krugersdorp"], "Western Cape": ["Bellville", "Athlone", "Paarl", "Strand"], "KwaZulu-Natal": ["Pinetown", "Umhlanga", "Pietermaritzburg", "Chatsworth"], "Eastern Cape": ["Gqeberha", "East London"], Limpopo: ["Polokwane", "Tzaneen"], Mpumalanga: ["Mbombela", "eMalahleni"], "Free State": ["Bloemfontein", "Welkom"], "North West": ["Rustenburg", "Klerksdorp"], "Northern Cape": ["Kimberley"] };
const palette = ["#d9dfc6", "#ead9c2", "#e5cfc2", "#d3dcd2", "#e9e0c9", "#d8d0c4"];

const suppliers: DemoSupplier[] = [
  { id: "sup-overseas", name: "Orlenta Flatpack (overseas maker)", supplies: "Imported kitchen units", province: null, size: "Large", blackOwned51: false, origin: "imported" },
  { id: "sup-assembler", name: "Tembiko Cabinet Assembly", supplies: "Units assembled in South Africa from imported panels", province: "Gauteng", size: "QSE", blackOwned51: true, origin: "assembled_locally" },
  { id: "sup-local-kzn", name: "Marovane Board and Panel", supplies: "Units made in South Africa", province: "KwaZulu-Natal", size: "QSE", blackOwned51: true, origin: "local" },
  { id: "sup-local-wc", name: "Dovelin Joinery Works", supplies: "Units made in South Africa", province: "Western Cape", size: "EME", blackOwned51: true, origin: "local" },
  { id: "sup-tops", name: "Sentrelle Tops and Sinks", supplies: "Worktops and sinks", province: "Gauteng", size: "Large", blackOwned51: false, origin: null },
  { id: "sup-parts", name: "Hingeline Hardware", supplies: "Hinges, runners, edging and fixings", province: "Gauteng", size: "EME", blackOwned51: true, origin: null },
];
// Share of each unit's value made in South Africa, by origin. Assumptions for the demo.
export const LOCAL_SHARE: Record<Origin, number> = { imported: 0.05, assembled_locally: 0.45, local: 0.9 };

/* ---------- catalogue, mirrors the live catalogue_items rows ---------- */
function buildCatalogue() {
  const row = (category: string, item_type: string, code: string, name: string, sort_order: number, extra: Record<string, unknown> = {}) => ({ id: `cat-${category}-${item_type}-${code}`, category, item_type, code, name, description: "", brand: null, rate_minor: null, low_minor: null, high_minor: null, factor: null, unit: null, source: null, source_read_on: null, sort_order, ...extra });
  const list = (category: string, type: string, items: [string, string][]) => items.map(([code, name], index) => row(category, type, code, name, index + 1));
  return [
    row("kitchen", "tier", "budget", "Budget", 1, { rate_minor: RATES.tiers.budget, unit: "per_metre", source: "Leroy Merlin Modukitchen white, 3m kitchen R11,717 incl. laminate worktop", source_read_on: "2026-12-22" }),
    row("kitchen", "tier", "mid", "Mid", 2, { rate_minor: RATES.tiers.mid, unit: "per_metre", source: "Leroy Merlin Modukitchen grey with drawers, 3m kitchen R13,271 incl. laminate worktop", source_read_on: "2026-12-22" }),
    row("kitchen", "tier", "premium", "Premium", 3, { rate_minor: RATES.tiers.premium, unit: "per_metre", source: "SA Pine Furniture via Leroy Merlin marketplace with quartz top, 3m kitchen about R27,600", source_read_on: "2026-12-22" }),
    ...list("kitchen", "door", [["white", "White matt"], ["grey", "Grey matt"], ["charcoal", "Charcoal"], ["oak", "Oak woodgrain"], ["pine", "Natural pine"], ["sage", "Sage green"]]),
    ...list("kitchen", "worktop", [["laminate_oak", "Laminate, oak look"], ["laminate_stone", "Laminate, white stone look"], ["quartz_white", "Quartz, white"], ["solid_wood", "Solid wood"]]),
    ...list("kitchen", "handle", [["bar_steel", "Brushed steel bar"], ["bar_black", "Matt black bar"], ["knob", "Round knobs"], ["handleless", "Handleless"]]),
    row("kitchen", "rate", "install_per_kitchen", "Installation, whole kitchen", 1, { rate_minor: RATES.installPerKitchen, unit: "fixed", source: "Fixed rate for now, set by BetaX on 24 December 2026", source_read_on: "2026-12-24" }),
    row("kitchen", "rate", "install_per_unit", "Repair per unit", 2, { rate_minor: RATES.repairPerUnit, unit: "per_unit", source: "Builders Kitchen Select fitment rate, per unit", source_read_on: "2026-12-22" }),
    ...list("suit", "style", [["two_piece", "Two-piece, single-breasted"], ["double_breasted", "Double-breasted"], ["three_piece", "Three-piece with waistcoat"], ["tuxedo", "Dinner suit"], ["mandarin", "Mandarin collar"], ["linen_summer", "Unstructured summer suit"]]),
    ...list("suit", "fabric", [["navy_wool", "Navy wool"], ["charcoal_wool", "Charcoal wool"], ["light_grey", "Light grey"], ["black", "Black"], ["beige_linen", "Beige linen"], ["brown_check", "Brown check"]]),
  ];
}

// Same sums as kitchen_price_band() in the database.
export function priceBand(start: string, tier: string | undefined, wallLength: number | null, unitCount: number | null) {
  const units = unitCount ?? Math.max(1, Math.ceil((wallLength ?? 3) * RATES.unitsPerMetre));
  const repair = start === "repair";
  const installLow = repair ? down(units * RATES.repairPerUnit) : RATES.installPerKitchen;
  const installHigh = repair ? up(units * RATES.repairPerUnit * RATES.installSpread) : RATES.installPerKitchen;
  let supplyLow = 0, supplyHigh = 0;
  const basis: { label: string; detail: string; source: string }[] = [];
  if (start === "new_install" && wallLength) {
    const rate = RATES.tiers[tier ?? "budget"] ?? RATES.tiers.budget;
    supplyLow = down(rate * wallLength + RATES.sinkLow); supplyHigh = up(rate * wallLength * RATES.supplySpread + RATES.sinkHigh);
    basis.push({ label: `${(tier ?? "budget").replace(/^./, (c) => c.toUpperCase())} units and worktop`, detail: `${rands(rate)} per metre x ${wallLength}m, upper end +20%`, source: "Retail prices read on 22 December 2026" });
    basis.push({ label: "Sink", detail: `${rands(RATES.sinkLow)} to ${rands(RATES.sinkHigh)}`, source: "Retail prices read on 22 December 2026" });
  }
  basis.push(repair ? { label: "Repair and touch-ups", detail: `${rands(RATES.repairPerUnit)} per unit x ${units} units, upper end +25%`, source: "Placeholder rate until confirmed" } : { label: "Installation", detail: `${rands(RATES.installPerKitchen)} for the whole kitchen, a fixed rate for now`, source: "Set by BetaX on 24 December 2026" });
  return { currency: "ZAR", units, unitsEstimated: unitCount === null, supplyLow, supplyHigh, installLow, installHigh, totalLow: supplyLow + installLow, totalHigh: supplyHigh + installHigh, pricesReadOn: "2026-12-22", basis };
}

const line = (description: string, quantity: number, unit: string, unitPriceMinor: number): Line => ({ description, quantity, unit, unitPriceMinor, lineTotalMinor: Math.round(quantity * unitPriceMinor) });
export const milestoneTitles = (category: string, start: string | null) => category === "suit" ? ["Measurements confirmed", "First fitting", "Final fitting", "Ready for collection"] : start === "repair" ? ["Site check and photos before work", "Repairs and adjustments", "Touch-ups and clean-up", "Handover and sign-off"] : ["Delivery and parts check", "Carcasses assembled and levelled", "Units fixed, worktop and sink fitted", "Doors, handles and touch-ups", "Handover and sign-off"];

export function sampleWorkCard(request: Pick<DemoRequest, "startingPoint" | "wallLengthM" | "unitCount" | "title">) {
  const units = request.unitCount ?? Math.max(1, Math.ceil((request.wallLengthM ?? 3) * RATES.unitsPerMetre));
  const repair = request.startingPoint === "repair";
  return {
    demo: true, title: repair ? "Repair and adjust kitchen units" : "Assemble and fit kitchen units", confidence: 0,
    scope: repair ? `${request.title}. Find the cause, repair or replace the damaged parts, then test and clean up.` : `Assemble, level and fix about ${units} units on one wall, fit the worktop and cut out for the sink.`,
    unitsToFit: repair ? [] : [{ item: "Base units", quantity: Math.ceil(units * 0.57), note: "check plinth height" }, { item: "Wall units", quantity: Math.floor(units * 0.43), note: "" }],
    fixingsAndConsumables: repair ? [{ item: "Replacement parts to match", quantity: units, note: "confirm on site" }, { item: "Sealant, screws and glue", quantity: 1, note: "set" }] : [{ item: "Wall anchors", quantity: units * 2, note: "match to wall type" }, { item: "Worktop bolts and sealant", quantity: 1, note: "set" }],
    touchUps: repair ? ["Make good any marks left by the repair"] : ["Scribe end panels to the wall", "Seal the worktop against the splashback"],
    installerSiteChecks: repair ? ["Turn off water or power to the area first", "Look for damp or damage behind the unit", "Check that matching parts are available"] : ["Measure the wall in three places", "Find water, waste and electrical points before drilling", "Check that the wall can carry wall units"],
    questionsForBuyer: repair ? ["When did it start?", "Do you have any spare parts?"] : ["Is the old kitchen already out?", "Will the units be on site before the start date?"],
  };
}

/* ---------- ledger ---------- */
const paidStates = ["bank_reconciled", "accountant_reviewed", "independently_assured"];
function entry(demo: Pick<DemoData, "journal">, date: string, description: string, source: string, evidence: string, lines: [string, number, number, (string | null)?][]) {
  const clean = lines.filter(([, debit, credit]) => debit || credit).map(([code, debit, credit, jobId]) => ({ code, debit, credit, jobId: jobId ?? null }));
  if (clean.length) demo.journal.push({ id: `je-${demo.journal.length + 1}`, date, description, source, evidence, lines: clean });
}

// Posts a finished job: the customer invoice, the supplier and installer costs, then the payments that have fallen due.
export function postCompletedJob(demo: DemoData, job: DemoJob, today: string, customerDays = 12, supplierDays = 21) {
  const date = isoDay(job.completedAt!);
  const daysOld = Math.round((new Date(today).getTime() - new Date(date).getTime()) / DAY);
  const evidence = daysOld > 18 ? "bank_reconciled" : "source_document_supported";
  const vat = Math.round(job.subtotalMinor * VAT), total = job.subtotalMinor + vat;
  const materials = job.unitsCostMinor + job.topsCostMinor + job.partsCostMinor, inputVat = Math.round((materials + job.deliveryCostMinor) * VAT);
  entry(demo, date, `Invoice ${job.jobNumber}`, "invoice", evidence, [["1100", total, 0], ["4000", 0, job.subtotalMinor, job.id], ["2100", 0, vat]]);
  entry(demo, date, `Materials and delivery for ${job.jobNumber}`, "expense", evidence, [["5000", materials, 0, job.id], ["6000", job.deliveryCostMinor, 0, job.id], ["2100", inputVat, 0], ["2000", 0, materials + job.deliveryCostMinor + inputVat]]);
  entry(demo, date, `Artisan paid for ${job.jobNumber}`, "expense", evidence, [["5200", job.artisanPayMinor, 0, job.id], ["1000", 0, job.artisanPayMinor]]);
  const later = (days: number) => isoDay(new Date(new Date(`${date}T12:00:00`).getTime() + days * DAY));
  if (later(customerDays) <= today) { const fee = wholeRand(total * 0.012); entry(demo, later(customerDays), `Payment received for ${job.jobNumber}`, "payment", evidence, [["1000", total - fee, 0], ["6200", fee, 0, job.id], ["1100", 0, total]]); }
  if (materials && later(supplierDays) <= today) entry(demo, later(supplierDays), `Supplier paid for ${job.jobNumber}`, "payment", evidence, [["2000", materials + job.deliveryCostMinor + inputVat, 0], ["1000", 0, materials + job.deliveryCostMinor + inputVat]]);
  const artisan = demo.artisans.find((a) => a.id === job.artisanId), supplier = demo.suppliers.find((s) => s.id === job.unitSupplierId);
  const add = (name: string | null, description: string, amount: number, code: string) => { if (amount) demo.expenses.push({ id: `exp-${demo.expenses.length + 1}`, expense_date: date, supplier_name: name, description, amount_minor: amount, account_code: code, evidence_status: evidence }); };
  add(supplier?.name ?? null, `Kitchen units, ${job.jobNumber}`, job.unitsCostMinor, "5000");
  add("Sentrelle Tops and Sinks", `Worktop and sink, ${job.jobNumber}`, job.topsCostMinor, "5000");
  add("Hingeline Hardware", `Parts, ${job.jobNumber}`, job.partsCostMinor, "5000");
  add(artisan?.name ?? null, `${job.kind === "installation" ? "Installation" : job.kind === "suit" ? "Tailoring" : "Repair"} work, ${job.jobNumber}`, job.artisanPayMinor, "5200");
}

// Same shape and rules as get_management_accounts() in the database.
export function managementAccounts(demo: DemoData, start: string, end: string) {
  const net = new Map<string, number>(); // debit minus credit
  const jobs = new Map<string, { revenueMinor: number; costsMinor: number; last: string }>();
  const months = new Map<string, { month: string; revenueMinor: number; expensesMinor: number }>();
  for (let d = new Date(`${start.slice(0, 7)}-01T12:00:00`); isoDay(d) <= end && months.size < 60; d.setMonth(d.getMonth() + 1)) months.set(isoDay(d).slice(0, 7), { month: `${isoDay(d).slice(0, 7)}-01`, revenueMinor: 0, expensesMinor: 0 });
  let posted = 0, unreconciled = 0;
  for (const item of demo.journal) {
    if (item.date > end) continue;
    const inPeriod = item.date >= start;
    if (inPeriod) { posted += 1; if (!paidStates.includes(item.evidence)) unreconciled += 1; }
    for (const l of item.lines) {
      const type = ACCOUNTS[l.code].type, trading = type === "revenue" || type === "expense";
      if (trading && !inPeriod) { net.set("3900", (net.get("3900") ?? 0) + l.debit - l.credit); continue; } // earlier results, so the balance sheet balances
      net.set(l.code, (net.get(l.code) ?? 0) + l.debit - l.credit);
      if (!trading) continue;
      const month = months.get(item.date.slice(0, 7));
      const revenue = type === "revenue" ? l.credit - l.debit : 0, cost = type === "expense" ? l.debit - l.credit : 0;
      if (month) { month.revenueMinor += revenue; month.expensesMinor += cost; }
      if (l.jobId) { const job = jobs.get(l.jobId) ?? { revenueMinor: 0, costsMinor: 0, last: "" }; job.revenueMinor += revenue; job.costsMinor += cost; if (item.date > job.last) job.last = item.date; jobs.set(l.jobId, job); }
    }
  }
  const total = (type: string) => sum([...net].filter(([code]) => ACCOUNTS[code].type === type).map(([, value]) => type === "asset" || type === "expense" ? value : -value));
  const revenueMinor = total("revenue"), expensesMinor = total("expense");
  return {
    tenantId: "demo-finance", periodStart: start, periodEnd: end, currency: "ZAR",
    summary: { revenueMinor, expensesMinor, profitMinor: revenueMinor - expensesMinor, assetsMinor: total("asset"), liabilitiesMinor: total("liability"), equityMinor: total("equity") },
    accounts: [...net].sort(([a], [b]) => a.localeCompare(b)).map(([code, value]) => ({ code, name: ACCOUNTS[code].name, type: ACCOUNTS[code].type, balanceMinor: ["asset", "expense"].includes(ACCOUNTS[code].type) ? value : -value })),
    jobs: [...jobs].sort(([, a], [, b]) => b.last.localeCompare(a.last)).map(([jobId, value]) => { const job = demo.jobs.find((j) => j.id === jobId); return { jobId, jobNumber: job?.jobNumber, title: job?.title, revenueMinor: value.revenueMinor, costsMinor: value.costsMinor, marginMinor: value.revenueMinor - value.costsMinor }; }),
    monthly: [...months.values()],
    evidence: { postedEntries: posted, unreconciledEntries: unreconciled },
    profile: { legal_form: "private_company", reporting_framework: "ifrs_for_smes_2015", reporting_currency: "ZAR", financial_year_end_month: 2, vat_registered: true, review_status: "unreviewed" },
    expenses: demo.expenses.filter((e) => e.expense_date >= start && e.expense_date <= end).sort((a, b) => b.expense_date.localeCompare(a.expense_date)).slice(0, 20),
    disclaimer: "Sample data for demonstration. These are not Fixit's results, a forecast or audited figures. The sample assumes that Fixit invoices the customer and pays suppliers and artisans.",
  };
}

/* ---------- localisation and impact ---------- */
// One row per month, in the shape that src/impact.ts adds up. Same jobs as the ledger.
export function impactFacts(demo: DemoData, today = new Date()): ImpactFacts {
  const months = new Map<string, ImpactMonth>();
  const at = (date: string) => {
    const month = isoDay(date).slice(0, 7);
    if (!months.has(month)) months.set(month, { month, installations: 0, repairs: 0, otherJobs: 0, units: { local: 0, assembled: 0, imported: 0, unrecorded: 0 }, unitValue: { local: 0, assembled: 0, imported: 0 }, localUnitValue: 0, customerValue: 0, materials: 0, artisanPay: 0, spendByProvince: {}, spendOverseas: 0, spendEme: 0, spendQse: 0, spendLarge: 0, spendBlackOwned: 0, workDays: 0, people: 0, artisansJoined: 0, artisansVerified: 0, traineesStarted: 0, traineesPassed: 0 });
    return months.get(month)!;
  };
  const suppliersById = new Map(demo.suppliers.map((s) => [s.id, s])), artisansById = new Map(demo.artisans.map((a) => [a.id, a]));
  for (const job of demo.jobs) {
    if (job.status !== "completed") continue;
    const row = at(job.completedAt!);
    // Every rand paid to a supplier or an artisan for this job.
    const pay = (amount: number, to?: { province: Province | null; size: Size; blackOwned51: boolean }) => {
      if (!amount || !to) return;
      if (!to.province) { row.spendOverseas += amount; return; }
      row.spendByProvince[to.province] = (row.spendByProvince[to.province] ?? 0) + amount;
      if (to.size === "EME") row.spendEme += amount; else if (to.size === "QSE") row.spendQse += amount; else row.spendLarge += amount;
      if (to.blackOwned51) row.spendBlackOwned += amount;
    };
    pay(job.unitsCostMinor, suppliersById.get(job.unitSupplierId ?? "")); pay(job.topsCostMinor, suppliersById.get("sup-tops")); pay(job.partsCostMinor, suppliersById.get("sup-parts")); pay(job.artisanPayMinor, artisansById.get(job.artisanId));
    if (job.kind === "installation") {
      row.installations += 1;
      if (!job.origin) row.units.unrecorded += job.units;
      else { const o = job.origin === "assembled_locally" ? "assembled" : job.origin; row.units[o] += job.units; row.unitValue[o] += job.unitsCostMinor; row.localUnitValue += Math.round(job.unitsCostMinor * LOCAL_SHARE[job.origin]); }
    } else if (job.kind === "suit") row.otherJobs += 1; else row.repairs += 1;
    row.customerValue += job.subtotalMinor; row.materials += job.unitsCostMinor + job.topsCostMinor + job.partsCostMinor; row.artisanPay += job.artisanPayMinor;
    row.workDays += job.crew * job.days; row.people += job.crew;
  }
  for (const a of demo.artisans) {
    at(a.joinedAt).artisansJoined += 1;
    if (a.verifiedAt) at(a.verifiedAt).artisansVerified += 1;
    if (a.traineesAt) at(a.traineesAt).traineesStarted += a.trainees;
    if (a.passedAt) at(a.passedAt).traineesPassed += a.traineesPassed;
  }
  return { isSample: true, today: isoDay(today), months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)), recorded: { origin: true, supplier: true, workDays: true, trainees: true } };
}

/* ---------- the data set ---------- */
export function buildDemo(now = new Date()): DemoData {
  const rng = randomiser(20261229);
  const today = isoDay(now);
  const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  // At least two full calendar years before this one is half over, so years, quarters and months can be compared.
  const history = new Date(now.getFullYear() - (now.getMonth() >= 6 ? 2 : 3), 0, 1), span = now.getTime() - history.getTime();
  const along = (share: number, plusDays = 0) => { const d = new Date(history.getTime() + span * share + plusDays * DAY); return d.getTime() < now.getTime() - DAY ? d.toISOString() : null; };
  const ago = (days: number, hour = 10) => { const d = new Date(now.getTime() - days * DAY); if (Number.isInteger(days)) d.setHours(hour, (days * 7) % 60, 0, 0); return (d > now ? now : d).toISOString(); };
  const ahead = (days: number) => new Date(now.getTime() + days * DAY).toISOString();

  const users: DemoUser[] = userSeed.map(([person, organisation, channel, town, province, adminRole], i) => ({
    id: `user-${i + 1}`, name: organisation ? `${person} · ${organisation}` : person, organisation, channel, email: `${person.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/ /g, ".")}@example.com`, area: `${town}, ${province}`, province, adminRole, joinedAt: along((i / 20) * 0.6, 1)!, lastSeenAt: ago(i % 6, 8 + (i % 9)),
  }));

  const artisans: DemoArtisan[] = [];
  for (const [tradeKey, provinces] of tradePlan) provinces.forEach((province, index) => {
    const n = artisans.length, trade = trades[tradeKey], stem = stems[n];
    // The first business in each trade joins at the start; the rest follow through the years.
    const joined = (index / provinces.length) * 0.96, verifiedAt = n % 5 === 3 || n % 9 === 7 ? null : along(joined, 40), qualification = verifiedAt ? "verified" : n % 9 === 7 ? "none" : "pending";
    const traineesAt = (tradeKey === "install" ? index % 2 === 0 : index % 4 === 0) ? along(joined, 75) : null, trainees = traineesAt ? 1 + Number(n % 6 === 0) : 0, passedAt = traineesAt && n % 4 !== 2 ? along(joined, 250 + (n * 53) % 260) : null;
    const name = `${stem} ${trade.suffix[index % trade.suffix.length]}`;
    artisans.push({
      id: `art-${n + 1}`, name, initials: name.split(" ").slice(0, 2).map((w) => w[0]).join(""), trade: trade.name, skills: [...trade.skills[index % trade.skills.length]], province, area: `${towns[province][index % towns[province].length]}, ${province}`,
      email: `${stem.toLowerCase().replace(/ /g, "")}@example.com`, rateRand: Math.round(rng.between(trade.rate[0], trade.rate[1]) / 10) * 10, rating: 0, reviews: 0, jobsDone: 0, color: palette[n % palette.length], available: ["Today", "Tomorrow", "This week", "Next week"][n % 4],
      size: n % 11 === 6 ? "QSE" : "EME", blackOwned51: n % 4 !== 1, qualification, trainees, traineesPassed: passedAt ? 1 : 0, joinedAt: along(joined, 2) ?? ago(2), verifiedAt, traineesAt, passedAt,
    });
  });

  const demo: DemoData = {
    version: DEMO_VERSION, builtAt: now.toISOString(), historyStart: isoDay(history), periodStart: isoDay(start), buyerId: "user-1", installerId: "art-1", tailorId: "art-49", users, artisans, suppliers: suppliers.map((s) => ({ ...s })), catalogue: buildCatalogue(), requests: [], jobs: [], projects: [], bomItems: [],
    journal: [], expenses: [], serviceRequests: [], verifications: [], cases: [], actions: [], configuration: [], modelRuns: [], approvals24h: 0, accessAudit: [], incidents: [], events: [], daily: [], csf: [], media: {}, counter: 1000,
  };

  buildWork(demo, rng, now, start, history);
  buildFurniture(demo, now, ago, ahead);
  buildSuits(demo, now, ago, ahead);
  numberAndPost(demo, now, history, today);
  buildOperations(demo, rng, now, ago, ahead);
  return demo;
}

type Draft = Omit<DemoRequest, "requestNumber"> & { requestNumber: number };
const tradeOf = (demo: DemoData, trade: Trade) => demo.artisans.filter((a) => a.trade === trades[trade].name);
const terms = "50% deposit, balance on handover.";

const repairKinds: { trade: Trade; title: string; description: string; units: number; parts: number; line: string }[] = [
  { trade: "cabinet", title: "Cupboard doors have dropped", description: "Four doors no longer close and two hinges have pulled out.", units: 4, parts: 24_000, line: "Re-hang doors and replace hinges" },
  { trade: "cabinet", title: "Drawer runners broken", description: "Three drawers stick or fall out.", units: 3, parts: 39_000, line: "Replace drawer runners" },
  { trade: "cabinet", title: "Water damage under the sink", description: "The base unit under the sink has swollen and the edging is peeling.", units: 2, parts: 68_000, line: "Rebuild base unit and re-edge" },
  { trade: "tops", title: "Worktop joint has opened", description: "The laminate has lifted at the corner joint.", units: 2, parts: 46_000, line: "Re-seal and clamp worktop joint" },
  { trade: "plumbing", title: "Leaking kitchen mixer", description: "The mixer drips and the cupboard below is damp.", units: 1, parts: 62_000, line: "Replace mixer and seal trap" },
  { trade: "cabinet", title: "Chipped edging on eight doors", description: "Edging is chipped on the doors nearest the oven.", units: 5, parts: 31_000, line: "Re-edge doors" },
  { trade: "electrical", title: "Extractor fan and light not working", description: "The extractor over the hob has stopped.", units: 1, parts: 54_000, line: "Repair extractor and light" },
  { trade: "tiling", title: "Loose splashback tiles", description: "Six tiles behind the hob are loose.", units: 2, parts: 18_000, line: "Refit and grout splashback tiles" },
];

function buildWork(demo: DemoData, rng: Random, now: Date, start: Date, history: Date) {
  const installers = tradeOf(demo, "install");
  const load = new Map<string, number>();
  const choose = (all: DemoArtisan[], province: Province, stamp: Date) => {
    const list = all.filter((a) => a.joinedAt <= stamp.toISOString()), near = list.filter((a) => a.province === province), gauteng = list.filter((a) => a.province === "Gauteng"), pool = near.length ? near : gauteng.length ? gauteng : list;
    const chosen = [...pool].sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0];
    load.set(chosen.id, (load.get(chosen.id) ?? 0) + 1); return chosen;
  };
  // Who orders what. Developers and student housing order several kitchens, one request per kitchen.
  const installQueue = [2, 1, 3, 4, 1, 2, 5, 9, 3, 4, 8, 1, 2, 6, 7, 3, 12, 4, 1, 8, 2, 10, 5, 3, 1, 4, 13, 7, 2, 6, 8, 1, 3, 16, 4, 2, 17, 5, 1, 3, 8, 14, 2, 4, 7, 1, 18, 6, 3, 2, 8, 19, 1, 4, 15, 20, 3].map((n) => demo.users[n - 1]);
  const repairQueue = [1, 6, 9, 7, 1, 11, 6, 2, 7, 16, 1, 12, 6, 17, 7, 10, 1, 18, 6, 3, 14, 1, 7, 19, 6, 13, 1, 15, 7, 4, 20, 7, 6, 9, 7, 2, 1, 16, 6, 11, 1].map((n) => demo.users[n - 1]);
  const installMonths = [3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 7, 5], repairMonths = [2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 4];
  const doors = ["white", "grey", "oak", "white", "charcoal", "sage", "grey", "pine"], tops = ["laminate_oak", "laminate_stone", "laminate_oak", "quartz_white"], handles = ["bar_steel", "bar_black", "handleless", "knob"];

  const inMonth = (month: number, slot: number, slots: number, base = start) => {
    const first = new Date(base.getFullYear(), base.getMonth() + month, 1), last = new Date(base.getFullYear(), base.getMonth() + month + 1, 0);
    const limit = Math.min(last.getTime(), now.getTime() - DAY), at = first.getTime() + ((slot + 0.6) / slots) * (limit - first.getTime());
    const d = new Date(Math.max(first.getTime(), at)); d.setHours(14, 20, 0, 0); return d > now ? new Date(now.getTime() - 3_600_000) : d;
  };

  let kitchenNo = 1;
  const install = (user: DemoUser, status: DemoRequest["status"], stamp: Date, index: number, progress = 0) => {
    const start_ = index % 5 === 4 ? "units_bought" : "new_install";
    const wall = [2.4, 3, 3, 3.6, 2.7, 4.2, 3, 3.3][index % 8], tier = ["budget", "budget", "mid", "budget", "mid", "premium", "budget", "mid"][(index * 3) % 8];
    const units = Math.max(1, Math.ceil(wall * RATES.unitsPerMetre));
    const place = user.channel === "End user" ? `New kitchen, ${wall}m` : user.channel === "Student accommodation" ? `Shared kitchen ${kitchenNo % 9 + 1}, floor ${kitchenNo % 4 + 1}` : user.channel === "Reseller" ? `Customer kitchen ${kitchenNo + 100}` : `Unit ${kitchenNo + 10} kitchen`;
    kitchenNo += 1;
    const selections: Record<string, string> = { door: doors[index % doors.length], worktop: tops[index % tops.length], handle: handles[index % handles.length], ...(start_ === "new_install" ? { tier } : {}) };
    const quoteFor = (artisan: DemoArtisan) => {
      const items: Line[] = [];
      if (start_ === "new_install") items.push(line("Units, worktop and sink", 1, "set", tens(RATES.tiers[tier] * wall * rng.between(1.02, 1.13) + rng.between(RATES.sinkLow, 210_000))));
      items.push(line("Assemble, level and fix the whole kitchen", 1, "kitchen", RATES.installPerKitchen), line("Delivery, touch-ups and clean-up", 1, "job", tens(rng.between(55_000, 95_000))));
      return { artisan, items };
    };
    pushRequest(demo, rng, { user, category: "kitchen", start: start_, title: place, description: start_ === "units_bought" ? "The flat-pack units are bought and in the room, still boxed." : "One straight run. The sink stays where it is.", wall, unitCount: index % 3 === 0 ? units : null, selections, status, stamp, progress, main: choose(installers, user.province, stamp), others: installers, quoteFor,
      costs: (quote) => { const supply = quote.lineItems.find((l) => l.unit === "set")?.lineTotalMinor ?? 0, cost = wholeRand(supply * 0.78), topsCost = wholeRand(cost * 0.27); return { unitsCostMinor: cost - topsCost, topsCostMinor: topsCost, partsCostMinor: 0, artisanPayMinor: RATES.installPerKitchen, deliveryCostMinor: wholeRand((quote.lineItems.at(-1)?.lineTotalMinor ?? 0) * 0.7) }; },
      kind: "installation", units, crew: units > 8 ? 3 : 2, days: units > 8 ? 2 : units > 6 ? 1.5 : 1,
      origin: start_ === "units_bought" ? null : originFor(index, stamp, history, now) });
  };
  const repair = (user: DemoUser, status: DemoRequest["status"], stamp: Date, index: number, progress = 0) => {
    const kind = repairKinds[index % repairKinds.length];
    pushRequest(demo, rng, { user, category: "kitchen", start: "repair", title: kind.title, description: kind.description, wall: null, unitCount: kind.units, selections: {}, status, stamp, progress, main: choose(tradeOf(demo, kind.trade), user.province, stamp), others: tradeOf(demo, "cabinet"),
      quoteFor: (artisan) => ({ artisan, items: [line(kind.line, kind.units, "unit", RATES.repairPerUnit), line("Parts and materials", 1, "set", tens(kind.parts * rng.between(1.25, 1.4))), line("Call-out and clean-up", 1, "job", tens(rng.between(25_000, 45_000)))] }),
      costs: (quote) => ({ unitsCostMinor: 0, topsCostMinor: 0, partsCostMinor: kind.parts, artisanPayMinor: wholeRand((quote.subtotalMinor - kind.parts) * 0.86), deliveryCostMinor: 0 }),
      kind: "repair", units: 0, crew: kind.units > 3 ? 2 : 1, days: kind.units > 3 ? 1 : 0.5, origin: null });
  };

  // Earlier years, for comparisons. These jobs keep their money, units and people, but not the full request and quotes.
  const early = (start.getFullYear() - history.getFullYear()) * 12 + start.getMonth() - history.getMonth(), known = (list: DemoUser[], stamp: Date, n: number) => { const joined = demo.users.filter((u) => u.joinedAt <= stamp.toISOString()), next = list[n % list.length]; return joined.includes(next) ? next : joined[n % joined.length] ?? demo.users[0]; };
  let i = 0, r = 0;
  for (let month = 0; month < early; month += 1) {
    const age = month / Math.max(1, early), season = [0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, -1][month % 12], installs = Math.max(1, 1 + Math.round(age * 2) + season), repairs = 1 + Math.round(age) + (month % 3 === 1 ? 1 : 0);
    for (let slot = 0; slot < installs; slot += 1) { const stamp = inMonth(month, slot, installs, history); install(known(installQueue, stamp, i), "completed", stamp, i); i += 1; }
    for (let slot = 0; slot < repairs; slot += 1) { const stamp = inMonth(month, slot, repairs, history); repair(known(repairQueue, stamp, r), "completed", stamp, r); r += 1; }
  }
  demo.jobs.forEach((job) => { job.milestones = []; job.quoteId = null; job.requestId = null; });
  demo.requests = [];
  i = 0; r = 0;
  installMonths.forEach((count, month) => { for (let slot = 0; slot < count; slot += 1) { install(installQueue[i % installQueue.length], "completed", inMonth(month, slot, count), i); i += 1; } });
  repairMonths.forEach((count, month) => { for (let slot = 0; slot < count; slot += 1) { repair(repairQueue[r % repairQueue.length], "completed", inMonth(month, slot, count), r); r += 1; } });
  const recent = (days: number) => new Date(now.getTime() - days * DAY - 3 * 3_600_000);
  // Work under way, quoted and open. User 1 is the buyer that the demo shows, so they have one of each.
  ([[1, 9, 2], [2, 8, 3], [4, 7, 1], [1, 6, 0], [3, 6, 2], [8, 5, 1], [5, 4, 0], [11, 3, 1]] as const).forEach(([u, days, done]) => { install(demo.users[u - 1], done ? "in_progress" : "accepted", recent(days), i, done); i += 1; });
  ([[1, 3, 1], [6, 2, 2], [9, 2, 0], [7, 1, 1]] as const).forEach(([u, days, done]) => { repair(demo.users[u - 1], done ? "in_progress" : "accepted", recent(days), r, done); r += 1; });
  ([[1, 3], [2, 3], [3, 2], [16, 2], [8, 2], [4, 1]] as const).forEach(([u, days]) => { install(demo.users[u - 1], "quoted", recent(days), i); i += 1; });
  ([[1, 2], [12, 2], [6, 1]] as const).forEach(([u, days]) => { repair(demo.users[u - 1], "quoted", recent(days), r); r += 1; });
  ([[1, 1], [17, 1], [5, 1], [3, 0], [18, 0]] as const).forEach(([u, days]) => { install(demo.users[u - 1], "open", recent(days), i); i += 1; });
  ([[7, 1], [13, 0], [10, 0]] as const).forEach(([u, days]) => { repair(demo.users[u - 1], "open", recent(days), r); r += 1; });
  install(demo.users[13], "cancelled", recent(40), i); repair(demo.users[14], "cancelled", recent(25), r);
}

// The mix moves from mostly imported units towards local ones over the sample years.
function originFor(index: number, stamp: Date, start: Date, now: Date): Origin {
  const age = (stamp.getTime() - start.getTime()) / Math.max(1, now.getTime() - start.getTime()), roll = (index * 0.618034) % 1;
  const imported = 0.62 - age * 0.46, local = 0.25 + age * 0.38;
  return roll < imported ? "imported" : roll < imported + local ? "local" : "assembled_locally";
}

type Plan = {
  user: DemoUser; category: "kitchen" | "suit"; start: DemoRequest["startingPoint"]; title: string; description: string; wall: number | null; unitCount: number | null; selections: Record<string, string>; status: DemoRequest["status"]; stamp: Date; progress: number;
  main: DemoArtisan; others: DemoArtisan[]; quoteFor: (artisan: DemoArtisan) => { artisan: DemoArtisan; items: Line[] }; costs: (quote: DemoQuote) => Pick<DemoJob, "unitsCostMinor" | "topsCostMinor" | "partsCostMinor" | "artisanPayMinor" | "deliveryCostMinor">;
  kind: DemoJob["kind"]; units: number; crew: number; days: number; origin: Origin | null; measurements?: Record<string, number>;
};
export const makeQuote = (id: string, artisanId: string, status: DemoQuote["status"], items: Line[], createdAt: string, extra: Partial<DemoQuote> = {}): DemoQuote => {
  const subtotalMinor = sum(items.map((l) => l.lineTotalMinor)), vatMinor = Math.round(subtotalMinor * VAT);
  return { id, quoteNumber: "", artisanId, status, subtotalMinor, vatMinor, totalMinor: subtotalMinor + vatMinor, validUntil: isoDay(new Date(new Date(createdAt).getTime() + 14 * DAY)), createdAt, lineItems: items, timeline: "2 working days once units are on site", guarantee: "12 months on workmanship", paymentTerms: terms, notes: "", ...extra };
};

function pushRequest(demo: DemoData, rng: Random, plan: Plan) {
  const id = `req-${demo.jobs.length + demo.requests.length + 1}`, live = ["open", "quoted"].includes(plan.status), finished = plan.status === "completed";
  const back = (days: number) => new Date(plan.stamp.getTime() - days * DAY).toISOString();
  const createdAt = live ? plan.stamp.toISOString() : back(finished ? 13 : 4);
  const repair = plan.start === "repair";
  const quotes: DemoQuote[] = [];
  if (!["open", "cancelled"].includes(plan.status)) {
    const rivals = plan.others.filter((a) => a.id !== plan.main.id && a.province === plan.main.province).slice(0, 2);
    [plan.main, ...rivals].forEach((artisan, index) => {
      const { items } = plan.quoteFor(artisan);
      const status = plan.status === "quoted" ? "submitted" : index === 0 ? "accepted" : "declined";
      quotes.push(makeQuote(`${id}-q${index + 1}`, artisan.id, status, items, back(live ? 0 : finished ? 11 : 2), { timeline: repair ? "Half a day" : plan.category === "suit" ? "3 weeks, two fittings" : index === 1 ? "3 working days once units are on site" : "2 working days once units are on site", guarantee: plan.category === "suit" ? "Free alterations for 3 months" : index === 2 ? "6 months on workmanship" : "12 months on workmanship" }));
    });
  }
  const request: Draft = {
    id, requestNumber: 0, category: plan.category, userId: plan.user.id, startingPoint: plan.start, title: plan.title, description: plan.description, areaLabel: plan.user.area, wallLengthM: plan.wall, unitCount: plan.unitCount, selections: plan.selections, measurements: plan.measurements ?? {},
    photoPaths: plan.category === "kitchen" ? [repair ? "demo/room/repair" : `demo/room/${plan.start}`] : [], mockups: [], priceBand: plan.category === "kitchen" ? priceBand(plan.start!, plan.selections.tier, plan.wall, plan.unitCount) : null, workCard: null, status: plan.status, createdAt, updatedAt: plan.stamp.toISOString(), quotes, jobId: null,
  };
  if (plan.category === "kitchen") request.workCard = sampleWorkCard(request);
  if (plan.category === "kitchen" && !repair && plan.status !== "open") request.mockups.push({ id: `${id}-m1`, path: `demo/mockup/${plan.selections.door}/${plan.selections.worktop}/${plan.selections.handle}`, usedPhoto: true, caption: "Sample picture for the demo, standing in for a generated mockup. No image model was called." });
  const accepted = quotes.find((q) => q.status === "accepted");
  if (accepted) {
    const jobId = `job-${demo.jobs.length + 1}`, acceptedAt = back(finished ? 9 : 1), titles = milestoneTitles(plan.category, plan.start);
    const milestones = titles.map((title, index): DemoMilestone => {
      const done = finished || index < plan.progress;
      return { id: `${jobId}-s${index + 1}`, title, description: "Add a photo of the finished stage for the buyer", status: done ? "completed" : "pending", sequence: index + 1, targetAt: new Date(new Date(acceptedAt).getTime() + (index + 1) * 2 * DAY).toISOString(), evidence: done && index % 2 === 0 ? [{ description: index === 0 ? "Checked against the work card. All parts on site." : "Stage finished, photos taken.", path: null, createdAt: plan.stamp.toISOString() }] : [] };
    });
    demo.jobs.push({ id: jobId, jobNumber: "", requestId: id, projectId: null, kind: plan.kind, title: plan.title, userId: plan.user.id, artisanId: plan.main.id, status: finished ? "completed" : plan.progress ? "in_progress" : "accepted", acceptedAt, completedAt: finished ? plan.stamp.toISOString() : null, milestones, quoteId: accepted.id, subtotalMinor: accepted.subtotalMinor, ...plan.costs(accepted), units: plan.units, origin: plan.origin, unitSupplierId: plan.origin === "imported" ? "sup-overseas" : plan.origin === "assembled_locally" ? "sup-assembler" : plan.origin === "local" ? (plan.user.province === "Western Cape" ? "sup-local-wc" : "sup-local-kzn") : null, crew: plan.crew, days: plan.days });
    request.jobId = jobId;
  }
  demo.requests.push(request);
}

function buildSuits(demo: DemoData, now: Date, ago: (d: number, h?: number) => string, _ahead: (d: number) => string) {
  const rng = randomiser(77), tailors = tradeOf(demo, "tailoring");
  const suit = (user: DemoUser, status: DemoRequest["status"], days: number, progress: number, title: string, style: string, fabric: string, price: number) => pushRequest(demo, rng, {
    user, category: "suit", start: null, title, description: "Slim fit, for a work event.", wall: null, unitCount: null, selections: { style, fabric }, measurements: { height: 178, chest: 101, waist: 86, sleeve: 64, inseam: 80 }, status, stamp: new Date(ago(days)), progress, main: tailors[0], others: tailors,
    quoteFor: (artisan) => ({ artisan, items: [line(`${title}, made to measure`, 1, "suit", price), line("Fittings and alterations", 2, "fitting", 35_000)] }),
    costs: (quote) => ({ unitsCostMinor: 0, topsCostMinor: 0, partsCostMinor: 0, artisanPayMinor: wholeRand(quote.subtotalMinor * 0.88), deliveryCostMinor: 0 }), kind: "suit", units: 0, crew: 1, days: 4, origin: null });
  const u = demo.users;
  suit(u[0], "completed", 34, 0, "Navy two-piece suit", "two_piece", "navy_wool", 420_000);
  suit(u[8], "in_progress", 6, 1, "Charcoal three-piece suit", "three_piece", "charcoal_wool", 510_000);
  suit(u[0], "quoted", 2, 0, "Light grey two-piece suit", "two_piece", "light_grey", 395_000);
  suit(u[12], "open", 1, 0, "Beige summer suit", "linen_summer", "beige_linen", 380_000);
}

// The Repairs page: furniture work requests, one at each stage.
function buildFurniture(demo: DemoData, now: Date, ago: (d: number, h?: number) => string, ahead: (d: number) => string) {
  const artisan = tradeOf(demo, "furniture")[0];
  const rows: [string, string, string, string, string, number][] = [
    ["Dining table with a split top", "table", "repair", "invoiced", "Glue and clamp the split, sand back and re-oil the top.", 58],
    ["Pantry cupboard assembly", "cupboard", "assembly", "invoiced", "Assemble a flat-pack pantry cupboard and fix it to the wall.", 23],
    ["Six kitchen chairs with loose joints", "chairs", "repair", "in_production", "Take the joints apart, re-glue and replace two seats.", 6],
    ["Built-in bedroom cupboard doors", "cupboard", "repair_and_installation", "accepted", "Replace two warped doors and refit the runners.", 4],
    ["Kitchen island with a broken drawer", "kitchen unit", "repair", "quoted", "Rebuild the drawer box and replace the runners.", 2],
    ["Breakfast nook bench", "bench", "installation", "brief_draft", "Fit a corner bench and fix it to the wall.", 0],
  ];
  rows.forEach(([title, type, work, status, scope, days], index) => {
    const id = `proj-${index + 1}`, bomId = `bom-${index + 1}`, priced = status !== "brief_draft", stamp = ago(days);
    const items = [["Timber", "Hardwood or matching board", 2, "length", 18_000], ["Fixings", "Hinges, runners, screws and glue", 1, "set", 14_500], ["Finish", "Oil, edging or lacquer", 1, "set", 9_500]] as const;
    items.forEach(([name, spec, qty, unit, cost], n) => demo.bomItems.push({ id: `${bomId}-${n}`, bom_id: bomId, category: "Material", item_name: name, specification: spec, quantity: qty, unit, unit_cost_minor: priced ? cost : 0, waste_percent: 5, supplier_note: "", sequence_no: n + 1 }));
    const materials = priced ? Math.round(sum(items.map(([, , qty, , cost]) => qty * cost * 1.05))) : 0, labour = priced ? 165_000 + index * 22_000 : 0, markup = priced ? 32_000 : 0, subtotal = materials + labour + markup, total = Math.round(subtotal * 1.15);
    const hasJob = ["accepted", "in_production", "invoiced"].includes(status), jobId = hasJob ? `job-${demo.jobs.length + 1}` : null;
    const milestones = ["Site check and photos", "Repair or assembly", "Finish and fit", "Handover"].map((t, n): DemoMilestone => ({ id: `${id}-s${n + 1}`, title: t, description: "Add a photo and a short note as evidence", status: status === "invoiced" || (status === "in_production" && n < 2) ? "completed" : "pending", sequence: n + 1, targetAt: ahead(n * 2 - days), evidence: [] }));
    if (jobId) demo.jobs.push({ id: jobId, jobNumber: "", requestId: null, projectId: id, kind: "furniture", title, userId: demo.buyerId, artisanId: artisan.id, status: status === "invoiced" ? "completed" : status === "in_production" ? "in_progress" : "accepted", acceptedAt: ago(days + 5), completedAt: status === "invoiced" ? stamp : null, milestones, quoteId: null, subtotalMinor: subtotal, unitsCostMinor: 0, topsCostMinor: 0, partsCostMinor: materials, artisanPayMinor: labour, deliveryCostMinor: 0, units: 0, origin: null, unitSupplierId: null, crew: 1, days: 1 });
    demo.projects.push({
      id, project_number: index + 1, title, furniture_type: type, work_type: work, installation_area: work === "repair" ? "workshop" : "kitchen", photo_count: 2, status, description: scope, scope, bom_id: bomId, job_id: jobId, created_at: ago(days + 9), updated_at: stamp,
      site_assessment: { siteSurveyRequired: work !== "repair", partsCompleteness: "complete", unitSupplyStatus: work === "repair" ? "not_applicable" : "on_site", artisanVerificationChecklist: ["Measure the piece and the space", "Check the wall before drilling", "Agree the finish with the client"] },
      materials_minor: materials, labour_minor: labour, markup_minor: markup, vat_minor: total - subtotal, total_minor: total, quote_id: priced ? `${id}-q` : null, quote_number: priced ? `FQ-${String(index + 1).padStart(5, "0")}` : null, quote_status: hasJob ? "accepted" : priced ? "submitted" : null, quote_total: priced ? total : null,
      invoice_number: status === "invoiced" ? `INV-F${String(index + 1).padStart(4, "0")}` : null, amount_due_minor: status === "invoiced" ? total : null,
    });
  });
}

function numberAndPost(demo: DemoData, now: Date, start: Date, today: string) {
  const byDate = [...demo.requests].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const counts = { kitchen: 0, suit: 0 };
  for (const request of byDate) {
    request.requestNumber = counts[request.category] += 1;
    const no = String(request.requestNumber).padStart(5, "0");
    request.quotes.forEach((quote, index) => { quote.quoteNumber = `${request.category === "kitchen" ? "KQ" : "SQ"}-${no}-${index + 1}`; });
    const job = demo.jobs.find((j) => j.id === request.jobId);
    if (job) job.jobNumber = `${request.category === "kitchen" ? "KIT" : "SUIT"}-${new Date(job.acceptedAt).getFullYear()}-${no}`;
  }
  const early: Record<string, number> = {};
  for (const job of demo.jobs.filter((j) => !j.requestId && !j.projectId).sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt))) { const year = String(new Date(job.acceptedAt).getFullYear()); job.jobNumber = `KIT-${year}-E${String(early[year] = (early[year] ?? 0) + 1).padStart(4, "0")}`; }
  demo.jobs.filter((j) => j.projectId).forEach((job) => { job.jobNumber = `FUR-${new Date(job.acceptedAt).getFullYear()}-${job.projectId!.slice(5).padStart(5, "0")}`; });

  entry(demo, isoDay(start), "Owner funding", "owner_contribution", "bank_reconciled", [["1000", 60_000_000, 0], ["3000", 0, 60_000_000]]);
  for (const job of demo.jobs.filter((j) => j.status === "completed").sort((a, b) => a.completedAt!.localeCompare(b.completedAt!))) {
    postCompletedJob(demo, job, today, 6 + (Number(job.id.slice(4)) % 16));
    const artisan = demo.artisans.find((a) => a.id === job.artisanId)!;
    artisan.jobsDone += 1; if (Number(job.id.slice(4)) % 4 !== 0) artisan.reviews += 1;
  }
  demo.artisans.forEach((a, i) => { a.rating = a.reviews ? [4.8, 4.6, 4.9, 4.5, 4.7, 4.4][i % 6] : 0; });
  // Deposits already received on work that is under way.
  for (const job of demo.jobs.filter((j) => j.status !== "completed")) { const half = Math.round(job.subtotalMinor * 1.15 / 2); entry(demo, isoDay(job.acceptedAt), `Deposit for ${job.jobNumber}`, "payment", "source_document_supported", [["1000", half, 0], ["2200", 0, half]]); }

  // Monthly running costs, and VAT paid over every second month.
  const monthCount = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth() + 1;
  for (let m = 0; m < monthCount; m += 1) {
    const scale = 0.45 + 0.55 * Math.min(1, m / Math.max(1, monthCount - 12)); // smaller team in the first years
    const date = isoDay(new Date(start.getFullYear(), start.getMonth() + m, 20, 12)); if (date > today) break;
    const evidence = m < monthCount - 1 ? "bank_reconciled" : "source_document_supported";
    ([["5100", 600_000 + Math.max(0, m - monthCount + 12) * 15_000, "Site coordinator, part time"], ["6000", 85_000 + Math.max(0, m - monthCount + 12) * 4_000, "Site visits and fuel"], ["6100", 48_000 + (m % 3) * 21_000, "Drills, levels and blades"], ["6200", 110_000, "Hosting, storage and model usage"], ["6900", 265_000 + (m % 4) * 18_000, "Insurance, phone and bookkeeping"]] as [string, number, string][]).forEach(([code, full, description]) => {
      const amount = Math.round(full * scale / 100) * 100;
      entry(demo, date, description, "expense", evidence, [[code, amount, 0], ["1000", 0, amount]]);
      demo.expenses.push({ id: `exp-${demo.expenses.length + 1}`, expense_date: date, supplier_name: null, description, amount_minor: amount, account_code: code, evidence_status: code === "6000" && m === monthCount - 1 ? "artisan_confirmed" : evidence });
    });
  }
  for (let m = 1; m < monthCount; m += 2) {
    const end = isoDay(new Date(start.getFullYear(), start.getMonth() + m + 1, 0, 12)), date = isoDay(new Date(start.getFullYear(), start.getMonth() + m + 1, 24, 12)); if (date > today) break;
    const owed = -sum(demo.journal.filter((j) => j.date <= end).flatMap((j) => j.lines).filter((l) => l.code === "2100").map((l) => l.debit - l.credit)) - sum(demo.journal.filter((j) => j.date > end).filter((j) => j.source === "vat").flatMap((j) => j.lines).filter((l) => l.code === "2100").map((l) => l.debit));
    if (owed > 0) entry(demo, date, "VAT paid", "vat", "bank_reconciled", [["2100", owed, 0], ["1000", 0, owed]]);
  }
  demo.journal.sort((a, b) => a.date.localeCompare(b.date));
}

function buildOperations(demo: DemoData, rng: Random, now: Date, ago: (d: number, h?: number) => string, ahead: (d: number) => string) {
  const u = demo.users, a = demo.artisans;
  demo.serviceRequests = [
    ["Replace kitchen mixer and seal the sink", "Plumbing", "published", 80_000, 180_000], ["Move an oven socket", "Electrical", "matched", 120_000, 260_000], ["Paint a shared kitchen", "Painting", "published", 350_000, 700_000], ["Refit pantry shelving", "Carpentry", "quoted", 150_000, 320_000], ["Repair a warped cupboard door", "Carpentry", "closed", 60_000, 140_000],
  ].map(([title, discipline, status, low, high], i) => ({ id: `sr-${i + 1}`, title, description: "", discipline, areaLabel: u[0].area, status, budgetMinMinor: low, budgetMaxMinor: high, currencyCode: "ZAR", createdAt: Math.floor(new Date(ago(i * 3)).getTime() / 1000) }));

  demo.verifications = a.flatMap((artisan, i) => {
    const rows: any[] = [];
    if (artisan.qualification !== "none") rows.push({ id: `ver-${i}-t`, artisan_name: artisan.name, verification_type: "Trade qualification", status: artisan.qualification, reference_number: `SAMPLE-T${String(i + 1).padStart(3, "0")}`, expires_at: null, created_at: artisan.verifiedAt ?? artisan.joinedAt });
    if (i % 3 === 0) rows.push({ id: `ver-${i}-i`, artisan_name: artisan.name, verification_type: "Public liability insurance", status: i % 6 === 0 ? "verified" : "pending", reference_number: `SAMPLE-I${String(i + 1).padStart(3, "0")}`, expires_at: ahead(40 + i * 6), created_at: ago(200 - i * 3) });
    return rows;
  }).sort((x, y) => Number(y.status === "pending") - Number(x.status === "pending"));

  const tenant = (i: number) => ({ tenant_id: a[i].id, tenant_name: a[i].name });
  const caseRow = (n: number, title: string, category: string, severity: string, status: string, due: number, about: Record<string, unknown>, owner: number) => ({ id: `case-${n}`, case_number: n, title, category, severity, status, description: title, sla_due_at: due < 0 ? ago(-due) : ahead(due), created_at: ago(6), updated_at: ago(1), owner_user_id: u[owner].id, owner_name: u[owner].name, ...about });
  demo.cases = [
    caseRow(108, "Installer missed a site visit", "marketplace", "high", "in_progress", -0.4, tenant(4), 9), caseRow(107, "Buyer asks for a second quote", "support", "low", "open", 2, { tenant_id: u[8].id, tenant_name: u[8].name }, 9), caseRow(106, "Insurance certificate is about to expire", "verification", "medium", "awaiting_user", 1.2, tenant(9), 10),
    caseRow(105, "Invoice total queried by a developer", "finance", "medium", "in_progress", 0.8, { tenant_id: u[1].id, tenant_name: u[1].name }, 12), caseRow(104, "Damaged worktop on delivery", "marketplace", "high", "escalated", 0.5, tenant(31), 10), caseRow(103, "Cannot open quote on an older phone", "support", "low", "open", 3, { tenant_id: u[17].id, tenant_name: u[17].name }, 9),
    caseRow(102, "Duplicate artisan profile", "verification", "low", "resolved", -3, tenant(20), 10), caseRow(101, "Refund agreed after a late start", "finance", "medium", "closed", -8, { tenant_id: u[15].id, tenant_name: u[15].name }, 12),
  ];
  demo.actions = [
    ["marketplace.intervene", "job", "KIT request 104", "DAMAGED_GOODS", "Pause the job until the replacement worktop is on site.", "high", "pending", 10, 0.3], ["tenant.suspend", "tenant", a[4].name, "MISSED_VISITS", "Third missed visit in a month. Suspend new quotes for 14 days.", "high", "pending", 9, 0.8], ["bulk.export", "report", "Impact summary", "INVESTOR_PACK", "Totals only, no personal details, for a partner meeting.", "critical", "pending", 13, 1],
    ["identity.recover", "user", u[17].name, "LOST_PHONE", "User lost the phone used for sign-in codes. Identity checked by call back.", "standard", "approved", 9, 5], ["user.suspend", "user", "Test account", "SPAM", "Repeated spam requests from one account.", "high", "rejected", 10, 12],
  ].map(([action_type, target_type, target_id, reason_code, justification, risk_level, status, by, days], i) => ({ id: `act-${i + 1}`, action_type, target_type, target_id, reason_code, justification, risk_level, status, requested_at: ago(days as number), requested_by: u[by as number].id, requester_name: u[by as number].name }));
  demo.configuration = [["install.rate.per_kitchen_minor", 2, { value: RATES.installPerKitchen }, "Installation fixed at R5,000 for a whole kitchen for now."], ["sla.case.default_hours", 1, { value: 24 }, "Default response time for new cases."], ["mockups.per_request", 1, { value: 2 }, "Keep image model costs low during the pilot."], ["quotes.valid_days", 1, { value: 14 }, "Default quote validity for artisans."]].map(([configuration_key, version, value, reason], i) => ({ id: `cfg-${i}`, configuration_key, version, value, status: "active", reason, created_at: ago(20 - i) }));
  demo.modelRuns = [{ capability: "kitchen_work_card", count: 9 }, { capability: "kitchen_mockup", count: 6 }, { capability: "quote_comparison", count: 5 }, { capability: "job_summary", count: 4 }, { capability: "message_draft", count: 3 }];
  demo.approvals24h = 11;
  demo.accessAudit = u.filter((x) => x.adminRole).map((x, i) => ({ id: `aud-${i}`, action: "platform_role.changed", fromRole: null, toRole: x.adminRole, createdAt: Math.floor(new Date(ago(30 + i * 9)).getTime() / 1000), actorName: "Demo super admin", targetName: x.name }));

  // Security: sample events and incidents.
  const eventKinds: [string, string, string, string, string][] = [["supabase_auth", "authentication", "signin.password", "info", "success"], ["application", "marketplace", "service_request.create", "info", "success"], ["application", "admin_control_plane", "admin.portal.read", "info", "success"], ["supabase_auth", "authentication", "signin.failed", "low", "denied"], ["vercel_function", "rate_limit", "api.request", "medium", "rate_limited"], ["rbac", "authorization", "security.overview.read", "medium", "denied"], ["application", "finance", "financial_statement.exported", "info", "success"], ["supabase_auth", "authentication", "mfa.challenge", "low", "challenged"], ["application", "ai", "furniture.job_card.generated", "info", "success"], ["vercel_waf", "firewall", "request.blocked", "high", "denied"]];
  demo.events = Array.from({ length: 50 }, (_, i) => { const [source, category, action, severity, outcome] = eventKinds[(i * 3 + (i >> 3)) % eventKinds.length]; return { id: `evt-${i + 1}`, occurred_at: new Date(now.getTime() - (i * 74 + 11) * 60_000).toISOString(), correlation_id: `demo${String(i + 1).padStart(4, "0")}-sample`, source, category, action, severity, outcome, resource_type: null, reason_code: outcome === "denied" ? "SAMPLE" : null }; });
  demo.daily = Array.from({ length: 7 }, (_, i) => ({ day: isoDay(new Date(now.getTime() - (6 - i) * DAY)), info: rng.int(38, 74), low: rng.int(6, 15), medium: rng.int(2, 7), high: [0, 1, 0, 2, 1, 0, 2][i], critical: i === 3 ? 1 : 0 }));
  const incident = (n: number, title: string, category: string, severity: string, status: string, level: number, days: number, csf: string, summary: string, extra: Record<string, unknown> = {}) => {
    const order = ["reported", "triaged", "investigating", "contained", "eradicated", "recovered", "closed"], step = order.indexOf(status), at = (k: number) => new Date(new Date(ago(days)).getTime() + k * 5 * 3_600_000).toISOString();
    const timeline = [{ id: `inc-${n}-0`, at: at(0), kind: "created", from: null, to: null, note: null, actor: u[9].name }, ...order.slice(1, step + 1).map((to, i) => ({ id: `inc-${n}-${i + 1}`, at: at(i + 1), kind: "status", from: order[i], to, note: null, actor: u[11].name }))].reverse();
    return { id: `inc-${n}`, incident_number: n, title, severity, status, summary, category, csf_function: csf, escalation_level: level, detected_at: at(0), respond_by: at(1.4), resolve_by: status === "closed" ? at(9) : ahead(3 - level), triaged_at: step >= 1 ? at(1) : null, contained_at: step >= 3 ? at(3) : null, recovered_at: step >= 5 ? at(5) : null, closed_at: step >= 6 ? at(6) : null, affected_assets: "Sign-in", personal_data_involved: false, payment_data_involved: false, root_cause: null, lessons_learned: null, source_event_id: null, created_at: at(0), updated_at: at(step), owner_user_id: u[11].id, owner_name: u[11].name, timeline, ...extra };
  };
  demo.incidents = [
    incident(14, "Repeated failed sign-ins on one artisan account", "account_takeover", "high", "contained", 2, 1, "respond", "Forty failed sign-ins in ten minutes. The account was locked and the owner was called."), incident(13, "Phishing message that copies a Fixit quote", "phishing", "medium", "investigating", 1, 2, "detect", "Two buyers forwarded a message with a false payment link.", { affected_assets: "Buyers' email" }), incident(12, "Quote photo shared with the wrong installer", "data_exposure", "medium", "triaged", 1, 1, "protect", "One request photo was visible to an installer who had not quoted.", { personal_data_involved: true, affected_assets: "Kitchen photos" }),
    incident(11, "Slow pages for forty minutes", "availability", "low", "closed", 0, 12, "recover", "Database connections ran out during a data load.", { affected_assets: "All pages", root_cause: "A long report held connections open.", lessons_learned: "Reports now run with a time limit." }), incident(10, "Text in an uploaded photo tried to change the work card", "prompt_injection", "low", "closed", 1, 26, "detect", "Words in a photo asked the model to change the scope. The installer check caught it.", { affected_assets: "Work cards", root_cause: "Text inside images was passed on without a warning.", lessons_learned: "The work card now flags text found in photos." }), incident(9, "Lost admin phone", "unauthorised_access", "medium", "closed", 1, 41, "protect", "A support admin lost the phone with their code app.", { root_cause: "Lost device.", lessons_learned: "Remove the old factor within one hour of a report." }),
  ];
  demo.csf = ([["GV.OC", "govern", "Organizational Context", 2, 3], ["GV.RM", "govern", "Risk Management Strategy", 2, 3], ["GV.PO", "govern", "Policy", 2, 3], ["ID.AM", "identify", "Asset Management", 2, 3], ["ID.RA", "identify", "Risk Assessment", 2, 3], ["ID.IM", "identify", "Improvement", 2, 3], ["PR.AA", "protect", "Identity Management, Authentication, and Access Control", 3, 3], ["PR.AT", "protect", "Awareness and Training", 2, 3], ["PR.DS", "protect", "Data Security", 3, 3], ["PR.PS", "protect", "Platform Security", 2, 3], ["DE.CM", "detect", "Continuous Monitoring", 2, 3], ["DE.AE", "detect", "Adverse Event Analysis", 2, 3], ["RS.MA", "respond", "Incident Management", 3, 3], ["RS.AN", "respond", "Incident Analysis", 2, 3], ["RS.CO", "respond", "Incident Response Reporting and Communication", 2, 3], ["RS.MI", "respond", "Incident Mitigation", 2, 3], ["RC.RP", "recover", "Incident Recovery Plan Execution", 1, 3], ["RC.CO", "recover", "Incident Recovery Communication", 1, 3]] as [string, string, string, number, number][]).map(([category_code, csf_function, category_name, current_tier, target_tier], i) => ({ category_code, csf_function, category_name, current_tier, target_tier, evidence: "Sample rating for the demo, not Fixit's own assessment.", sort_order: i, assessed_at: ago(9) }));
}
