import type { VercelRequest,VercelResponse } from "@vercel/node";
import { requireIdentity,statusFor } from "./_supabase.js";
import { enforceRequestPolicy } from "./_security.js";
export default async function handler(request:VercelRequest,response:VercelResponse){const policy=enforceRequestPolicy(request,response);if(!policy.allowed)return;try{if(request.method!=="GET")return response.status(405).json({error:"Method not allowed"});const identity=await requireIdentity(request);const{data:context,error:contextError}=await identity.supabase.rpc("ensure_marketplace_context",{p_display_name:identity.displayName});if(contextError)throw contextError;
 const[quotes,jobs,invoices]=await Promise.all([
  identity.supabase.from("quotes").select("id,quote_number,status,total_minor,currency_code,valid_until,service_request_id,artisan_tenant_id").eq("client_tenant_id",context.clientTenantId).order("created_at",{ascending:false}),
  identity.supabase.from("jobs").select("id,job_number,title,status,accepted_quote_id,scope_baseline,planned_start_at,planned_end_at").eq("client_tenant_id",context.clientTenantId).order("updated_at",{ascending:false}),
  identity.supabase.from("invoices").select("id,invoice_number,job_id,status,total_minor,amount_paid_minor,amount_due_minor,currency_code,due_at").eq("client_tenant_id",context.clientTenantId).order("created_at",{ascending:false})
 ]);if(quotes.error)throw quotes.error;if(jobs.error)throw jobs.error;if(invoices.error)throw invoices.error;return response.json({context,quotes:quotes.data??[],jobs:jobs.data??[],invoices:invoices.data??[],correlationId:policy.correlationId});}catch(error){const failure=statusFor(error);return response.status(failure.status).json({error:failure.message,correlationId:policy.correlationId});}}
