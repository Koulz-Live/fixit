// Localisation and impact figures. The page receives one row per calendar month and adds the rows up for
// the year, quarter or month being looked at, so every total agrees with every other. The same code serves
// real records (get_impact_facts in the database) and demo mode (src/demo/data.ts). It has no imports.

export type Origin4 = "local" | "assembled" | "imported" | "unrecorded";
export type ImpactMonth = {
  month: string; // YYYY-MM
  installations: number; repairs: number; otherJobs: number; // finished jobs
  units: Record<Origin4, number>;
  unitValue: { local: number; assembled: number; imported: number }; localUnitValue: number; // cents
  customerValue: number; materials: number; artisanPay: number; // cents, before VAT
  spendByProvince: Record<string, number>; spendOverseas: number; spendEme: number; spendQse: number; spendLarge: number; spendBlackOwned: number; // cents
  workDays: number; people: number;
  artisansJoined: number; artisansVerified: number; traineesStarted: number; traineesPassed: number;
};
export type ImpactFacts = { isSample: boolean; today: string; months: ImpactMonth[]; recorded: { origin: boolean; supplier: boolean; workDays: boolean; trainees: boolean } };
export type View = "year" | "quarter" | "month";
export type Bucket = { key: string; label: string; short: string; months: string[]; unfinished: boolean };

// Plans and benchmarks. These are never recorded results.
export const LOCAL_TARGETS = [35, 50, 65, 75, 80];
export const LOCAL_TARGET_SOURCE = "Measured Markets five-year business plan";
export const PROCUREMENT_BENCHMARK = { value: 75, source: "Medium Term Strategic Framework target, quoted in IPAP 2016/17 to 2018/19, p40" };

export const emptyMonth = (month: string): ImpactMonth => ({ month, installations: 0, repairs: 0, otherJobs: 0, units: { local: 0, assembled: 0, imported: 0, unrecorded: 0 }, unitValue: { local: 0, assembled: 0, imported: 0 }, localUnitValue: 0, customerValue: 0, materials: 0, artisanPay: 0, spendByProvince: {}, spendOverseas: 0, spendEme: 0, spendQse: 0, spendLarge: 0, spendBlackOwned: 0, workDays: 0, people: 0, artisansJoined: 0, artisansVerified: 0, traineesStarted: 0, traineesPassed: 0 });

const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const keyOf = (month: string, view: View) => view === "year" ? month.slice(0, 4) : view === "month" ? month : `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5, 7)) / 3)}`;

export function monthsBetween(first: string, last: string) {
  const list: string[] = [];
  for (let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)); `${y}-${String(m).padStart(2, "0")}` <= last.slice(0, 7) && list.length < 240; m === 12 ? (y += 1, m = 1) : (m += 1)) list.push(`${y}-${String(m).padStart(2, "0")}`);
  return list;
}

// Every period from the first month on record to today, with no gaps, so an empty month shows as empty.
export function buckets(facts: ImpactFacts, view: View): Bucket[] {
  const now = facts.today.slice(0, 7), first = [...facts.months.map((m) => m.month), now].sort()[0], groups = new Map<string, string[]>();
  for (const month of monthsBetween(first, now)) groups.set(keyOf(month, view), [...(groups.get(keyOf(month, view)) ?? []), month]);
  return [...groups].map(([key, months]) => {
    const year = key.slice(0, 4), q = Number(key.slice(6)), m = Number(key.slice(5, 7));
    const label = view === "year" ? year : view === "quarter" ? `Q${q} ${year} (${names[q * 3 - 3]} to ${names[q * 3 - 1]})` : `${names[m - 1]} ${year}`;
    return { key, months, label, short: view === "year" ? year : view === "quarter" ? `Q${q} ${year}` : `${names[m - 1]} ${year.slice(2)}`, unfinished: key === keyOf(now, view) };
  });
}

// The period to compare with: the one just before, or the same one a year earlier. It may have no records.
export function compareKey(key: string, view: View, against: "previous" | "lastYear") {
  const year = Number(key.slice(0, 4));
  if (view === "year") return String(year - 1);
  if (against === "lastYear") return `${year - 1}${key.slice(4)}`;
  if (view === "quarter") { const q = Number(key.slice(6)); return q === 1 ? `${year - 1}-Q4` : `${year}-Q${q - 1}`; }
  const m = Number(key.slice(5)); return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}

// A period still under way is compared with the same stretch of the earlier one, not with all of it.
export function likeForLike(period: Bucket, other: Bucket, view: View): Bucket {
  if (!period.unfinished || view === "month") return other;
  const place = (month: string) => { const m = Number(month.slice(5, 7)) - 1; return view === "year" ? m : m % 3; }, reached = place(period.months.at(-1)!), months = other.months.filter((m) => place(m) <= reached);
  if (!months.length || months.length === other.months.length) return other;
  const name = (month: string) => names[Number(month.slice(5, 7)) - 1], label = `${months.length > 1 ? `${name(months[0])} to ` : ""}${name(months.at(-1)!)} ${other.key.slice(0, 4)}`;
  return { key: `${other.key}-part`, months, label, short: label, unfinished: false };
}

export function summarise(facts: ImpactFacts, months: string[]) {
  const rows = facts.months.filter((m) => months.includes(m.month)), last = [...months].sort().at(-1) ?? "", upTo = facts.months.filter((m) => m.month <= last);
  const add = (list: ImpactMonth[], pick: (m: ImpactMonth) => number) => list.reduce((n, m) => n + pick(m), 0);
  const t = (pick: (m: ImpactMonth) => number) => add(rows, pick), share = (part: number, whole: number) => whole ? Math.round((part / whole) * 1000) / 10 : null;
  const provinces: Record<string, number> = {};
  for (const row of rows) for (const [name, value] of Object.entries(row.spendByProvince)) provinces[name] = (provinces[name] ?? 0) + value;
  const localSpend = Object.values(provinces).reduce((a, b) => a + b, 0), overseas = t((m) => m.spendOverseas), jobs = t((m) => m.installations + m.repairs + m.otherJobs);
  const units = { local: t((m) => m.units.local), assembled: t((m) => m.units.assembled), imported: t((m) => m.units.imported), unrecorded: t((m) => m.units.unrecorded) };
  const unitValue = { local: t((m) => m.unitValue.local), assembled: t((m) => m.unitValue.assembled), imported: t((m) => m.unitValue.imported) };
  const eme = t((m) => m.spendEme), qse = t((m) => m.spendQse), large = t((m) => m.spendLarge);
  return {
    jobs, installations: t((m) => m.installations), repairs: t((m) => m.repairs), otherJobs: t((m) => m.otherJobs), units, unitValue,
    localContent: share(t((m) => m.localUnitValue), unitValue.local + unitValue.assembled + unitValue.imported),
    unitsHere: units.local + units.assembled, customerValue: t((m) => m.customerValue), materials: t((m) => m.materials), artisanPay: t((m) => m.artisanPay),
    provinces, localSpend, overseas, localShare: share(localSpend, localSpend + overseas), eme, qse, large, smallShare: share(eme + qse, localSpend), blackOwnedShare: share(t((m) => m.spendBlackOwned), localSpend),
    workDays: t((m) => m.workDays), peoplePerJob: jobs ? Math.round((t((m) => m.people) / jobs) * 10) / 10 : null,
    artisansJoined: t((m) => m.artisansJoined), artisans: add(upTo, (m) => m.artisansJoined), verified: add(upTo, (m) => m.artisansVerified), trainees: add(upTo, (m) => m.traineesStarted), traineesPassed: add(upTo, (m) => m.traineesPassed),
  };
}
// Whole percentages that still add up to 100, and to any running total shown elsewhere on the page.
export function shares(values: number[]) {
  const total = values.reduce((a, b) => a + b, 0); let sum = 0, shown = 0;
  return values.map((value) => { if (!total) return 0; sum += value; const upTo = Math.round(Math.round((sum / total) * 1000) / 10), part = upTo - shown; shown = upTo; return part; });
}
export type Summary = ReturnType<typeof summarise>;
