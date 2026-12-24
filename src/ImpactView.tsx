import { useEffect, useMemo, useState } from "react";
import { AgainstPlan, ChartCard, Columns, Lines, NoData, PairedBars, ShareBar, type Point, type Series } from "./Charts";
import { LOCAL_TARGETS, LOCAL_TARGET_SOURCE, PROCUREMENT_BENCHMARK, buckets, compareKey, likeForLike, shares, summarise, type Bucket, type ImpactFacts, type Summary, type View } from "./impact";
import { startDemo } from "./lib/demo";
import { supabase } from "./lib/supabase";
import { Kpi, Spark } from "./OpsKit";

// Localisation and industrialisation impact, for funders and procurement officers.
// Recorded results, plans and benchmarks are kept apart: solid marks are recorded, hatching and dashed lines are
// plans or benchmarks and always name their source. Anything Fixit does not record yet is said to be missing.

const GREEN = "#4b7f2f", AMBER = "#d08c12", BLUE = "#3569a8", STONE = "#a89f91";
const whole = (n: number) => new Intl.NumberFormat("en-ZA", { maximumFractionDigits: 0 }).format(n);
const rand = (minor: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 }).format(minor / 100);
const randShort = (minor: number) => { const n = minor / 100; return n >= 1e6 ? `R${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}m` : n >= 1000 ? `R${Math.round(n / 1000)}k` : `R${Math.round(n)}`; };
const halves = (n: number) => new Intl.NumberFormat("en-ZA", { maximumFractionDigits: 1 }).format(n).replace(",", "."); // work-days include half days
const percent = (n: number) => `${Math.round(n)}%`;

type Measure = { id: string; name: string; pick: (s: Summary) => number | null; show: (n: number) => string; axis?: (n: number) => string; share?: boolean; needs?: "origin" | "supplier" | "workDays" | "trainees" };
const measures: Measure[] = [
  { id: "localContent", name: "Local content of units", pick: (s) => s.localContent, show: percent, share: true, needs: "origin" },
  { id: "unitsHere", name: "Units made or assembled here", pick: (s) => s.unitsHere, show: whole, needs: "origin" },
  { id: "localSpend", name: "Paid to South African businesses", pick: (s) => s.localSpend, show: rand, axis: randShort },
  { id: "localShare", name: "Share of job spend kept in South Africa", pick: (s) => s.localShare, show: percent, share: true, needs: "origin" },
  { id: "smallShare", name: "Spend with small businesses (EME and QSE)", pick: (s) => s.smallShare, show: percent, share: true, needs: "supplier" },
  { id: "blackOwnedShare", name: "Spend with 51% black-owned businesses", pick: (s) => s.blackOwnedShare, show: percent, share: true, needs: "supplier" },
  { id: "jobs", name: "Jobs finished", pick: (s) => s.jobs, show: whole },
  { id: "kitchens", name: "Kitchens fitted", pick: (s) => s.installations, show: whole },
  { id: "repairs", name: "Repairs finished", pick: (s) => s.repairs, show: whole },
  { id: "suits", name: "Suits finished", pick: (s) => s.otherJobs, show: whole },
  { id: "workDays", name: "Installer work-days", pick: (s) => s.workDays, show: halves, needs: "workDays" },
  { id: "artisans", name: "Artisans on Fixit, end of period", pick: (s) => s.artisans, show: whole },
  { id: "verified", name: "Artisans with a verified trade qualification", pick: (s) => s.verified, show: whole },
  { id: "traineesPassed", name: "Trainees who passed a trade test, to date", pick: (s) => s.traineesPassed, show: whole, needs: "trainees" },
];

function change(measure: Measure, now: number | null, before: number | null) {
  if (now === null || before === null || (!measure.share && before === 0)) return null;
  const move = measure.share ? Math.round(now) - Math.round(before) : Math.round(((now - before) / before) * 100);
  return { move, text: move === 0 ? "No change" : `${move > 0 ? "+" : "−"}${Math.abs(move)}${measure.share ? (Math.abs(move) === 1 ? " point" : " points") : "%"}` };
}

const missing: Record<string, [string, string]> = {
  origin: ["Local content and unit origin", "Needs the maker and the local share recorded for each unit."],
  supplier: ["Small and black-owned businesses", "Needs each supplier's size and ownership certificate."],
  workDays: ["Work-days", "Needs the days and people recorded on each job."],
  trainees: ["Trainees and trade tests", "Needs trainees recorded against each artisan."],
};

export default function ImpactView() {
  const [facts, setFacts] = useState<ImpactFacts | null>(null), [error, setError] = useState("");
  useEffect(() => {
    supabase.rpc("get_impact_facts").then(({ data, error: failure }) => {
      if (!failure) return setFacts(data as ImpactFacts);
      setError(failure.message.includes("FORBIDDEN") ? "Your admin role can't see the impact view." : failure.code === "PGRST202" || /could not find the function/i.test(failure.message) ? "This page is waiting for a database update before it can read real records. Demo mode shows how it will look." : failure.message);
    });
  }, []);
  if (error) return <div className="admin-empty">{error}</div>;
  if (!facts) return <div className="admin-empty">Loading…</div>;
  return <Impact facts={facts} />;
}

function Impact({ facts }: { facts: ImpactFacts }) {
  const [view, setView] = useState<View>("year"), [chosen, setChosen] = useState(""), [wanted, setAgainst] = useState<"previous" | "lastYear" | "">(""), [tracked, setTracked] = useState("localSpend");
  const all = useMemo(() => buckets(facts, view), [facts, view]), years = useMemo(() => buckets(facts, "year"), [facts]);
  const fresh = all.at(-1)!, start = view === "year" && fresh.months.length < 6 && all.length > 1 ? all.at(-2)! : fresh; // a year that has only just begun says little
  const period = all.find((b) => b.key === chosen) ?? start, index = all.indexOf(period);
  const against = wanted || (all.some((b) => b.key === compareKey(period.key, view, "lastYear")) ? "lastYear" : "previous"); // with under a year on record, the period before says more
  const otherKey = compareKey(period.key, view, against), earlier = all.find((b) => b.key === otherKey), other = useMemo(() => earlier && likeForLike(period, earlier, view), [period, earlier, view]);
  const now = useMemo(() => summarise(facts, period.months), [facts, period]), before = useMemo(() => other ? summarise(facts, other.months) : null, [facts, other]);
  const shown = all.slice(Math.max(0, index - (view === "year" ? 5 : view === "quarter" ? 8 : 12)), view === "year" ? undefined : index + 1), summaries = useMemo(() => new Map([...all, ...(other ? [other] : [])].map((b) => [b.key, summarise(facts, b.months)])), [facts, all, other]);
  const has = facts.recorded, live = measures.filter((m) => !m.needs || has[m.needs]).map((m) => m.id === "localSpend" && !has.origin ? { ...m, name: "Value of finished jobs" } : m), sample = facts.isSample ? "SAMPLE DATA" : undefined, otherName = other?.label.replace(/ \(.*/, "") ?? "", periodName = period.label.replace(/ \(.*/, "");
  const any = facts.months.some((m) => m.installations + m.repairs + m.otherJobs > 0);

  const points = (pick: (s: Summary) => Record<string, number | null>): Point[] => shown.map((b) => ({ key: b.key, label: `${b.label}${b.unfinished ? ", so far" : ""}`, short: b.short, current: b.key === period.key, values: pick(summaries.get(b.key)!) }));
  const table = (rows: Point[], series: Series[], format: (n: number) => string) => ({ head: ["Period", ...series.map((s) => s.name)], rows: rows.map((p) => [p.label, ...series.map((s) => p.values[s.key] === null ? "none" : format(p.values[s.key] ?? 0))]) });
  const jumpTo = (next: View) => { setView(next); setChosen(""); };
  const note = (m: Measure, extra?: string) => { const c = change(m, m.pick(now), before ? m.pick(before) : null); return <>{c ? <><b className={c.move > 0 ? "up" : c.move < 0 ? "down" : ""}>{c.move > 0 ? "▲ " : c.move < 0 ? "▼ " : ""}{c.text}</b> on {otherName}</> : before ? `Nothing to compare in ${otherName}` : "No earlier period on record"}{extra && <><br />{extra}</>}</>; };
  const tile = (id: string, extra?: string, dark?: boolean) => { const m = live.find((x) => x.id === id); if (!m) return null; const value = m.pick(now); return <Kpi key={id} tone={dark ? "dark" : undefined} label={m.name} value={value === null ? "None" : m.show(value)} note={note(m, extra)}><Spark values={shown.map((b) => m.pick(summaries.get(b.key)!) ?? 0)} /></Kpi>; };

  // Year 1 of the plan is the first calendar year with a finished job.
  const firstYear = Number((facts.months.find((m) => m.installations + m.repairs + m.otherJobs > 0)?.month ?? facts.today).slice(0, 4)), planFor = (year: number) => LOCAL_TARGETS[year - firstYear] ?? null, plan = planFor(Number(period.key.slice(0, 4)));
  const planRows = LOCAL_TARGETS.map((target, i) => { const year = years.find((y) => y.key === String(firstYear + i)); return { key: String(firstYear + i), short: String(firstYear + i), actual: year && has.origin ? summarise(facts, year.months).localContent : null, plan: target, unfinished: year?.unfinished }; });

  const origin: Series[] = [{ key: "local", name: "Made here", color: GREEN }, { key: "assembled", name: "Assembled here", color: AMBER }, { key: "imported", name: "Imported", color: BLUE }, { key: "unrecorded", name: "Origin not recorded", color: STONE }];
  const fitted: Series[] = has.origin ? origin : [{ key: "unrecorded", name: "Units fitted", color: GREEN }];
  const spend: Series[] = [{ key: "local", name: has.origin ? "South African businesses" : "Finished jobs", color: GREEN }, { key: "overseas", name: "Overseas makers", color: BLUE }];
  const kinds: Series[] = [{ key: "installations", name: "Kitchens fitted", color: GREEN }, { key: "repairs", name: "Repairs", color: AMBER }, { key: "otherJobs", name: "Suits", color: BLUE }];
  const people: Series[] = [{ key: "artisans", name: "On Fixit", color: GREEN }, { key: "verified", name: "Trade qualification verified", color: BLUE }];
  const content: Series[] = [{ key: "v", name: "Local content", color: GREEN }], days: Series[] = [{ key: "v", name: "Work-days", color: GREEN }], kept: Series[] = [{ key: "v", name: "Kept in South Africa", color: GREEN }];
  const contentPoints = points((s) => ({ v: s.localContent })), unitPoints = points((s) => ({ ...s.units })), spendPoints = points((s) => ({ local: s.localSpend, overseas: s.overseas })), keptPoints = points((s) => ({ v: s.localShare })), jobPoints = points((s) => ({ installations: s.installations, repairs: s.repairs, otherJobs: s.otherJobs })), dayPoints = points((s) => ({ v: s.workDays })), peoplePoints = points((s) => ({ artisans: s.artisans, verified: s.verified }));

  const provinces = Object.entries(now.provinces).sort(([, a], [, b]) => b - a).map(([label, value]) => ({ label, value, before: before ? before.provinces[label] ?? 0 : null }));
  const sizeParts = (s: Summary) => [{ name: "EME, turnover up to R10m", value: s.eme, color: GREEN }, { name: "QSE, R10m to R50m", value: s.qse, color: AMBER }, { name: "Larger", value: s.large, color: BLUE }];
  const ownParts = (s: Summary) => { const share = s.blackOwnedShare ?? 0; return s.localSpend ? [{ name: "At least 51% black-owned", value: share, color: GREEN }, { name: "Other ownership", value: 100 - share, color: STONE }] : []; };

  // Month by month, this calendar year against the one before.
  const yearKey = period.key.slice(0, 4), lastKey = String(Number(yearKey) - 1), metric = live.find((m) => m.id === tracked) ?? live[0], months = useMemo(() => buckets(facts, "month"), [facts]);
  const yearSeries: Series[] = [{ key: "now", name: yearKey, color: GREEN }, ...(years.some((y) => y.key === lastKey) ? [{ key: "before", name: lastKey, color: STONE }] : [])];
  const yearPoints: Point[] = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"].map((m) => { const read = (year: string) => { const b = months.find((x) => x.key === `${year}-${m}`); return b ? metric.pick(summarise(facts, b.months)) : null; }, short = new Date(2000, Number(m) - 1, 1).toLocaleDateString("en-ZA", { month: "short" }); return { key: m, label: short, short, current: view === "month" && period.key.endsWith(`-${m}`), values: { now: read(yearKey), before: read(lastKey) } }; });

  const columns = (view === "year" ? all : all.slice(Math.max(0, index - (view === "quarter" ? 4 : 5)), index + 1)), extra = other && !columns.includes(other) ? [other] : [], compared: Bucket[] = [...extra, ...columns];
  const last = period.months.at(-1)!, end = [`${last}-${String(new Date(Number(last.slice(0, 4)), Number(last.slice(5)), 0).getDate()).padStart(2, "0")}`, facts.today].sort()[0];

  return <section className="im-shell im-page">
    {facts.isSample ? <div className="im-banner"><b>Sample data.</b> Every recorded figure here is invented to show how the page works. Fixit did not trade in these years. Local shares assume 5% for imported units, 45% for units assembled here and 90% for units made here.</div>
      : any ? <div className="im-banner im-real"><b>Real records.</b> Counted from finished jobs and published artisans on Fixit, up to {facts.today}.</div>
      : <div className="im-banner im-real"><b>No finished jobs yet.</b> This page fills in from the first finished job. To show a funder the full page, use demo mode. <button type="button" className="ops-link" onClick={startDemo}>Start demo mode</button></div>}

    <div className="im-filters" role="group" aria-label="Period">
      <div className="ops-seg" aria-label="View by">{(["year", "quarter", "month"] as View[]).map((v) => <button key={v} type="button" aria-pressed={view === v} className={view === v ? "active" : ""} onClick={() => jumpTo(v)}>{v === "year" ? "Year" : v === "quarter" ? "Quarter" : "Month"}</button>)}</div>
      <label>Period<select value={period.key} onChange={(e) => setChosen(e.target.value)}>{[...all].reverse().map((b) => <option key={b.key} value={b.key}>{b.label}{b.unfinished ? ", so far" : ""}</option>)}</select></label>
      <label>Compare with<select value={view === "year" ? "lastYear" : against} disabled={view === "year"} onChange={(e) => setAgainst(e.target.value as "previous" | "lastYear")}><option value="lastYear">{view === "year" ? "The year before" : `Same ${view} last year`}</option>{view !== "year" && <option value="previous">The {view} before</option>}</select></label>
      <p>{periodName}{period.unfinished ? " so far" : ""}{other ? `, compared with ${other.unfinished ? `${otherName} so far` : other.key.endsWith("-part") ? `${otherName}, the same stretch` : `all of ${otherName}`}` : ", with no earlier period on record"}.</p>
    </div>

    <div className="ops-kpis im-kpis">
      {tile("localContent", plan !== null ? `Plan for ${yearKey}: ${plan}%` : undefined, true)}{tile("localSpend", undefined, !has.origin)}{tile("smallShare")}{tile("blackOwnedShare")}{tile("unitsHere")}{tile("jobs", `${now.installations} kitchen${now.installations === 1 ? "" : "s"}, ${now.repairs} repair${now.repairs === 1 ? "" : "s"}${now.otherJobs ? `, ${now.otherJobs} suit${now.otherJobs === 1 ? "" : "s"}` : ""}`)}{tile("workDays", now.peoplePerJob ? `${now.peoplePerJob} people on an average job` : undefined)}{tile("artisans", `${now.verified} with a verified trade qualification`)}
    </div>

    <div className="im-charts">
      <ChartCard title="Local content against the plan" lead={has.origin ? "Is the shift to South African units on course?" : "The plan for the first five years. Results appear once unit origin is recorded."} tag={sample} note={<>Solid columns are recorded. Hatched columns and dashed lines are the plan, from the {LOCAL_TARGET_SOURCE}, and are not results. Year 1 is the first year with a finished job.</>} table={{ head: ["Year", "Recorded", "Plan"], rows: planRows.map((r) => [r.short, r.actual === null ? "none yet" : percent(r.actual), percent(r.plan)]) }}>
        <AgainstPlan rows={planRows} format={percent} label="Recorded local content and the plan, by year" /></ChartCard>
      {has.origin && <ChartCard title="Local content over time" lead={`Share of installed unit value made in South Africa, by ${view}.`} tag={sample} table={table(contentPoints, content, percent)} note="Backed by: Eskom SDL&I annexure (local content); IPAP 2016/17 to 2018/19, p41.">
        {now.localContent === null && !any ? <NoData>No units with a recorded origin yet.</NoData> : <Lines points={contentPoints} series={content} format={percent} max={100} label={`Local content by ${view}`} onPick={setChosen} />}</ChartCard>}

      <ChartCard title={has.origin ? "Where the units come from" : "Units fitted"} lead="Kitchen units fitted through Fixit." tag={sample} series={has.origin ? origin : undefined} table={table(unitPoints, fitted, whole)} note={has.origin ? "Units that customers bought themselves have no recorded origin, so they are left out of local content." : "Fixit doesn't record where units were made yet."}>
        {any ? <Columns points={unitPoints} series={fitted} format={whole} label={`Units by origin and ${view}`} onPick={setChosen} /> : <NoData>No kitchens fitted yet.</NoData>}</ChartCard>
      <ChartCard title={has.origin ? "Where the money goes" : "Value of finished jobs"} lead={has.origin ? "Paid to suppliers and artisans for finished jobs." : "Accepted prices of finished jobs, before VAT."} tag={sample} series={has.origin ? spend : undefined} table={table(spendPoints, has.origin ? spend : spend.slice(0, 1), rand)}>
        {any ? <Columns points={spendPoints} series={has.origin ? spend : spend.slice(0, 1)} format={rand} axis={randShort} label={`Spend by ${view}`} onPick={setChosen} /> : <NoData>No finished jobs yet.</NoData>}</ChartCard>

      {has.origin && <ChartCard title="Share of spend kept in South Africa" lead="Of every rand paid for finished jobs." tag={sample} table={table(keptPoints, kept, percent)} note={<>The dashed line is a benchmark, not a Fixit result: {PROCUREMENT_BENCHMARK.source}.</>}>
        <Lines points={keptPoints} series={kept} format={percent} max={100} reference={{ value: PROCUREMENT_BENCHMARK.value, label: `Benchmark ${PROCUREMENT_BENCHMARK.value}%` }} label={`Share of spend kept in South Africa by ${view}`} onPick={setChosen} /></ChartCard>}
      <ChartCard title={has.origin ? "Spend by province" : "Finished jobs by province"} lead={`${periodName}${other ? `, with ${otherName} underneath` : ""}.`} tag={sample} table={{ head: ["Province", periodName, ...(other ? [otherName] : [])], rows: provinces.map((p) => [p.label, rand(p.value), ...(p.before !== null ? [rand(p.before)] : [])]) }} note={`${has.origin ? "Counted where the paid business is based." : "Accepted prices before VAT, counted where the artisan works."} Backed by: Eskom SDL&I annexure (local procurement by province).`}>
        {provinces.length ? <PairedBars rows={provinces} format={rand} now={periodName} before={otherName} /> : <NoData>{has.origin ? "No spend recorded" : "No finished jobs"} in {periodName}.</NoData>}</ChartCard>

      {has.supplier && <ChartCard title="Who the money reaches" lead="South African spend by business size and ownership." tag={sample} series={sizeParts(now).map((p) => ({ key: p.name, name: p.name, color: p.color }))} table={{ head: ["Share of spend", periodName, ...(before ? [otherName] : [])], rows: ["EME", "QSE", "Larger"].map((name, i) => [name, ...[now, ...(before ? [before] : [])].map((s) => s.localSpend ? percent(shares([s.eme, s.qse, s.large])[i]) : "none")]).concat([["At least 51% black-owned", ...[now, ...(before ? [before] : [])].map((s) => s.blackOwnedShare === null ? "none" : percent(s.blackOwnedShare))]]) }} note="Totals only, no names. Backed by: Eskom SDL&I annexure (EME and QSE definitions); IPAP p49; NDP 2030.">
        <ShareBar title={periodName} parts={sizeParts(now)} />{before && <ShareBar title={otherName} parts={sizeParts(before)} />}
        <h3 className="ch-sub">At least 51% black-owned</h3><ShareBar title={periodName} parts={ownParts(now)} />{before && <ShareBar title={otherName} parts={ownParts(before)} />}</ChartCard>}
      <ChartCard title="Jobs finished" lead={`Kitchens, repairs and suits, by ${view}.`} tag={sample} series={kinds} table={table(jobPoints, kinds, whole)}>
        {any ? <Columns points={jobPoints} series={kinds} format={whole} label={`Jobs finished by ${view}`} onPick={setChosen} /> : <NoData>No finished jobs yet.</NoData>}</ChartCard>

      {has.workDays && <ChartCard title="Work supported" lead="Installer work-days on finished jobs." tag={sample} table={table(dayPoints, days, halves)} note="An estimate of work supported, not a formal job count. Backed by: Eskom SDL&I annexure (job creation); NDP 2030.">
        <Columns points={dayPoints} series={days} format={halves} label={`Work-days by ${view}`} onPick={setChosen} /></ChartCard>}
      <ChartCard title="Artisans and skills" lead="Running totals at the end of each period." tag={sample} series={people} table={{ head: ["Period", "On Fixit", "Verified", ...(has.trainees ? ["Trainees placed", "Passed a trade test"] : [])], rows: shown.map((b) => { const s = summaries.get(b.key)!; return [b.label, whole(s.artisans), whole(s.verified), ...(has.trainees ? [whole(s.trainees), whole(s.traineesPassed)] : [])]; }) }} note="Backed by: Eskom SDL&I annexure (skills development); NDP 2030.">
        {now.artisans || facts.months.some((m) => m.artisansJoined) ? <Lines points={peoplePoints} series={people} format={whole} label={`Artisans by ${view}`} onPick={setChosen} /> : <NoData>No published artisans yet.</NoData>}
        {has.trainees && <div className="im-tiles"><div><strong>{now.trainees}</strong><small>Trainees placed on jobs, to date</small></div><div><strong>{now.traineesPassed}</strong><small>Passed a trade test, to date</small></div></div>}</ChartCard>

      <ChartCard wide title={yearSeries.length > 1 ? `${yearKey} against ${lastKey}, month by month` : `${yearKey}, month by month`} lead={<label className="ch-pick">Measure<select value={metric.id} onChange={(e) => setTracked(e.target.value)}>{live.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>} tag={sample} series={yearSeries} table={table(yearPoints, yearSeries, metric.show)}>
        {any ? <Lines points={yearPoints} series={yearSeries} format={metric.show} axis={metric.axis} max={metric.share ? 100 : undefined} label={`${metric.name}, ${yearKey} and ${lastKey} by month`} /> : <NoData>No finished jobs yet.</NoData>}</ChartCard>
    </div>

    <section className="ops-card im-compare"><header><div><h2>Compare {view === "year" ? "years" : view === "quarter" ? "quarters" : "months"}</h2></div>{sample && <i className="im-sample">{sample}</i>}</header>
      <div className="ch-scroll"><table className="ch-table"><thead><tr><th scope="col">Measure</th>{compared.map((b) => <th key={b.key} scope="col" className={b.key === period.key ? "now" : ""}>{b.short}{b.unfinished ? " so far" : ""}</th>)}<th scope="col">Change on {other?.short ?? "earlier"}</th></tr></thead>
        <tbody>{live.map((m) => { const c = change(m, m.pick(now), before ? m.pick(before) : null); return <tr key={m.id}><th scope="row">{m.name}</th>{compared.map((b) => { const v = m.pick(summaries.get(b.key)!); return <td key={b.key} className={b.key === period.key ? "now" : ""}>{v === null ? "none" : m.show(v)}</td>; })}<td>{c ? `${c.move > 0 ? "▲ " : c.move < 0 ? "▼ " : ""}${c.text}` : "none"}</td></tr>; })}</tbody></table></div></section>

    {facts.isSample && <section className="ops-card"><header><div><h2>How {periodName} agrees with Finance</h2></div><a className="ops-link" href={`/finance?start=${period.months[0]}-01&end=${end}`}>Open Finance for {periodName} →</a></header>
      <ul className="fx-demo-ties"><li><span>Kitchen units, worktops, sinks and repair parts</span><b>{rand(now.materials)} · Direct materials</b></li><li><span>Paid to artisans for finished jobs</span><b>{rand(now.artisanPay)} · Subcontractors</b></li><li><span>All job spend, of which {rand(now.localSpend)} went to South African businesses</span><b>{rand(now.localSpend + now.overseas)}</b></li></ul></section>}

    {Object.values(has).some((x) => !x) && <section className="ops-card"><header><div><h2>Not recorded yet</h2></div></header><p>Fixit leaves these out rather than showing zero. Demo mode shows how they will look.</p>
      <ul className="fx-demo-ties">{Object.entries(missing).filter(([key]) => !has[key as keyof typeof has]).map(([key, [name, need]]) => <li key={key}><span><strong>{name}.</strong> {need}</span></li>)}</ul></section>}
  </section>;
}
