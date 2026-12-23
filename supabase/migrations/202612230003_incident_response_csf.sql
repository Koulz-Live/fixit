-- Incident response tracking and escalation (lifecycle mapped to ISO/IEC 27001:2022 Annex A 5.24-5.28 and 6.8),
-- a NIST CSF 2.0 self-assessment profile, and a monthly series for management accounts.
-- These mappings guide the process. They are not a certification, audit or compliance statement.

-- 1. Incident register ---------------------------------------------------------------
alter table public.security_incidents drop constraint if exists security_incidents_status_check;
update public.security_incidents set status = case status when 'open' then 'reported' when 'resolved' then 'recovered' else status end;
alter table public.security_incidents alter column status set default 'reported';
alter table public.security_incidents add constraint security_incidents_status_check
  check (status in ('reported','triaged','investigating','contained','eradicated','recovered','closed'));

alter table public.security_incidents
  add column if not exists category text not null default 'other'
    check (category in ('unauthorised_access','account_takeover','data_exposure','malware','phishing','denial_of_service','payment_fraud','prompt_injection','ai_misuse','availability','policy_violation','supplier','other')),
  add column if not exists csf_function text not null default 'respond'
    check (csf_function in ('govern','identify','protect','detect','respond','recover')),
  add column if not exists escalation_level smallint not null default 0 check (escalation_level between 0 and 3),
  add column if not exists detected_at timestamptz not null default now(),
  add column if not exists respond_by timestamptz,
  add column if not exists resolve_by timestamptz,
  add column if not exists triaged_at timestamptz,
  add column if not exists contained_at timestamptz,
  add column if not exists recovered_at timestamptz,
  add column if not exists closed_at timestamptz,
  add column if not exists affected_assets text,
  add column if not exists personal_data_involved boolean not null default false,
  add column if not exists payment_data_involved boolean not null default false,
  add column if not exists root_cause text,
  add column if not exists lessons_learned text,
  add column if not exists source_event_id uuid references public.security_events(id) on delete set null;

create index if not exists security_incidents_status_idx on public.security_incidents(status, severity);

-- Starting response targets by severity. Change them here if the team agrees different ones.
create or replace function public.incident_targets(p_severity public.security_severity)
returns table(respond_within interval, resolve_within interval, start_level smallint)
language sql immutable set search_path=public as $$
  select case p_severity when 'critical' then interval '1 hour' when 'high' then interval '4 hours' when 'medium' then interval '24 hours' when 'low' then interval '72 hours' else interval '7 days' end,
         case p_severity when 'critical' then interval '24 hours' when 'high' then interval '72 hours' when 'medium' then interval '7 days' when 'low' then interval '14 days' else interval '30 days' end,
         case p_severity when 'critical' then 2::smallint when 'high' then 1::smallint else 0::smallint end
$$;

-- Append-only timeline (evidence, decisions, escalations). No update or delete path is granted.
create table if not exists public.security_incident_updates (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.security_incidents(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid references public.profiles(user_id),
  kind text not null check (kind in ('created','status','escalation','assignment','note','evidence','review')),
  from_value text,
  to_value text,
  note text
);
create index if not exists security_incident_updates_idx on public.security_incident_updates(incident_id, occurred_at desc);
alter table public.security_incident_updates enable row level security;
drop policy if exists "incident timeline readers" on public.security_incident_updates;
create policy "incident timeline readers" on public.security_incident_updates for select using (public.has_platform_permission('security.events.read'));

create or replace function public.log_incident_update(p_incident uuid, p_kind text, p_from text, p_to text, p_note text)
returns void language sql security definer set search_path=public as $$
  insert into public.security_incident_updates(incident_id, actor_user_id, kind, from_value, to_value, note)
  values (p_incident, auth.uid(), p_kind, p_from, p_to, nullif(btrim(coalesce(p_note,'')),''));
$$;
revoke all on function public.log_incident_update(uuid,text,text,text,text) from public, anon, authenticated;

create or replace function public.create_security_incident(
  p_title text, p_severity text, p_category text, p_csf_function text, p_summary text,
  p_affected_assets text default null, p_personal_data boolean default false, p_payment_data boolean default false,
  p_source_event_id uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_sev public.security_severity; t record;
begin
  if not public.has_platform_permission('security.incidents.manage') then raise exception 'FORBIDDEN'; end if;
  if length(btrim(coalesce(p_title,''))) < 5 then raise exception 'TITLE_TOO_SHORT'; end if;
  if length(btrim(coalesce(p_summary,''))) < 10 then raise exception 'SUMMARY_TOO_SHORT'; end if;
  v_sev := p_severity::public.security_severity;
  select * into t from public.incident_targets(v_sev);
  insert into public.security_incidents(title, severity, status, owner_user_id, opened_by, summary, category, csf_function,
    escalation_level, respond_by, resolve_by, affected_assets, personal_data_involved, payment_data_involved, source_event_id)
  values (btrim(p_title), v_sev, 'reported', auth.uid(), auth.uid(), btrim(p_summary), coalesce(nullif(p_category,''),'other'),
    coalesce(nullif(p_csf_function,''),'respond'), t.start_level, now()+t.respond_within, now()+t.resolve_within,
    nullif(btrim(coalesce(p_affected_assets,'')),''), coalesce(p_personal_data,false), coalesce(p_payment_data,false), p_source_event_id)
  returning id into v_id;
  perform public.log_incident_update(v_id, 'created', null, 'reported', 'Incident reported. Starting escalation level ' || t.start_level || '.');
  return v_id;
end $$;

create or replace function public.update_security_incident(
  p_incident_id uuid, p_action text, p_status text default null, p_level int default null, p_note text default null,
  p_root_cause text default null, p_lessons text default null)
returns void language plpgsql security definer set search_path=public as $$
declare i public.security_incidents; v_note text := nullif(btrim(coalesce(p_note,'')),'');
begin
  if not public.has_platform_permission('security.incidents.manage') then raise exception 'FORBIDDEN'; end if;
  select * into i from public.security_incidents where id = p_incident_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if p_action = 'status' then
    if p_status not in ('reported','triaged','investigating','contained','eradicated','recovered','closed') then raise exception 'INVALID_STATUS'; end if;
    if p_status = i.status then return; end if;
    if p_status = 'closed' and (length(coalesce(i.root_cause,'')) < 10 or length(coalesce(i.lessons_learned,'')) < 10) then raise exception 'REVIEW_REQUIRED_BEFORE_CLOSE'; end if;
    if i.status = 'closed' and v_note is null then raise exception 'REASON_REQUIRED_TO_REOPEN'; end if;
    update public.security_incidents set status = p_status, updated_at = now(),
      triaged_at = coalesce(triaged_at, case when p_status <> 'reported' then now() end),
      contained_at = coalesce(contained_at, case when p_status in ('contained','eradicated','recovered','closed') then now() end),
      recovered_at = coalesce(recovered_at, case when p_status in ('recovered','closed') then now() end),
      closed_at = case when p_status = 'closed' then now() else null end
    where id = i.id;
    perform public.log_incident_update(i.id, 'status', i.status, p_status, v_note);
  elsif p_action = 'escalate' then
    if p_level is null or p_level < 0 or p_level > 3 or p_level = i.escalation_level then raise exception 'INVALID_LEVEL'; end if;
    if v_note is null then raise exception 'REASON_REQUIRED'; end if;
    update public.security_incidents set escalation_level = p_level, updated_at = now() where id = i.id;
    perform public.log_incident_update(i.id, 'escalation', i.escalation_level::text, p_level::text, v_note);
  elsif p_action = 'take_ownership' then
    update public.security_incidents set owner_user_id = auth.uid(), updated_at = now() where id = i.id;
    perform public.log_incident_update(i.id, 'assignment', i.owner_user_id::text, auth.uid()::text, coalesce(v_note,'Took ownership.'));
  elsif p_action in ('note','evidence') then
    if v_note is null or length(v_note) < 3 then raise exception 'NOTE_REQUIRED'; end if;
    update public.security_incidents set updated_at = now() where id = i.id;
    perform public.log_incident_update(i.id, p_action, null, null, v_note);
  elsif p_action = 'review' then
    if length(btrim(coalesce(p_root_cause,''))) < 10 or length(btrim(coalesce(p_lessons,''))) < 10 then raise exception 'REVIEW_TOO_SHORT'; end if;
    update public.security_incidents set root_cause = btrim(p_root_cause), lessons_learned = btrim(p_lessons), updated_at = now() where id = i.id;
    perform public.log_incident_update(i.id, 'review', null, null, 'Root cause and lessons learned recorded.');
  else
    raise exception 'INVALID_ACTION';
  end if;
end $$;

-- 2. NIST CSF 2.0 self-assessment profile ----------------------------------------------
create table if not exists public.csf_profile (
  category_code text primary key,
  csf_function text not null check (csf_function in ('govern','identify','protect','detect','respond','recover')),
  category_name text not null,
  current_tier smallint not null check (current_tier between 1 and 4),
  target_tier smallint not null check (target_tier between 1 and 4),
  evidence text not null,
  sort_order int not null,
  assessed_at timestamptz not null default now(),
  assessed_by uuid references public.profiles(user_id)
);
alter table public.csf_profile enable row level security;
drop policy if exists "csf profile readers" on public.csf_profile;
create policy "csf profile readers" on public.csf_profile for select using (public.has_platform_permission('security.events.read'));

insert into public.csf_profile(category_code, csf_function, category_name, current_tier, target_tier, evidence, sort_order) values
 ('GV.OC','govern','Organizational Context',1,2,'Business context is in the investment case; no cybersecurity context statement yet.',10),
 ('GV.RR','govern','Roles, Responsibilities, and Authorities',2,3,'Seven separate admin tiers; two named super admins; Information Officer role on the privacy page.',11),
 ('GV.PO','govern','Policy',1,2,'Privacy and data deletion pages published; no written security policy yet.',12),
 ('GV.SC','govern','Cybersecurity Supply Chain Risk Management',1,2,'Vercel, Supabase and OpenAI are used; their risks are not assessed yet.',13),
 ('ID.AM','identify','Asset Management',2,3,'Tables, functions and storage are tracked through migrations; no asset register.',20),
 ('ID.RA','identify','Risk Assessment',1,2,'No risk assessment recorded yet.',21),
 ('ID.IM','identify','Improvement',1,2,'Incident reviews now record root cause and lessons learned.',22),
 ('PR.AA','protect','Identity Management, Authentication, and Access Control',3,3,'Single sign-in through Supabase; MFA required in the database for admin access.',30),
 ('PR.AT','protect','Awareness and Training',1,2,'No security awareness training recorded.',31),
 ('PR.DS','protect','Data Security',2,3,'Row-level security on tables and a private photo bucket.',32),
 ('PR.PS','protect','Platform Security',2,3,'Functions need sign-in; security headers and a content policy on the site.',33),
 ('PR.IR','protect','Technology Infrastructure Resilience',1,2,'Managed hosting on free plans; backup and restore not tested.',34),
 ('DE.CM','detect','Continuous Monitoring',2,3,'Application security events are recorded; firewall logs are not connected yet.',40),
 ('DE.AE','detect','Adverse Event Analysis',1,2,'Events are reviewed by hand; no automatic alerts.',41),
 ('RS.MA','respond','Incident Management',2,3,'Incident register with response targets and a four-level escalation ladder.',50),
 ('RS.AN','respond','Incident Analysis',1,2,'Each incident keeps an append-only timeline of notes and evidence.',51),
 ('RS.CO','respond','Incident Response Reporting and Communication',1,2,'Personal and card data flags prompt notification checks; contact steps not written yet.',52),
 ('RS.MI','respond','Incident Mitigation',1,2,'Containment through controlled admin actions; no playbooks yet.',53),
 ('RC.RP','recover','Incident Recovery Plan Execution',1,2,'No tested recovery plan yet.',60),
 ('RC.CO','recover','Incident Recovery Communication',1,2,'Recovery communication is not defined yet.',61)
on conflict (category_code) do nothing;

create or replace function public.update_csf_assessment(p_code text, p_current int, p_target int, p_evidence text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not public.has_platform_permission('security.incidents.manage') then raise exception 'FORBIDDEN'; end if;
  if p_current not between 1 and 4 or p_target not between 1 and 4 then raise exception 'INVALID_TIER'; end if;
  if length(btrim(coalesce(p_evidence,''))) < 10 then raise exception 'EVIDENCE_REQUIRED'; end if;
  update public.csf_profile set current_tier = p_current, target_tier = p_target, evidence = btrim(p_evidence), assessed_at = now(), assessed_by = auth.uid()
  where category_code = p_code;
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- 3. Security overview ---------------------------------------------------------------
create or replace function public.get_security_overview() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.has_platform_permission('security.events.read') then raise exception 'FORBIDDEN'; end if;
  select jsonb_build_object(
    'viewer', jsonb_build_object('canManage', public.has_platform_permission('security.incidents.manage'), 'userId', auth.uid()),
    'metrics', jsonb_build_object(
      'events24h',(select count(*) from public.security_events where occurred_at>now()-interval '24 hours'),
      'highRisk24h',(select count(*) from public.security_events where occurred_at>now()-interval '24 hours' and severity in ('high','critical')),
      'denied24h',(select count(*) from public.security_events where occurred_at>now()-interval '24 hours' and outcome in ('denied','challenged','rate_limited')),
      'openIncidents',(select count(*) from public.security_incidents where status not in ('recovered','closed')),
      'overdue',(select count(*) from public.security_incidents where status not in ('recovered','closed') and ((status='reported' and respond_by<now()) or resolve_by<now())),
      'escalated',(select count(*) from public.security_incidents where status not in ('recovered','closed') and escalation_level>=2),
      'closed90d',(select count(*) from public.security_incidents where closed_at>now()-interval '90 days'),
      'meanHoursToContain',(select round(avg(extract(epoch from contained_at-detected_at))/3600.0,1) from public.security_incidents where contained_at>now()-interval '90 days')
    ),
    'daily',(select coalesce(jsonb_agg(jsonb_build_object('day',d::date,
        'info',(select count(*) from public.security_events e where e.occurred_at::date=d::date and e.severity='info'),
        'low',(select count(*) from public.security_events e where e.occurred_at::date=d::date and e.severity='low'),
        'medium',(select count(*) from public.security_events e where e.occurred_at::date=d::date and e.severity='medium'),
        'high',(select count(*) from public.security_events e where e.occurred_at::date=d::date and e.severity='high'),
        'critical',(select count(*) from public.security_events e where e.occurred_at::date=d::date and e.severity='critical')) order by d),'[]'::jsonb)
      from generate_series(current_date-6, current_date, interval '1 day') d),
    'events',coalesce((select jsonb_agg(row_to_json(e)) from (select id,occurred_at,correlation_id,source,category,action,severity,outcome,resource_type,reason_code from public.security_events order by occurred_at desc limit 50)e),'[]'::jsonb),
    'incidents',coalesce((select jsonb_agg(row_to_json(i)) from (
        select s.id,s.incident_number,s.title,s.severity,s.status,s.summary,s.category,s.csf_function,s.escalation_level,s.detected_at,s.respond_by,s.resolve_by,
          s.triaged_at,s.contained_at,s.recovered_at,s.closed_at,s.affected_assets,s.personal_data_involved,s.payment_data_involved,s.root_cause,s.lessons_learned,
          s.source_event_id,s.created_at,s.updated_at,s.owner_user_id,coalesce(p.display_name,'Unassigned') owner_name,
          coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'at',u.occurred_at,'kind',u.kind,'from',u.from_value,'to',u.to_value,'note',u.note,'actor',coalesce(a.display_name,'System')) order by u.occurred_at desc)
            from public.security_incident_updates u left join public.profiles a on a.user_id=u.actor_user_id where u.incident_id=s.id),'[]'::jsonb) timeline
        from public.security_incidents s left join public.profiles p on p.user_id=s.owner_user_id
        order by (s.status in ('recovered','closed')), s.escalation_level desc, s.created_at desc limit 50)i),'[]'::jsonb),
    'csf',coalesce((select jsonb_agg(row_to_json(c) order by c.sort_order) from (select category_code,csf_function,category_name,current_tier,target_tier,evidence,sort_order,assessed_at from public.csf_profile)c),'[]'::jsonb)
  ) into result;
  return result;
end $$;

-- 4. Monthly series for management accounts --------------------------------------------
create or replace function public.get_management_accounts(p_period_start date, p_period_end date)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_tenant uuid;v_result jsonb;
begin
 v_tenant:=public.ensure_finance_workspace();if p_period_end<p_period_start then raise exception 'INVALID_PERIOD';end if;
 with balances as (
   select a.code,a.name,a.account_type,sum(l.debit_minor-l.credit_minor) debit_net,sum(l.credit_minor-l.debit_minor) credit_net
   from public.journal_entries e join public.journal_lines l on l.journal_entry_id=e.id join public.gl_accounts a on a.id=l.account_id
   where e.tenant_id=v_tenant and e.status='posted' and e.entry_date<=p_period_end and (a.account_type in ('asset','liability','equity') or e.entry_date>=p_period_start) group by a.id
 ), totals as (
   select coalesce(sum(credit_net) filter(where account_type='revenue'),0) revenue,coalesce(sum(debit_net) filter(where account_type='expense'),0) expenses,
   coalesce(sum(debit_net) filter(where account_type='asset'),0) assets,coalesce(sum(credit_net) filter(where account_type='liability'),0) liabilities,coalesce(sum(credit_net) filter(where account_type='equity'),0) equity from balances
 ), jobs_data as (
   select l.job_id,j.job_number,j.title,coalesce(sum(l.credit_minor-l.debit_minor) filter(where a.account_type='revenue'),0) revenue,coalesce(sum(l.debit_minor-l.credit_minor) filter(where a.account_type='expense'),0) costs
   from public.journal_entries e join public.journal_lines l on l.journal_entry_id=e.id join public.gl_accounts a on a.id=l.account_id left join public.jobs j on j.id=l.job_id
   where e.tenant_id=v_tenant and e.status='posted' and e.entry_date between p_period_start and p_period_end and l.job_id is not null group by l.job_id,j.job_number,j.title
 ), months as (
   select m::date month_start from generate_series(date_trunc('month',p_period_start), date_trunc('month',p_period_end), interval '1 month') m
 ), monthly as (
   select mo.month_start,
     coalesce(sum(l.credit_minor-l.debit_minor) filter(where a.account_type='revenue'),0) revenue,
     coalesce(sum(l.debit_minor-l.credit_minor) filter(where a.account_type='expense'),0) expenses
   from months mo
   left join public.journal_entries e on e.tenant_id=v_tenant and e.status='posted' and date_trunc('month',e.entry_date)=mo.month_start and e.entry_date between p_period_start and p_period_end
   left join public.journal_lines l on l.journal_entry_id=e.id
   left join public.gl_accounts a on a.id=l.account_id
   group by mo.month_start
 )
 select jsonb_build_object('tenantId',v_tenant,'periodStart',p_period_start,'periodEnd',p_period_end,'currency','ZAR',
   'summary',jsonb_build_object('revenueMinor',revenue,'expensesMinor',expenses,'profitMinor',revenue-expenses,'assetsMinor',assets,'liabilitiesMinor',liabilities,'equityMinor',equity),
   'accounts',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,'type',account_type,'balanceMinor',case when account_type in ('asset','expense') then debit_net else credit_net end) order by code) from balances),'[]'::jsonb),
   'jobs',coalesce((select jsonb_agg(jsonb_build_object('jobId',job_id,'jobNumber',job_number,'title',title,'revenueMinor',revenue,'costsMinor',costs,'marginMinor',revenue-costs)) from jobs_data),'[]'::jsonb),
   'monthly',coalesce((select jsonb_agg(jsonb_build_object('month',month_start,'revenueMinor',revenue,'expensesMinor',expenses) order by month_start) from monthly),'[]'::jsonb),
   'evidence',jsonb_build_object('postedEntries',(select count(*) from public.journal_entries where tenant_id=v_tenant and status='posted' and entry_date between p_period_start and p_period_end),'unreconciledEntries',(select count(*) from public.journal_entries where tenant_id=v_tenant and status='posted' and evidence_status not in ('bank_reconciled','accountant_reviewed','independently_assured') and entry_date between p_period_start and p_period_end)),
   'disclaimer','Platform-generated management accounts. Not audited or independently reviewed unless explicitly marked.') into v_result from totals;
 return v_result;
end $function$;

-- 5. Grants ---------------------------------------------------------------------------
revoke all on function public.create_security_incident(text,text,text,text,text,text,boolean,boolean,uuid) from public, anon;
revoke all on function public.update_security_incident(uuid,text,text,int,text,text,text) from public, anon;
revoke all on function public.update_csf_assessment(text,int,int,text) from public, anon;
revoke all on function public.get_security_overview() from public, anon;
revoke all on function public.get_management_accounts(date,date) from public, anon;
revoke all on function public.incident_targets(public.security_severity) from public, anon;
grant execute on function public.create_security_incident(text,text,text,text,text,text,boolean,boolean,uuid) to authenticated;
grant execute on function public.update_security_incident(uuid,text,text,int,text,text,text) to authenticated;
grant execute on function public.update_csf_assessment(text,int,int,text) to authenticated;
grant execute on function public.get_security_overview() to authenticated;
grant execute on function public.get_management_accounts(date,date) to authenticated;
grant execute on function public.incident_targets(public.security_severity) to authenticated;
