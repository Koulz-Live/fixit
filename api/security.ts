import type { VercelRequest,VercelResponse } from "@vercel/node"
import { requireIdentity,statusFor } from "./_supabase.js"
import { enforceRequestPolicy,recordSecurityEvent } from "./_security.js"

const severities=["info","low","medium","high","critical"]
const text=(value:unknown,max=2000)=>String(value??"").slice(0,max)

export default async function handler(request:VercelRequest,response:VercelResponse){
  const policy=enforceRequestPolicy(request,response,request.method==="GET"?60:30)
  if(!policy.allowed)return
  try{
    const identity=await requireIdentity(request)
    if(request.method==="GET"){
      const {data,error}=await identity.supabase.rpc("get_security_overview")
      if(error){
        await recordSecurityEvent(identity,{...policy,category:"authorization",action:"security.overview.read",severity:"medium",outcome:"denied",reasonCode:error.message})
        throw new Error(error.message)
      }
      await recordSecurityEvent(identity,{...policy,category:"security_operations",action:"security.overview.read",outcome:"success"})
      return response.json({...data,correlationId:policy.correlationId})
    }
    if(request.method!=="POST")return response.status(405).json({error:"Method not allowed",correlationId:policy.correlationId})

    const body=request.body??{}
    const action=text(body.action,40)
    let rpc="",params:Record<string,unknown>={}
    if(action==="create_incident"){
      const severity=text(body.severity,10)
      if(!severities.includes(severity))return response.status(400).json({error:"Choose a severity",correlationId:policy.correlationId})
      rpc="create_security_incident"
      params={p_title:text(body.title,160),p_severity:severity,p_category:text(body.category,40),p_csf_function:text(body.csfFunction,20),p_summary:text(body.summary),
        p_affected_assets:text(body.affectedAssets,300)||null,p_personal_data:body.personalData===true||body.personalData==="on",p_payment_data:body.paymentData===true||body.paymentData==="on",p_source_event_id:body.sourceEventId||null}
    }else if(["status","escalate","take_ownership","note","evidence","review"].includes(action)){
      rpc="update_security_incident"
      params={p_incident_id:text(body.incidentId,64),p_action:action,p_status:body.status?text(body.status,20):null,p_level:body.level===undefined||body.level===""?null:Number(body.level),
        p_note:body.note?text(body.note):null,p_root_cause:body.rootCause?text(body.rootCause):null,p_lessons:body.lessons?text(body.lessons):null}
    }else if(action==="assess_csf"){
      rpc="update_csf_assessment"
      params={p_code:text(body.code,10),p_current:Number(body.current),p_target:Number(body.target),p_evidence:text(body.evidence,600)}
    }else return response.status(400).json({error:"Invalid security action",correlationId:policy.correlationId})

    const {data,error}=await identity.supabase.rpc(rpc,params)
    if(error){
      await recordSecurityEvent(identity,{...policy,category:"security_operations",action:`security.${action}`,severity:"medium",outcome:"denied",reasonCode:error.message})
      throw new Error(error.message)
    }
    await recordSecurityEvent(identity,{...policy,category:"security_operations",action:`security.${action}`,severity:action==="escalate"||action==="create_incident"?"medium":"info",outcome:"success",resourceType:action==="assess_csf"?"csf_profile":"security_incident",resourceId:String(data??body.incidentId??body.code??"")})
    return response.json({result:data,correlationId:policy.correlationId})
  }catch(error){
    const failure=statusFor(error)
    return response.status(failure.status).json({error:failure.message,correlationId:policy.correlationId})
  }
}
