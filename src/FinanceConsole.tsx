import{useCallback,useEffect,useState}from"react";
import axios from"axios";
import{api}from"./lib/api";
import AppSidebar from "./AppSidebar"
import{demoPeriodStart,isDemo}from"./lib/demo";
import{Card,Empty,Kpi,MiniBars,OpsHero,Pill,Spark,firstName,greeting}from"./OpsKit";

type FinanceData={tenantId:string;periodStart:string;periodEnd:string;currency:string;summary:{revenueMinor:number;expensesMinor:number;profitMinor:number;assetsMinor:number;liabilitiesMinor:number;equityMinor:number};accounts:Array<{code:string;name:string;type:string;balanceMinor:number}>;jobs:Array<{jobId:string;jobNumber?:string;title?:string;revenueMinor:number;costsMinor:number;marginMinor:number}>;monthly?:Array<{month:string;revenueMinor:number;expensesMinor:number}>;evidence:{postedEntries:number;unreconciledEntries:number};profile:{legal_form:string;reporting_framework:string;reporting_currency:string;financial_year_end_month:number;vat_registered:boolean;review_status:string};expenses:Array<{id:string;expense_date:string;supplier_name?:string;description:string;amount_minor:number;account_code:string;evidence_status:string}>;disclaimer:string};
type Commentary={headline:string;summary:string;strengths:string[];risks:string[];actions:string[];accountantReview:string};
const money=(minor:number=0)=>new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR",maximumFractionDigits:0}).format(minor/100);
const today=new Date().toISOString().slice(0,10);const yearStart=`${new Date().getFullYear()}-01-01`;

// Another page can link to a period, such as /finance?start=2026-01-01&end=2026-03-31.
const asked=(name:string)=>{const value=new URLSearchParams(window.location.search).get(name);return value&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value:null};

export default function FinanceConsole({user,signOutPath}:{user:{name:string;email:string};signOutPath:string}){
 const[data,setData]=useState<FinanceData|null>(null);const[start,setStart]=useState(asked("start")??(isDemo()?demoPeriodStart():yearStart));const[end,setEnd]=useState(asked("end")??today);const[section,setSection]=useState<"overview"|"ledger"|"record">("overview");const[message,setMessage]=useState("");const[busy,setBusy]=useState(false);const[commentary,setCommentary]=useState<Commentary|null>(null);const[allJobs,setAllJobs]=useState(false);
 const load=useCallback(async()=>{try{const{data}=await api.get("/finance",{params:{start,end}});setData(data);setMessage("")}catch(cause){setMessage(axios.isAxiosError(cause)?cause.response?.data?.error??cause.message:"Finance unavailable")}},[start,end]);useEffect(()=>{load()},[load]);
 async function post(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setMessage("");try{const values=Object.fromEntries(new FormData(event.currentTarget));await api.post("/finance",values);setMessage("Balanced journal posted successfully.");event.currentTarget.reset();await load();setSection("overview")}catch(cause){setMessage(axios.isAxiosError(cause)?cause.response?.data?.error??cause.message:"Posting failed")}setBusy(false)}
 async function explain(){setBusy(true);setMessage("");try{const{data}=await api.post("/finance-ai",{start,end});setCommentary(data.commentary)}catch(cause){setMessage(axios.isAxiosError(cause)?cause.response?.data?.error??cause.message:"The commentary could not be generated")}setBusy(false)}
 async function download(format:"pdf"|"csv"){setBusy(true);setMessage("");try{const response=await api.get("/finance-export",{params:{start,end,format},responseType:"blob"});const url=URL.createObjectURL(response.data);const link=document.createElement("a");link.href=url;link.download=`${isDemo()?"SAMPLE-":""}fixit-management-accounts-${start}-${end}.${format}`;link.click();URL.revokeObjectURL(url);setMessage(`${format.toUpperCase()} financial statement exported.`)}catch(cause){setMessage(axios.isAxiosError(cause)?cause.response?.data?.error??cause.message:"Export failed")}setBusy(false)}
 const s=data?.summary
 const monthly=data?.monthly??[]
 const peakMonth=monthly.reduce((best,m,i)=>m.revenueMinor>(monthly[best]?.revenueMinor??-1)?i:best,0)
 const maxMonth=Math.max(1,...monthly.flatMap(m=>[m.revenueMinor,m.expensesMinor]))
 const expenses=data?.expenses??[]
 const supported=["source_document_supported","bank_reconciled","accountant_reviewed","independently_assured"]
 const withEvidence=expenses.filter(e=>supported.includes(e.evidence_status)).length
 const posted=data?.evidence.postedEntries??0,unreconciled=data?.evidence.unreconciledEntries??0
 const margin=(s?.revenueMinor??0)>0?Math.round(((s?.profitMinor??0)/(s?.revenueMinor??1))*100):null
 const pct=(a:number,b:number)=>b?Math.round((a/b)*100):0
 const controls=[
  {label:"Expenses with evidence",value:`${withEvidence} of ${expenses.length}`,ratio:pct(withEvidence,expenses.length),warn:expenses.length>0&&withEvidence<expenses.length,note:"Supported by a receipt, invoice or bank match"},
  {label:"Journals reconciled",value:`${posted-unreconciled} of ${posted}`,ratio:pct(posted-unreconciled,posted),warn:unreconciled>0,note:"Matched to the bank or reviewed"},
  {label:"Report review",value:(data?.profile.review_status??"unreviewed").replaceAll("_"," "),ratio:data?.profile.review_status&&data.profile.review_status!=="unreviewed"?100:20,warn:!data?.profile.review_status||data.profile.review_status==="unreviewed",note:"Accountant review status"},
  {label:"VAT status",value:data?.profile.vat_registered?"Registered":"Not registered",ratio:100,warn:false,note:"From your accounting profile"}]
 const tabs:[string,string][]=[["overview","Management accounts"],["ledger","Ledger and evidence"],["record","Record a transaction"]]
 return <main className="fin-shell"><AppSidebar user={user} signOutPath={signOutPath} title="Finance"><nav className="fx-side-sub">{tabs.map(([id,label])=><button key={id} className={section===id?"active":""} onClick={()=>setSection(id as typeof section)}>{label}</button>)}</nav></AppSidebar>
 <section className="ops-main">
  <OpsHero eyebrow="Finance · IFRS-aligned management accounts" title={`${greeting()}, ${firstName(user.name)}`}
   lead={s?`${money(s.profitMinor)} net result from ${start} to ${end}${margin!==null?`, a ${margin}% margin`:""}.`:"Loading your accounts."}
   chips={[`${posted} posted journals`,`${unreconciled} awaiting reconciliation`,data?.profile.vat_registered?"VAT registered":"Not VAT registered"]}
   actions={<div className="ops-period"><label>From<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>To<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}/>
  {message&&<div className="ops-message" role="status">{message}<button onClick={()=>setMessage("")} aria-label="Dismiss">×</button></div>}
  {section==="overview"&&<>
   <div className="ops-kpis">
    <Kpi tone="dark" label="Revenue" value={money(s?.revenueMinor)} note="Recognised in the period"><MiniBars values={monthly.map(m=>m.revenueMinor)} highlight={peakMonth}/></Kpi>
    <Kpi label="Operating costs" value={money(s?.expensesMinor)} note="From the ledger"><Spark values={monthly.map(m=>m.expensesMinor)}/></Kpi>
    <Kpi tone={(s?.profitMinor??0)<0?"alert":"good"} label="Net result" value={money(s?.profitMinor)} note={margin!==null?`${margin}% margin`:"No revenue posted"}/>
    <Kpi label="Net assets" value={money((s?.assetsMinor??0)-(s?.liabilitiesMinor??0))} note="Assets less liabilities"/>
   </div>
   <div className="ops-grid two">
    <Card eyebrow="Month by month" title="Revenue and costs">
     {monthly.length?<><div className="ops-bars">{monthly.map((m,i)=><div key={m.month}><div className="pair"><b className={i===peakMonth&&m.revenueMinor>0?"hi":""} style={{height:`${(m.revenueMinor/maxMonth)*100}%`}} title={`Revenue ${money(m.revenueMinor)}`}/><b className="cost" style={{height:`${(m.expensesMinor/maxMonth)*100}%`}} title={`Costs ${money(m.expensesMinor)}`}/></div><small>{new Date(m.month).toLocaleDateString("en-ZA",{month:"short"})}</small></div>)}</div>
      <div className="ops-key"><span><i/>Revenue</span><span><i className="cost"/>Costs</span></div></>:<Empty>Choose a period to see the monthly view.</Empty>}
    </Card>
    <Card eyebrow="Financial controls" title="Evidence and review">
     <div className="ops-budget">{controls.map(c=><article key={c.label} className={c.warn?"warn":""}><span>{c.label}</span><strong>{c.value}</strong><div className="ops-meter"><b style={{width:`${c.ratio}%`}}/></div><small>{c.note}</small></article>)}</div>
    </Card>
   </div>
   <div className="ops-grid two">
    <Card eyebrow="Income statement" title={`${start} to ${end}`} className="ops-statement">
     <div className="row total"><span>Service revenue</span><strong>{money(s?.revenueMinor)}</strong></div>
     {data?.accounts.filter(a=>a.type==="expense").map(a=><div className="row" key={a.code}><span>{a.code} · {a.name}</span><strong>({money(a.balanceMinor)})</strong></div>)}
     <div className="row result"><span>Net profit / (loss)</span><strong>{money(s?.profitMinor)}</strong></div>
     <p className="ops-muted">{data?.disclaimer}</p>
    </Card>
    <Card eyebrow={isDemo()?"Sample commentary, no model called":"Model-generated commentary"} title={commentary?commentary.headline:"Understand the numbers"} className="ops-ai">
     {commentary?<><p>{commentary.summary}</p><h3>Recommended actions</h3><ol>{commentary.actions.map(item=><li key={item}>{item}</li>)}</ol><p className="ops-muted">{commentary.accountantReview}</p></>
      :<><p>Get plain-language commentary from these ledger totals only. The assistant cannot post journals, change tax status or claim assurance.</p><button className="ops-btn" disabled={busy||!data} onClick={explain}>{busy?"Analysing…":"Generate commentary"}</button></>}
    </Card>
   </div>
   <Card eyebrow="Job costing" title="Profitability by job" action={<button className="ops-link" onClick={()=>setSection("record")}>Record activity +</button>} className="ops-jobs">
    {data?.jobs.length?<>{(allJobs?data.jobs:data.jobs.slice(0,10)).map(job=><article key={job.jobId}><span>{job.jobNumber??"JOB"}</span><div><b>{job.title??"Linked job"}</b><small>Revenue {money(job.revenueMinor)} · Costs {money(job.costsMinor)}</small></div><Pill kind={job.marginMinor>=0?"ok":"bad"}>{money(job.marginMinor)}</Pill></article>)}{data.jobs.length>10&&<button className="ops-link" onClick={()=>setAllJobs(!allJobs)}>{allJobs?"Show the latest 10":`Show all ${data.jobs.length} jobs`}</button>}</>:<Empty>Link invoices and expenses to jobs to build a profitability history.</Empty>}
   </Card>
   <Card eyebrow="Accountant and funding packs" title="Export financial statements" action={<div className="ops-pills"><button className="ops-btn" disabled={busy||!data} onClick={()=>download("pdf")}>Download PDF</button><button className="ops-btn ghost dark" disabled={busy||!data} onClick={()=>download("csv")}>Download CSV</button></div>}>
    <p>Choose a quarter, year or custom period at the top. Exports use posted ledger balances and linked job margins.</p>
   </Card>
  </>}
  {section==="ledger"&&<>
   <div className="ops-kpis">
    <Kpi tone="dark" label="Posted journals" value={posted} note="In this period"/>
    <Kpi tone={unreconciled?"alert":undefined} label="Awaiting reconciliation" value={unreconciled} note={unreconciled?"Match these to the bank":"All matched"}/>
    <Kpi label="Expenses with evidence" value={`${withEvidence}/${expenses.length}`} note="Receipts or invoices"/>
    <Kpi label="Assurance" value={<span className="ops-small-value">{(data?.profile.review_status??"—").replaceAll("_"," ")}</span>} note="Review status"/>
   </div>
   <Card eyebrow="Ledger and evidence" title="Expenses in this period">
    {expenses.length?<div className="ops-table fin">
     <div className="ops-tr head"><span>Date</span><span>Account</span><span>Description</span><span>Amount</span><span>Evidence</span></div>
     {expenses.map(e=><div key={e.id} className="ops-tr"><span>{e.expense_date}</span><span>{e.account_code}</span><span><b>{e.description}</b><small>{e.supplier_name??"No supplier recorded"}</small></span><span><b>{money(e.amount_minor)}</b></span><span><Pill kind={supported.includes(e.evidence_status)?"ok":"warn"}>{e.evidence_status.replaceAll("_"," ")}</Pill></span></div>)}
    </div>:<Empty>No expense evidence has been posted for this period.</Empty>}
   </Card>
  </>}
  {section==="record"&&<form className="ops-card ops-form" onSubmit={post}>
   <header><div><span>Controlled journal entry</span><h2>Record business activity</h2></div></header>
   <p>Fixit writes the balanced debit and credit lines. Posted transactions can't be edited; corrections are made with reversals.</p>
   <div className="ops-row"><label>Transaction type<select name="action" required><option value="invoice">Customer invoice</option><option value="payment">Customer payment</option><option value="expense">Business expense</option><option value="contribution">Owner contribution</option></select></label><label>Date<input name="date" type="date" defaultValue={today} required/></label></div>
   <div className="ops-row"><label>Amount (ZAR)<input name="amount" type="number" min="0.01" step="0.01" required/></label><label>Expense account<select name="accountCode"><option value="5000">Direct materials</option><option value="5100">Direct labour</option><option value="5200">Subcontractors</option><option value="6000">Vehicle and travel</option><option value="6100">Tools and equipment</option><option value="6200">Platform and payment fees</option><option value="6900">Other operating expenses</option></select></label></div>
   <label>Description<input name="description" minLength={3} placeholder="What happened and why?" required/></label>
   <div className="ops-row"><label>Supplier or customer<input name="supplierName" placeholder="Optional"/></label><label>Evidence reference<input name="evidenceReference" placeholder="Receipt, invoice or bank reference"/></label></div>
   <div className="ops-banner"><b>Check before posting.</b> Posting confirms that the amount and business purpose reflect a real transaction. This is not tax or accounting advice. Never type card numbers here.</div>
   <button className="ops-btn" disabled={busy}>{busy?"Posting balanced journal…":"Post transaction"}</button>
  </form>}
 </section></main>
}
