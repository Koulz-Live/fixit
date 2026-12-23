import type { ReactNode } from "react"

/* Shared building blocks for the operations pages (security, finance, admin).
   Visual cues from the dashboard designs K chose: a dark olive hero band with a greeting, chips and tabs,
   a row of KPI tiles led by one dark tile, soft white cards, pastel queue cards and small charts. */

export function greeting(date=new Date()){const h=date.getHours();return h<12?"Good morning":h<17?"Good afternoon":"Good evening"}
export function firstName(name:string){return (name||"").trim().split(/\s+/)[0]||"there"}

export function OpsHero({eyebrow,title,lead,chips,actions,tabs,active,onTab}:{eyebrow:string;title:string;lead?:ReactNode;chips?:ReactNode[];actions?:ReactNode;tabs?:[string,string][];active?:string;onTab?:(id:string)=>void}){
  return <header className={`ops-hero${tabs?"":" no-tabs"}`}>
    <div className="ops-hero-top">
      <div>
        <span className="ops-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {lead&&<p>{lead}</p>}
        {chips&&chips.length>0&&<div className="ops-chips">{chips.map((chip,index)=><i key={index}>{chip}</i>)}</div>}
      </div>
      {actions&&<div className="ops-hero-actions">{actions}</div>}
    </div>
    {tabs&&<nav className="ops-tabs" aria-label="Sections">{tabs.map(([id,label])=><button key={id} className={active===id?"active":""} aria-current={active===id?"page":undefined} onClick={()=>onTab?.(id)}>{label}</button>)}</nav>}
  </header>
}

export function Kpi({label,value,note,tone,children}:{label:string;value:ReactNode;note?:ReactNode;tone?:"dark"|"alert"|"good";children?:ReactNode}){
  return <article className={`ops-kpi${tone?` ${tone}`:""}`}>
    <span>{label}</span>
    <strong>{value}</strong>
    {note&&<small>{note}</small>}
    {children}
  </article>
}

export function Pill({kind,children}:{kind:string;children:ReactNode}){return <i className={`ops-pill ${kind}`}>{children}</i>}

export function Card({title,eyebrow,action,children,className}:{title:string;eyebrow?:string;action?:ReactNode;children:ReactNode;className?:string}){
  return <section className={`ops-card${className?` ${className}`:""}`}>
    <header><div>{eyebrow&&<span>{eyebrow}</span>}<h2>{title}</h2></div>{action}</header>
    {children}
  </section>
}

/* Tiny inline charts drawn as SVG so the content policy stays strict. */
export function Spark({values,height=34}:{values:number[];height?:number}){
  const max=Math.max(1,...values),w=120,step=values.length>1?w/(values.length-1):w
  const points=values.map((v,i)=>`${(i*step).toFixed(1)},${(height-2-(v/max)*(height-6)).toFixed(1)}`).join(" ")
  return <svg className="ops-spark" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" aria-hidden="true"><polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/></svg>
}

export function MiniBars({values,highlight}:{values:number[];highlight?:number}){
  const max=Math.max(1,...values)
  return <div className="ops-minibars" aria-hidden="true">{values.map((v,i)=><b key={i} className={i===highlight?"hi":""} style={{height:`${Math.max(8,(v/max)*100)}%`}}/>)}</div>
}

export function Gauge({value,max,label}:{value:number;max:number;label:string}){
  const ratio=Math.max(0,Math.min(1,max?value/max:0)),r=70,c=Math.PI*r
  return <div className="ops-gauge">
    <svg viewBox="0 0 180 100" aria-hidden="true">
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="var(--fx-sand-2)" strokeWidth="16" strokeLinecap="round"/>
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="var(--fx-olive)" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(c*ratio).toFixed(1)} ${c.toFixed(1)}`}/>
    </svg>
    <div><strong>{label}</strong></div>
  </div>
}

export function Empty({children}:{children:ReactNode}){return <div className="ops-empty">{children}</div>}

export function when(value?:string|null){return value?new Date(value).toLocaleString("en-ZA",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"—"}
export function relative(value?:string|null){
  if(!value)return "—"
  const diff=new Date(value).getTime()-Date.now(),abs=Math.abs(diff),h=Math.round(abs/36e5),d=Math.round(abs/864e5)
  const span=abs<36e5?`${Math.max(1,Math.round(abs/6e4))} min`:abs<864e5*2?`${h} h`:`${d} days`
  return diff>=0?`in ${span}`:`${span} ago`
}
