-- Governed tenant AI assistants: every generated artefact remains a draft until a person acts.
create table public.ai_assistant_runs (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id), actor_user_id uuid not null references public.profiles(user_id),
  capability text not null check(capability in ('service_request_draft','quote_comparison','job_plan','job_summary','message_draft','invoice_explanation')),
  model text not null, prompt_version text not null, status text not null default 'completed' check(status in ('completed','reviewed','approved','discarded')),
  output jsonb not null, input_fingerprint text not null, openai_response_id text, correlation_id uuid not null, created_at timestamptz not null default now(), reviewed_at timestamptz, approved_by uuid references public.profiles(user_id)
);
create table public.service_request_ai_drafts (
  id uuid primary key default gen_random_uuid(), client_tenant_id uuid not null references public.tenants(id), created_by uuid not null references public.profiles(user_id),
  conversational_input text not null, photo_used boolean not null default false, structured_draft jsonb not null,
  status text not null default 'draft' check(status in ('draft','published','discarded')), assistant_run_id uuid not null references public.ai_assistant_runs(id),
  service_request_id uuid references public.service_requests(id), created_at timestamptz not null default now(), published_at timestamptz
);
create table public.quote_details (
  quote_id uuid primary key references public.quotes(id) on delete cascade, scope_summary text, exclusions text[] not null default '{}', warranty_terms text,
  timeline_text text, payment_terms text, line_items jsonb not null default '[]', assumptions text[] not null default '{}', updated_at timestamptz not null default now()
);
create table public.job_ai_plans (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id), tenant_id uuid not null references public.tenants(id), created_by uuid not null references public.profiles(user_id),
  plan jsonb not null, status text not null default 'draft' check(status in ('draft','approved','discarded')), assistant_run_id uuid not null references public.ai_assistant_runs(id), created_at timestamptz not null default now(), approved_at timestamptz
);
create table public.job_milestones (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade, title text not null, description text not null default '', sequence_no integer not null,
  target_at timestamptz, status text not null default 'pending' check(status in ('pending','in_progress','completed','blocked')), source_plan_id uuid references public.job_ai_plans(id), created_at timestamptz not null default now()
);
create table public.job_checklist_items (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade, milestone_id uuid not null references public.job_milestones(id) on delete cascade,
  label text not null, required_evidence text not null default '', sequence_no integer not null, status text not null default 'pending' check(status in ('pending','completed','not_applicable')), completed_at timestamptz
);
create table public.job_evidence (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade, milestone_id uuid references public.job_milestones(id) on delete set null,
  evidence_type text not null, description text not null, storage_path text, submitted_by uuid not null references public.profiles(user_id), created_at timestamptz not null default now()
);
create table public.job_messages (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade, sender_user_id uuid not null references public.profiles(user_id),
  subject text not null default '', body text not null, status text not null default 'draft' check(status in ('draft','sent')), drafted_by_ai boolean not null default true,
  assistant_run_id uuid references public.ai_assistant_runs(id), created_at timestamptz not null default now(), sent_at timestamptz
);

create index idx_ai_runs_tenant on public.ai_assistant_runs(tenant_id,created_at desc);
create index idx_ai_drafts_tenant on public.service_request_ai_drafts(client_tenant_id,created_at desc);
create index idx_job_milestones_job on public.job_milestones(job_id,sequence_no);
create index idx_job_messages_job on public.job_messages(job_id,created_at desc);

create or replace function public.save_tenant_ai_artifact(p_capability text,p_model text,p_prompt_version text,p_output jsonb,p_input_fingerprint text,p_openai_response_id text,p_correlation_id uuid,p_context_text text default null,p_photo_used boolean default false,p_job_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_context jsonb; v_tenant uuid; v_run uuid; v_artifact uuid;
begin
  if p_capability not in ('service_request_draft','quote_comparison','job_plan','job_summary','message_draft','invoice_explanation') then raise exception 'INVALID_CAPABILITY'; end if;
  v_context:=public.ensure_marketplace_context(coalesce((select display_name from public.profiles where user_id=auth.uid()),'Fixit user')); v_tenant:=(v_context->>'clientTenantId')::uuid;
  if p_job_id is not null and not exists(select 1 from public.jobs j where j.id=p_job_id and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id))) then raise exception 'FORBIDDEN'; end if;
  insert into public.ai_assistant_runs(tenant_id,actor_user_id,capability,model,prompt_version,output,input_fingerprint,openai_response_id,correlation_id)
  values(v_tenant,auth.uid(),p_capability,p_model,p_prompt_version,p_output,p_input_fingerprint,p_openai_response_id,p_correlation_id) returning id into v_run;
  if p_capability='service_request_draft' then
    insert into public.service_request_ai_drafts(client_tenant_id,created_by,conversational_input,photo_used,structured_draft,assistant_run_id)
    values(v_tenant,auth.uid(),left(coalesce(p_context_text,''),8000),p_photo_used,p_output,v_run) returning id into v_artifact;
  elsif p_capability='job_plan' then
    insert into public.job_ai_plans(job_id,tenant_id,created_by,plan,assistant_run_id) values(p_job_id,v_tenant,auth.uid(),p_output,v_run) returning id into v_artifact;
  elsif p_capability='message_draft' then
    insert into public.job_messages(job_id,sender_user_id,subject,body,assistant_run_id) values(p_job_id,auth.uid(),coalesce(p_output->>'subject',''),coalesce(p_output->>'body',''),v_run) returning id into v_artifact;
  end if;
  return jsonb_build_object('runId',v_run,'artifactId',v_artifact);
end $$;

create or replace function public.publish_service_request_ai_draft(p_draft_id uuid,p_title text,p_description text,p_discipline_code text,p_area_label text,p_budget_min_minor bigint,p_budget_max_minor bigint)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_draft public.service_request_ai_drafts; v_request jsonb;
begin
  select * into v_draft from public.service_request_ai_drafts where id=p_draft_id for update;
  if v_draft.id is null or v_draft.created_by<>auth.uid() or v_draft.status<>'draft' then raise exception 'FORBIDDEN'; end if;
  v_request:=public.create_service_request(p_title,p_description,p_discipline_code,p_area_label,p_budget_min_minor,p_budget_max_minor);
  update public.service_request_ai_drafts set status='published',service_request_id=(v_request->>'id')::uuid,published_at=now() where id=p_draft_id;
  update public.ai_assistant_runs set status='approved',reviewed_at=now(),approved_by=auth.uid() where id=v_draft.assistant_run_id;
  return v_request;
end $$;

create or replace function public.approve_job_ai_plan(p_plan_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_plan public.job_ai_plans; v_m jsonb; v_c jsonb; v_mid uuid; v_seq integer:=0; v_cseq integer;
begin
  select * into v_plan from public.job_ai_plans where id=p_plan_id for update;
  if v_plan.id is null or v_plan.created_by<>auth.uid() or v_plan.status<>'draft' then raise exception 'FORBIDDEN'; end if;
  if exists(select 1 from public.job_milestones where source_plan_id=p_plan_id) then raise exception 'PLAN_ALREADY_APPLIED'; end if;
  for v_m in select * from jsonb_array_elements(v_plan.plan->'milestones') loop
    v_seq:=v_seq+1;
    insert into public.job_milestones(job_id,title,description,sequence_no,target_at,source_plan_id) values(v_plan.job_id,v_m->>'title',coalesce(v_m->>'description',''),v_seq,now()+make_interval(days=>greatest(0,coalesce((v_m->>'targetDayOffset')::integer,0))),p_plan_id) returning id into v_mid;
    v_cseq:=0; for v_c in select * from jsonb_array_elements(v_m->'checklist') loop v_cseq:=v_cseq+1; insert into public.job_checklist_items(job_id,milestone_id,label,required_evidence,sequence_no) values(v_plan.job_id,v_mid,v_c->>'label',coalesce(v_c->>'requiredEvidence',''),v_cseq); end loop;
  end loop;
  update public.job_ai_plans set status='approved',approved_at=now() where id=p_plan_id; update public.ai_assistant_runs set status='approved',reviewed_at=now(),approved_by=auth.uid() where id=v_plan.assistant_run_id;
  return jsonb_build_object('planId',p_plan_id,'milestonesCreated',v_seq);
end $$;

create or replace function public.send_job_message(p_message_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_message public.job_messages;
begin select * into v_message from public.job_messages where id=p_message_id for update; if v_message.id is null or v_message.sender_user_id<>auth.uid() or v_message.status<>'draft' then raise exception 'FORBIDDEN'; end if;
update public.job_messages set status='sent',sent_at=now() where id=p_message_id; update public.ai_assistant_runs set status='approved',reviewed_at=now(),approved_by=auth.uid() where id=v_message.assistant_run_id; return jsonb_build_object('id',p_message_id,'status','sent'); end $$;

create or replace function public.review_and_send_job_message(p_message_id uuid,p_subject text,p_body text) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_message public.job_messages;
begin select * into v_message from public.job_messages where id=p_message_id for update; if v_message.id is null or v_message.sender_user_id<>auth.uid() or v_message.status<>'draft' then raise exception 'FORBIDDEN'; end if;
if length(trim(p_body))<2 or length(p_body)>8000 or length(p_subject)>300 then raise exception 'INVALID_MESSAGE'; end if;
update public.job_messages set subject=trim(p_subject),body=trim(p_body),status='sent',sent_at=now() where id=p_message_id; update public.ai_assistant_runs set status='approved',reviewed_at=now(),approved_by=auth.uid() where id=v_message.assistant_run_id; return jsonb_build_object('id',p_message_id,'status','sent'); end $$;

alter table public.ai_assistant_runs enable row level security; alter table public.service_request_ai_drafts enable row level security; alter table public.quote_details enable row level security; alter table public.job_ai_plans enable row level security; alter table public.job_milestones enable row level security; alter table public.job_checklist_items enable row level security; alter table public.job_evidence enable row level security; alter table public.job_messages enable row level security;
create policy "ai runs tenant" on public.ai_assistant_runs for select using(public.is_tenant_member(tenant_id));
create policy "request drafts tenant" on public.service_request_ai_drafts for select using(public.is_tenant_member(client_tenant_id));
create policy "quote detail participants" on public.quote_details for select using(exists(select 1 from public.quotes q where q.id=quote_id and (public.is_tenant_member(q.client_tenant_id) or public.is_tenant_member(q.artisan_tenant_id))));
create policy "job plans participants" on public.job_ai_plans for select using(exists(select 1 from public.jobs j where j.id=job_id and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id))));
create policy "milestones participants" on public.job_milestones for select using(exists(select 1 from public.jobs j where j.id=job_id and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id))));
create policy "checklists participants" on public.job_checklist_items for select using(exists(select 1 from public.jobs j where j.id=job_id and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id))));
create policy "evidence participants" on public.job_evidence for select using(exists(select 1 from public.jobs j where j.id=job_id and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id))));
create policy "messages participants" on public.job_messages for select using(exists(select 1 from public.jobs j where j.id=job_id and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id))));
grant select on public.ai_assistant_runs,public.service_request_ai_drafts,public.quote_details,public.job_ai_plans,public.job_milestones,public.job_checklist_items,public.job_evidence,public.job_messages to authenticated;
grant execute on function public.save_tenant_ai_artifact(text,text,text,jsonb,text,text,uuid,text,boolean,uuid),public.publish_service_request_ai_draft(uuid,text,text,text,text,bigint,bigint),public.approve_job_ai_plan(uuid),public.send_job_message(uuid),public.review_and_send_job_message(uuid,text,text) to authenticated;
