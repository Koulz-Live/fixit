import { useCallback,useEffect,useMemo,useState } from "react"
import axios from "axios"
import { api } from "./lib/api"
import AppSidebar from "./AppSidebar"
import { Card,Empty,Gauge,Kpi,MiniBars,OpsHero,Pill,Spark,firstName,greeting,relative,when } from "./OpsKit"

type Severity="info"|"low"|"medium"|"high"|"critical"
type Status="reported"|"triaged"|"investigating"|"contained"|"eradicated"|"recovered"|"closed"
type TimelineItem={id:string;at:string;kind:string;from?:string|null;to?:string|null;note?:string|null;actor:string}
type Incident={id:string;incident_number:number;title:string;severity:Severity;status:Status;summary:string;category:string;csf_function:string;escalation_level:number
  detected_at:string;respond_by?:string;resolve_by?:string;triaged_at?:string;contained_at?:string;recovered_at?:string;closed_at?:string;affected_assets?:string
  personal_data_involved:boolean;payment_data_involved:boolean;root_cause?:string;lessons_learned?:string;source_event_id?:string;owner_user_id?:string;owner_name:string;timeline:TimelineItem[]}
type SecurityEvent={id:string;occurred_at:string;correlation_id:string;source:string;category:string;action:string;severity:Severity;outcome:string;resource_type?:string;reason_code?:string}
type CsfRow={category_code:string;csf_function:string;category_name:string;current_tier:number;target_tier:number;evidence:string;assessed_at:string}
type SecurityData={viewer:{canManage:boolean;userId:string}
  metrics:{events24h:number;highRisk24h:number;denied24h:number;openIncidents:number;overdue:number;escalated:number;closed90d:number;meanHoursToContain:number|null}
  daily:Array<{day:string}&Record<Severity,number>>;events:SecurityEvent[];incidents:Incident[];csf:CsfRow[];correlationId:string}
type Tab="overview"|"incidents"|"csf"|"events"
type Draft={title:string;severity:Severity;category:string;csfFunction:string;summary:string;affectedAssets:string;sourceEventId?:string}

const severities:Severity[]=["critical","high","medium","low","info"]
const lifecycle:{id:Status;label:string;ref:string}[]=[
  {id:"reported",label:"Reported",ref:"ISO A.6.8 · DE.AE"},
  {id:"triaged",label:"Triaged",ref:"ISO A.5.25 · RS.MA"},
  {id:"investigating",label:"Investigating",ref:"ISO A.5.26 · RS.AN"},
  {id:"contained",label:"Contained",ref:"ISO A.5.26 · RS.MI"},
  {id:"eradicated",label:"Eradicated",ref:"ISO A.5.26 · RS.MI"},
  {id:"recovered",label:"Recovered",ref:"ISO A.5.29 · RC.RP"},
  {id:"closed",label:"Closed and reviewed",ref:"ISO A.5.27 · ID.IM"}]
const ladder=[
  {level:0,name:"Tier 1 triage",who:"First-line admins check the report and gather facts."},
  {level:1,name:"Tier 2 support",who:"Support leads contain the problem and contact affected users."},
  {level:2,name:"Security lead",who:"Tier 3 admins and the security owner run the response."},
  {level:3,name:"Executive and Information Officer",who:"Decide on notifications, customers and partners."}]
const categories:[string,string][]=[["unauthorised_access","Unauthorised access"],["account_takeover","Account takeover"],["data_exposure","Data exposure"],["malware","Malware"],["phishing","Phishing"],["denial_of_service","Denial of service"],["payment_fraud","Payment fraud"],["prompt_injection","Prompt injection (OWASP LLM01)"],["ai_misuse","Other language model misuse"],["availability","Outage or availability"],["policy_violation","Policy breach"],["supplier","Supplier incident"],["other","Other"]]
const functions:[string,string][]=[["govern","Govern"],["identify","Identify"],["protect","Protect"],["detect","Detect"],["respond","Respond"],["recover","Recover"]]
const categoryLabel=(id:string)=>categories.find(c=>c[0]===id)?.[1]??id
const statusLabel=(id:string)=>lifecycle.find(s=>s.id===id)?.label??id
const isOpen=(i:Incident)=>i.status!=="recovered"&&i.status!=="closed"
const isOverdue=(i:Incident)=>isOpen(i)&&((i.status==="reported"&&!!i.respond_by&&new Date(i.respond_by)<new Date())||(!!i.resolve_by&&new Date(i.resolve_by)<new Date()))
const friendly:Record<string,string>={
  REVIEW_REQUIRED_BEFORE_CLOSE:"Record the root cause and lessons learned before you close this incident.",
  REASON_REQUIRED_TO_REOPEN:"Add a note saying why you are reopening this incident.",
  REASON_REQUIRED:"Add a reason for the escalation change.",
  INVALID_LEVEL:"Choose a different escalation level.",
  NOTE_REQUIRED:"Write a short note first.",
  REVIEW_TOO_SHORT:"Write at least a sentence for the root cause and for the lessons.",
  TITLE_TOO_SHORT:"Give the incident a longer title.",
  SUMMARY_TOO_SHORT:"Describe what happened in a sentence or two.",
  EVIDENCE_REQUIRED:"Add a short note on the evidence for this tier.",
  FORBIDDEN:"Your admin tier can read incidents but not change them."}
function explain(cause:unknown){
  const raw=axios.isAxiosError(cause)?String(cause.response?.data?.error??cause.message):cause instanceof Error?cause.message:"Something went wrong"
  const key=Object.keys(friendly).find(k=>raw.includes(k))
  return key?friendly[key]:raw
}
const blankDraft:Draft={title:"",severity:"medium",category:"unauthorised_access",csfFunction:"respond",summary:"",affectedAssets:""}

export default function SecurityConsole({user,signOutPath}:{user:{name:string;email:string};signOutPath:string}){
  const[data,setData]=useState<SecurityData|null>(null)
  const[error,setError]=useState("")
  const[message,setMessage]=useState("")
  const[busy,setBusy]=useState(false)
  const[tab,setTab]=useState<Tab>("overview")
  const[selected,setSelected]=useState<string|null>(null)
  const[draft,setDraft]=useState<Draft|null>(null)
  const[filter,setFilter]=useState<"open"|"all"|"closed">("open")
  const[eventFilter,setEventFilter]=useState("all")

  const load=useCallback(async()=>{try{const{data}=await api.get("/security",{headers:{"Cache-Control":"no-store"}});setData(data);setError("")}catch(cause){setError(axios.isAxiosError(cause)&&cause.response?.status===403?"Your sign-in is valid, but your admin tier is not allowed to read security information. If you are an admin, finish the authenticator check on the admin page first.":explain(cause))}},[])
  useEffect(()=>{load()},[load])

  async function act(payload:Record<string,unknown>,done:string){
    setBusy(true);setMessage("")
    try{const{data:res}=await api.post("/security",payload);setMessage(done);await load();return res?.result as string|undefined}catch(cause){setMessage(explain(cause))}finally{setBusy(false)}
  }

  const incidents=data?.incidents??[]
  const open=incidents.filter(isOpen)
  const current=incidents.find(i=>i.id===selected)??null
  const canManage=!!data?.viewer.canManage
  function openIncident(id:string){setSelected(id);setTab("incidents");setDraft(null)}
  function startDraft(from?:SecurityEvent){
    setTab("incidents");setSelected(null)
    setDraft(from?{...blankDraft,title:`${from.action} (${from.outcome})`,severity:from.severity==="info"?"low":from.severity,category:from.category.includes("auth")?"unauthorised_access":"other",csfFunction:"detect",summary:`Raised from a ${from.severity} ${from.source} event at ${when(from.occurred_at)}. Correlation ${from.correlation_id.slice(0,8)}.`,sourceEventId:from.id}:{...blankDraft})
  }

  const m=data?.metrics
  const chips=data?[`${m?.openIncidents??0} open incident${m?.openIncidents===1?"":"s"}`,`${m?.overdue??0} past target`,`${m?.events24h??0} events in 24 hours`]:[]
  return <main className="soc-shell"><AppSidebar user={user} signOutPath={signOutPath}/>
    <section className="ops-main">
      <OpsHero eyebrow="Security operations" title={`${greeting()}, ${firstName(user.name)}`}
        lead={data?open.length?`${open.length} incident${open.length===1?" needs":"s need"} attention${m?.overdue?`, and ${m.overdue} ${m.overdue===1?"is":"are"} past the response target`:""}.`:"No open incidents. Events and controls are below.":"Loading security information."}
        chips={chips}
        actions={<>{canManage&&<button className="ops-btn light" onClick={()=>startDraft()}>Log an incident</button>}<button className="ops-btn ghost" onClick={load}>Refresh</button></>}
        tabs={[["overview","Overview"],["incidents","Incidents"],["csf","NIST CSF 2.0 profile"],["events","Event stream"]]} active={tab} onTab={id=>setTab(id as Tab)}/>
      {error&&<div className="ops-denied"><b>Access check</b><p>{error}</p><a href="/admin">Go to the admin page →</a></div>}
      {message&&<div className="ops-message" role="status">{message}<button onClick={()=>setMessage("")} aria-label="Dismiss">×</button></div>}
      {!error&&data&&<>
        {tab==="overview"&&<Overview data={data} onOpen={openIncident} onTab={setTab}/>}
        {tab==="incidents"&&<Incidents incidents={incidents} filter={filter} setFilter={setFilter} current={current} onSelect={id=>{setSelected(id);setDraft(null)}} draft={draft} setDraft={setDraft} canManage={canManage} busy={busy} act={act} userId={data.viewer.userId}/>}
        {tab==="csf"&&<CsfProfile rows={data.csf} canManage={canManage} busy={busy} act={act}/>}
        {tab==="events"&&<Events events={data.events} filter={eventFilter} setFilter={setEventFilter} canManage={canManage} onRaise={startDraft}/>}
        <p className="ops-footnote">The incident lifecycle follows ISO/IEC 27001:2022 Annex A controls 5.24 to 5.29 and 6.8, and the NIST CSF 2.0 Respond and Recover functions. These references guide the work. They are not a certification, audit or compliance statement.</p>
      </>}
      {!error&&!data&&<Empty>Loading security information…</Empty>}
    </section>
  </main>
}

function Overview({data,onOpen,onTab}:{data:SecurityData;onOpen:(id:string)=>void;onTab:(t:Tab)=>void}){
  const m=data.metrics,open=data.incidents.filter(isOpen)
  const daily=data.daily.map(d=>severities.reduce((n,s)=>n+(d[s]??0),0))
  const bySeverity=severities.map(s=>open.filter(i=>i.severity===s).length)
  const csfCurrent=data.csf.reduce((n,r)=>n+r.current_tier,0),csfTarget=data.csf.reduce((n,r)=>n+r.target_tier,0)
  const avg=(data.csf.length?csfCurrent/data.csf.length:0)
  const peak=Math.max(1,...data.daily.flatMap(d=>severities.map(s=>d[s]??0)))
  return <>
    <div className="ops-kpis">
      <Kpi tone="dark" label="Open incidents" value={m.openIncidents} note={`${m.escalated} with the security lead or above`}><MiniBars values={bySeverity} highlight={bySeverity.findIndex(v=>v>0)}/></Kpi>
      <Kpi tone={m.overdue?"alert":undefined} label="Past response target" value={m.overdue} note={m.overdue?"Escalate or update these first":"All within target"}/>
      <Kpi label="High-risk events · 24 h" value={m.highRisk24h} note={`${m.denied24h} denied or rate limited`}><Spark values={daily}/></Kpi>
      <Kpi label="Time to contain · 90 days" value={m.meanHoursToContain===null||m.meanHoursToContain===undefined?"—":`${m.meanHoursToContain} h`} note={`${m.closed90d} closed with a review`}/>
    </div>
    <div className="ops-grid three">
      <Card eyebrow="Detect · DE.CM" title="Events by severity, last 7 days">
        <div className="ops-heat" role="table" aria-label="Security events by severity and day">
          <div role="row" className="ops-heat-head"><span/>{data.daily.map(d=><span key={d.day} role="columnheader">{new Date(d.day).toLocaleDateString("en-ZA",{weekday:"short"})}</span>)}</div>
          {severities.map(s=><div role="row" key={s}><span role="rowheader">{s}</span>{data.daily.map(d=>{const v=d[s]??0;return <b key={d.day} role="cell" title={`${v} ${s} events`} className={v?`sev-${s}`:""} style={{opacity:v?0.35+0.65*(v/peak):1}}>{v||""}</b>})}</div>)}
        </div>
      </Card>
      <Card eyebrow="Respond · RS.MA" title="Escalation ladder">
        <div className="ops-ladder">{ladder.map(step=>{const n=open.filter(i=>i.escalation_level===step.level).length;return <article key={step.level} className={`lvl-${step.level}`}><div><b>Level {step.level} · {step.name}</b><small>{step.who}</small></div><strong>{n}</strong></article>})}</div>
      </Card>
      <Card eyebrow="Govern · self-assessment" title="NIST CSF 2.0 maturity" action={<button className="ops-link" onClick={()=>onTab("csf")}>See profile →</button>}>
        <Gauge value={csfCurrent} max={csfTarget||1} label={`Tier ${avg.toFixed(1)} of 4`}/>
        <p className="ops-muted">{csfTarget?`${Math.round((csfCurrent/csfTarget)*100)}% of the target tiers across ${data.csf.length} categories.`:"No assessment recorded."} Self-assessed, not audited.</p>
      </Card>
    </div>
    <Card eyebrow="ISO A.5.26 · response" title="Incident queue" action={<button className="ops-link" onClick={()=>onTab("incidents")}>All incidents →</button>}>
      {open.length?<div className="ops-table">
        <div className="ops-tr head"><span>Incident</span><span>Severity</span><span>Stage</span><span>Level</span><span>Owner</span><span>Target</span></div>
        {open.slice(0,8).map(i=><button key={i.id} className="ops-tr" onClick={()=>onOpen(i.id)}>
          <span><b>#{i.incident_number} · {i.title}</b><small>{categoryLabel(i.category)}</small></span>
          <span><Pill kind={`sev-${i.severity}`}>{i.severity}</Pill></span>
          <span><Pill kind={`st-${i.status}`}>{statusLabel(i.status)}</Pill></span>
          <span>L{i.escalation_level}</span>
          <span>{i.owner_name}</span>
          <span className={isOverdue(i)?"late":""}>{i.status==="reported"?relative(i.respond_by):relative(i.resolve_by)}</span>
        </button>)}
      </div>:<Empty>No open incidents. When something goes wrong, log it here so the response, evidence and lessons are kept in one place.</Empty>}
    </Card>
  </>
}

function Incidents({incidents,filter,setFilter,current,onSelect,draft,setDraft,canManage,busy,act,userId}:{incidents:Incident[];filter:"open"|"all"|"closed";setFilter:(f:"open"|"all"|"closed")=>void;current:Incident|null;onSelect:(id:string)=>void;draft:Draft|null;setDraft:(d:Draft|null)=>void;canManage:boolean;busy:boolean;act:(p:Record<string,unknown>,done:string)=>Promise<string|undefined>;userId:string}){
  const list=incidents.filter(i=>filter==="all"?true:filter==="open"?isOpen(i):!isOpen(i))
  return <div className="ops-split">
    <aside className="ops-list">
      <div className="ops-seg">{(["open","all","closed"] as const).map(f=><button key={f} className={filter===f?"active":""} onClick={()=>setFilter(f)}>{f==="open"?"Open":f==="all"?"All":"Closed"}</button>)}</div>
      {canManage&&<button className="ops-btn" onClick={()=>setDraft({...blankDraft})}>+ Log an incident</button>}
      {list.map(i=><button key={i.id} className={`ops-incident sev-edge-${i.severity}${current?.id===i.id?" active":""}`} onClick={()=>onSelect(i.id)}>
        <span>#{i.incident_number} · L{i.escalation_level}</span><b>{i.title}</b>
        <small><Pill kind={`st-${i.status}`}>{statusLabel(i.status)}</Pill>{isOverdue(i)&&<Pill kind="late">past target</Pill>}</small>
      </button>)}
      {!list.length&&<Empty>No incidents in this view.</Empty>}
    </aside>
    <div className="ops-detail">
      {draft?<NewIncident draft={draft} setDraft={setDraft} busy={busy} onSubmit={async extra=>{const id=await act({action:"create_incident",...draft,...extra},"Incident logged. Response and resolution targets are set from its severity.");if(id){setDraft(null);onSelect(id)}}}/>
       :current?<IncidentDetail incident={current} canManage={canManage} busy={busy} act={act} userId={userId}/>
       :<Empty>Choose an incident to see its lifecycle, escalation and evidence.</Empty>}
    </div>
  </div>
}

function NewIncident({draft,setDraft,busy,onSubmit}:{draft:Draft;setDraft:(d:Draft|null)=>void;busy:boolean;onSubmit:(extra:{personalData:boolean;paymentData:boolean})=>void}){
  const[personal,setPersonal]=useState(false),[payment,setPayment]=useState(false)
  const set=(k:keyof Draft,v:string)=>setDraft({...draft,[k]:v})
  return <form className="ops-card ops-form" onSubmit={e=>{e.preventDefault();onSubmit({personalData:personal,paymentData:payment})}}>
    <header><div><span>ISO A.6.8 · event reporting</span><h2>Log an incident</h2></div><button type="button" className="ops-link" onClick={()=>setDraft(null)}>Cancel</button></header>
    <label>What happened, in a few words<input value={draft.title} onChange={e=>set("title",e.target.value)} minLength={5} required placeholder="Repeated failed sign-ins on one account"/></label>
    <div className="ops-row">
      <label>Severity<select value={draft.severity} onChange={e=>set("severity",e.target.value)}>{severities.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
      <label>Type<select value={draft.category} onChange={e=>set("category",e.target.value)}>{categories.map(([id,l])=><option key={id} value={id}>{l}</option>)}</select></label>
      <label>CSF function<select value={draft.csfFunction} onChange={e=>set("csfFunction",e.target.value)}>{functions.map(([id,l])=><option key={id} value={id}>{l}</option>)}</select></label>
    </div>
    <label>Details<textarea value={draft.summary} onChange={e=>set("summary",e.target.value)} minLength={10} required placeholder="When it started, who noticed, what is affected so far"/></label>
    <label>Systems or data affected<input value={draft.affectedAssets} onChange={e=>set("affectedAssets",e.target.value)} placeholder="Sign-in, kitchen photos, finance ledger"/></label>
    <div className="ops-checks">
      <label><input type="checkbox" checked={personal} onChange={e=>setPersonal(e.target.checked)}/> Personal information may be involved</label>
      <label><input type="checkbox" checked={payment} onChange={e=>setPayment(e.target.checked)}/> Card or payment data may be involved</label>
    </div>
    <p className="ops-muted">Critical incidents start at level 2 with a 1 hour response target; high at level 1 with 4 hours; medium 24 hours; low 72 hours.</p>
    <button className="ops-btn" disabled={busy}>{busy?"Saving…":"Log incident"}</button>
  </form>
}

function IncidentDetail({incident:i,canManage,busy,act,userId}:{incident:Incident;canManage:boolean;busy:boolean;act:(p:Record<string,unknown>,done:string)=>Promise<string|undefined>;userId:string}){
  const[status,setStatus]=useState<Status>(i.status),[statusNote,setStatusNote]=useState("")
  const nextLevel=(l:number)=>String(l<3?l+1:2)
  const[level,setLevel]=useState(nextLevel(i.escalation_level)),[levelNote,setLevelNote]=useState("")
  const[noteKind,setNoteKind]=useState("note"),[note,setNote]=useState("")
  const[root,setRoot]=useState(i.root_cause??""),[lessons,setLessons]=useState(i.lessons_learned??"")
  useEffect(()=>{setStatus(i.status);setLevel(nextLevel(i.escalation_level));setRoot(i.root_cause??"");setLessons(i.lessons_learned??"");setStatusNote("");setLevelNote("");setNote("")},[i.id,i.status,i.escalation_level,i.root_cause,i.lessons_learned])
  const stepIndex=lifecycle.findIndex(s=>s.id===i.status)
  const reached:Record<string,string|undefined>={reported:i.detected_at,triaged:i.triaged_at,contained:i.contained_at,recovered:i.recovered_at,closed:i.closed_at}
  const base={incidentId:i.id}
  return <div className="ops-detail-stack">
    <section className="ops-card">
      <header><div><span>Incident #{i.incident_number} · {categoryLabel(i.category)}</span><h2>{i.title}</h2></div><div className="ops-pills"><Pill kind={`sev-${i.severity}`}>{i.severity}</Pill><Pill kind={`lvl lvl-${i.escalation_level}`}>Level {i.escalation_level}</Pill>{isOverdue(i)&&<Pill kind="late">past target</Pill>}</div></header>
      <ol className="ops-steps">{lifecycle.map((s,n)=><li key={s.id} className={n<stepIndex?"done":n===stepIndex?"now":""}><i/><b>{s.label}</b><small>{s.ref}</small>{reached[s.id]&&n<=stepIndex&&<time>{when(reached[s.id])}</time>}</li>)}</ol>
      <p>{i.summary}</p>
      <dl className="ops-facts">
        <div><dt>Owner</dt><dd>{i.owner_name}</dd></div>
        <div><dt>CSF function</dt><dd>{functions.find(f=>f[0]===i.csf_function)?.[1]}</dd></div>
        <div><dt>Detected</dt><dd>{when(i.detected_at)}</dd></div>
        <div><dt>Respond by</dt><dd className={i.status==="reported"&&isOverdue(i)?"late":""}>{when(i.respond_by)}</dd></div>
        <div><dt>Resolve by</dt><dd className={isOverdue(i)&&i.status!=="reported"?"late":""}>{when(i.resolve_by)}</dd></div>
        <div><dt>Affected</dt><dd>{i.affected_assets??"Not recorded"}</dd></div>
      </dl>
      {(i.personal_data_involved||i.payment_data_involved)&&<div className="ops-notify">
        <b>Notification checks</b>
        {i.personal_data_involved&&<p>Personal information may be involved. Check with the Information Officer whether POPIA section 22 requires telling the Information Regulator and the people affected, and record the decision below.</p>}
        {i.payment_data_involved&&<p>Card or payment data may be involved. Tell the payment provider and follow the card incident steps in PCI DSS v4.0.1 requirement 12.10.</p>}
      </div>}
    </section>

    {canManage&&isOpen(i)&&<section className="ops-card ops-actions">
      <header><div><span>Respond</span><h2>Move the response forward</h2></div>{i.owner_user_id!==userId&&<button className="ops-btn ghost dark" disabled={busy} onClick={()=>act({...base,action:"take_ownership"},"You now own this incident.")}>Take ownership</button>}</header>
      <div className="ops-row">
        <form onSubmit={e=>{e.preventDefault();act({...base,action:"status",status,note:statusNote},`Stage set to ${statusLabel(status)}.`)}}>
          <label>Stage<select value={status} onChange={e=>setStatus(e.target.value as Status)}>{lifecycle.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <label>Note<input value={statusNote} onChange={e=>setStatusNote(e.target.value)} placeholder="What changed"/></label>
          <button className="ops-btn" disabled={busy||status===i.status}>Update stage</button>
        </form>
        <form onSubmit={e=>{e.preventDefault();act({...base,action:"escalate",level:Number(level),note:levelNote},`Escalation set to level ${level}.`)}}>
          <label>Escalation<select value={level} onChange={e=>setLevel(e.target.value)}>{ladder.map(l=><option key={l.level} value={l.level} disabled={l.level===i.escalation_level}>Level {l.level} · {l.name}</option>)}</select></label>
          <label>Reason<input value={levelNote} onChange={e=>setLevelNote(e.target.value)} required placeholder="Why it needs a different level"/></label>
          <button className="ops-btn alert" disabled={busy}>{Number(level)>i.escalation_level?"Escalate":"De-escalate"}</button>
        </form>
      </div>
    </section>}

    {canManage&&<section className="ops-card ops-actions">
      <header><div><span>ISO A.5.28 · evidence</span><h2>Add to the record</h2></div></header>
      <form className="ops-inline" onSubmit={e=>{e.preventDefault();act({...base,action:noteKind,note},noteKind==="evidence"?"Evidence added to the timeline.":"Note added to the timeline.").then(()=>setNote(""))}}>
        <select value={noteKind} onChange={e=>setNoteKind(e.target.value)}><option value="note">Note</option><option value="evidence">Evidence</option></select>
        <input value={note} onChange={e=>setNote(e.target.value)} minLength={3} required placeholder={noteKind==="evidence"?"Log reference, screenshot location, correlation ID":"Decision, contact made, next step"}/>
        <button className="ops-btn" disabled={busy}>Add</button>
      </form>
      <form className="ops-review" onSubmit={e=>{e.preventDefault();act({...base,action:"review",rootCause:root,lessons},"Review saved. You can close the incident once it has recovered.")}}>
        <span>ISO A.5.27 · learning from incidents</span>
        <label>Root cause<textarea value={root} onChange={e=>setRoot(e.target.value)} minLength={10} required placeholder="Why it happened"/></label>
        <label>Lessons and follow-up<textarea value={lessons} onChange={e=>setLessons(e.target.value)} minLength={10} required placeholder="What will change so it does not happen again"/></label>
        <button className="ops-btn ghost dark" disabled={busy}>Save review</button>
      </form>
    </section>}

    {!canManage&&(i.root_cause||i.lessons_learned)&&<section className="ops-card"><header><div><span>ISO A.5.27</span><h2>Review</h2></div></header><p><b>Root cause:</b> {i.root_cause}</p><p><b>Lessons:</b> {i.lessons_learned}</p></section>}

    <section className="ops-card">
      <header><div><span>Append-only record</span><h2>Timeline</h2></div></header>
      <ul className="ops-timeline">{i.timeline.map(t=><li key={t.id} className={`k-${t.kind}`}><time>{when(t.at)}</time><div><b>{t.kind==="status"?`Stage: ${statusLabel(t.from??"")} → ${statusLabel(t.to??"")}`:t.kind==="escalation"?`Escalation: level ${t.from} → level ${t.to}`:t.kind==="assignment"?"Ownership changed":t.kind==="created"?"Reported":t.kind==="review"?"Review recorded":t.kind==="evidence"?"Evidence":"Note"}</b>{t.note&&<p>{t.note}</p>}<small>{t.actor}</small></div></li>)}</ul>
    </section>
  </div>
}

function CsfProfile({rows,canManage,busy,act}:{rows:CsfRow[];canManage:boolean;busy:boolean;act:(p:Record<string,unknown>,done:string)=>Promise<string|undefined>}){
  const[editing,setEditing]=useState<string|null>(null)
  const grouped=useMemo(()=>functions.map(([id,label])=>{const r=rows.filter(x=>x.csf_function===id);const cur=r.reduce((n,x)=>n+x.current_tier,0),tgt=r.reduce((n,x)=>n+x.target_tier,0);return{id,label,rows:r,cur,tgt}}),[rows])
  return <>
    <div className="ops-banner"><b>Starting self-assessment, December 2026.</b> Tiers follow NIST CSF 2.0: 1 Partial, 2 Risk informed, 3 Repeatable, 4 Adaptive. Review these with your team. This is not an audit or a compliance result.</div>
    <div className="ops-fn-grid">{grouped.map(g=><article key={g.id} className={`fn-${g.id}`}><span>{g.label}</span><strong>{g.rows.length?(g.cur/g.rows.length).toFixed(1):"—"}<small> / target {g.rows.length?(g.tgt/g.rows.length).toFixed(1):"—"}</small></strong><div className="ops-meter"><b style={{width:`${g.tgt?Math.min(100,(g.cur/g.tgt)*100):0}%`}}/></div><small>{g.rows.filter(r=>r.current_tier<r.target_tier).length} of {g.rows.length} below target</small></article>)}</div>
    <Card eyebrow="NIST CSF 2.0 categories" title="Current and target tiers">
      <div className="ops-csf">{grouped.flatMap(g=>g.rows).map(r=><article key={r.category_code} className={`fn-${r.csf_function}`}>
        <code>{r.category_code}</code>
        <div><b>{r.category_name}</b><small>{r.evidence}</small></div>
        <div className="ops-tiers" aria-label={`Tier ${r.current_tier}, target ${r.target_tier}`}>{[1,2,3,4].map(t=><i key={t} className={t<=r.current_tier?"on":t<=r.target_tier?"target":""}/>)}</div>
        {canManage&&<button className="ops-link" onClick={()=>setEditing(editing===r.category_code?null:r.category_code)}>{editing===r.category_code?"Close":"Update"}</button>}
        {editing===r.category_code&&<form className="ops-inline wide" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act({action:"assess_csf",code:r.category_code,current:Number(f.get("current")),target:Number(f.get("target")),evidence:String(f.get("evidence"))},`${r.category_code} updated.`).then(()=>setEditing(null))}}>
          <label>Current<select name="current" defaultValue={r.current_tier}>{[1,2,3,4].map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Target<select name="target" defaultValue={r.target_tier}>{[1,2,3,4].map(t=><option key={t}>{t}</option>)}</select></label>
          <input name="evidence" defaultValue={r.evidence} minLength={10} required aria-label="Evidence"/>
          <button className="ops-btn" disabled={busy}>Save</button>
        </form>}
      </article>)}</div>
      <p className="ops-muted ops-legend"><i className="on"/> current tier <i className="target"/> gap to target</p>
    </Card>
  </>
}

function Events({events,filter,setFilter,canManage,onRaise}:{events:SecurityEvent[];filter:string;setFilter:(s:string)=>void;canManage:boolean;onRaise:(e:SecurityEvent)=>void}){
  const list=events.filter(e=>filter==="all"||e.severity===filter)
  return <Card eyebrow="Detect · DE.CM · DE.AE" title="Recent security events" action={<select className="ops-select" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All severities</option>{severities.map(s=><option key={s} value={s}>{s}</option>)}</select>}>
    {list.length?<div className="ops-table events">
      <div className="ops-tr head"><span>When</span><span>Event</span><span>Severity</span><span>Outcome</span><span/></div>
      {list.map(e=><div key={e.id} className="ops-tr">
        <span>{when(e.occurred_at)}</span>
        <span><b>{e.action}</b><small>{e.source} · {e.category} · {e.correlation_id.slice(0,8)}</small></span>
        <span><Pill kind={`sev-${e.severity}`}>{e.severity}</Pill></span>
        <span>{e.outcome.replaceAll("_"," ")}</span>
        <span>{canManage&&e.severity!=="info"&&<button className="ops-link" onClick={()=>onRaise(e)}>Raise incident</button>}</span>
      </div>)}
    </div>:<Empty>No events match this view.</Empty>}
    <p className="ops-muted">Application and sign-in events are stored in the database. Vercel firewall logs are not connected yet; a log drain would add them here.</p>
  </Card>
}
