import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

// Super admin: localisation and industrialisation impact. Every figure is SAMPLE data until real jobs run.

type Figure = { series: "sample" | "target" | "reference"; label: string; value: number; unit: string; secondaryValue: number | null; note: string; isSample: boolean };
type Overview = { isSample: boolean; figures: Record<string, Figure[]> };

const rand = (minor: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 }).format(minor / 100);
const show = (figure: Figure) => figure.unit === "percent" ? `${figure.value}%` : figure.unit === "zar_minor" ? rand(figure.value) : figure.unit === "days" ? `${figure.value} days` : String(figure.value);

const cards: { metric: string; title: string; counted: string; backedBy: string }[] = [
  { metric: "local_content", title: "Local content of units installed", counted: "Share of installed unit value made in South Africa, against the five-year business plan's local value targets.", backedBy: "Eskom SDL&I annexure (local content); IPAP 2016/17 to 2018/19, p41 (SABS local content specification)" },
  { metric: "units_by_origin", title: "Imported and locally made units", counted: "Units installed through Fixit by origin, with their rand value. Imported means 50% or more of production cost is outside South Africa.", backedBy: "Eskom SDL&I annexure (imported goods); IPAP p41 (import monitoring)" },
  { metric: "spend_by_province", title: "Local spend by province", counted: "Rand paid to installers and suppliers based in South Africa, by province.", backedBy: "Eskom SDL&I annexure (local procurement by province); IPAP p40 (75% local procurement target)" },
  { metric: "spend_by_supplier", title: "Spend with small and black-owned businesses", counted: "Share of spend with EMEs, QSEs and larger firms, and with businesses at least 51% black-owned. Totals only.", backedBy: "Eskom SDL&I annexure (EME and QSE definitions); IPAP p49 (Black Industrialists); NDP 2030" },
  { metric: "artisans", title: "Artisans onboarded, verified and trained", counted: "Installers onboarded, those with a verified trade qualification, and trainees who passed a trade test. No names shown.", backedBy: "Eskom SDL&I annexure (skills development); NDP 2030 (30,000 artisans a year nationally)" },
  { metric: "work_supported", title: "Work supported", counted: "Installer work-days on jobs and people on each job. An estimate of work supported, not a formal job count.", backedBy: "Eskom SDL&I annexure (job creation); NDP 2030 (most new jobs in small and expanding firms)" },
];

function Bars({ figures }: { figures: Figure[] }) {
  const max = Math.max(...figures.map((figure) => figure.unit === "percent" ? 100 : figure.value), 1);
  return <ul className="im-bars">{figures.map((figure) => <li key={figure.label} className={`im-row im-row-${figure.series}`}>
    <span>{figure.label}{figure.series !== "sample" ? <em>{figure.series === "target" ? " target" : " reference"}</em> : null}</span>
    <div><i style={{ width: `${Math.max(2, (figure.value / max) * 100)}%` }} /></div>
    <b>{show(figure)}{figure.secondaryValue ? <small> · {rand(figure.secondaryValue)}</small> : null}</b>
  </li>)}</ul>;
}

function Card({ metric, title, counted, backedBy, figures }: { metric: string; title: string; counted: string; backedBy: string; figures: Figure[] }) {
  const tiles = metric === "artisans" || metric === "work_supported";
  const percentBars = metric === "spend_by_supplier" || metric === "local_content";
  const provinces = metric === "spend_by_province" ? figures.filter((figure) => figure.unit === "zar_minor") : [];
  const shares = metric === "spend_by_province" ? figures.filter((figure) => figure.unit === "percent") : [];
  return <article className="im-card">
    <header><h3>{title}</h3><span className="im-sample">SAMPLE DATA</span></header>
    {tiles ? <div className="im-tiles">{figures.map((figure) => <div key={figure.label}><strong>{show(figure)}</strong><small>{figure.label}</small></div>)}</div>
      : metric === "spend_by_province" ? <><Bars figures={provinces} /><Bars figures={shares} /></>
      : percentBars || metric === "units_by_origin" ? <Bars figures={figures} /> : null}
    {metric === "local_content" && <p className="im-note">Supply starts import-led, so the sample starts low. The Year 1 target is 35%, rising to 80% by Year 5.</p>}
    {metric === "work_supported" && <p className="im-note">An estimate of work supported, not a formal job count.</p>}
    <p className="im-how">{counted}</p>
    <p className="im-src">Backed by: {backedBy}</p>
  </article>;
}

export default function ImpactView() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    supabase.rpc("get_impact_overview").then(({ data: result, error: failure }) => failure ? setError(failure.message.includes("FORBIDDEN") ? "Your admin role can't see the impact view." : failure.message) : setData(result as Overview));
  }, []);
  if (error) return <div className="admin-empty">{error}</div>;
  if (!data) return <div className="admin-empty">Loading…</div>;
  return <section className="im-shell">
    <div className="im-banner"><b>Sample data.</b> Every figure on this page is made up to show how the view will work. Real figures start when jobs run on Fixit and the new fields are captured: unit origin and local content, supplier size and ownership, and work-days per job.</div>
    <p className="im-intro">These are the measures the state uses for localisation and industrialisation, so an investor or a procurement officer reads them the familiar way.</p>
    <div className="im-grid">{cards.map((card) => <Card key={card.metric} {...card} figures={data.figures[card.metric] ?? []} />)}</div>
  </section>;
}
