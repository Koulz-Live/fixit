-- Extend the furniture lifecycle from repair-only to repair, assembly and fitted installation.
alter table public.commissioning_projects
  add column if not exists work_type text not null default 'repair'
    check (work_type in ('repair','assembly','installation','repair_and_installation')),
  add column if not exists installation_area text not null default 'other'
    check (installation_area in ('kitchen','bedroom','living_room','office','bathroom','outdoor','other')),
  add column if not exists photo_count integer not null default 1 check (photo_count between 0 and 4),
  add column if not exists site_assessment jsonb not null default '{}'::jsonb;

comment on column public.commissioning_projects.site_assessment is
  'AI-drafted visible site context only. Physical verification by the responsible artisan is mandatory.';

create index if not exists commissioning_work_type_idx
  on public.commissioning_projects(work_type, installation_area, updated_at desc);

create or replace function public.save_commissioning_ai_draft(
  p_description text,
  p_photo_used boolean,
  p_output jsonb,
  p_model text,
  p_prompt_version text,
  p_input_fingerprint text,
  p_openai_response_id text
) returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_ctx jsonb;
  v_client uuid;
  v_artisan uuid;
  v_project uuid;
  v_card uuid;
  v_bom uuid;
  v_item jsonb;
  v_seq integer := 0;
  v_work_type text;
  v_area text;
  v_photo_count integer;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  v_ctx := public.ensure_marketplace_context(coalesce((select display_name from public.profiles where user_id=auth.uid()),'Fixit user'));
  v_client := (v_ctx->>'clientTenantId')::uuid;
  v_artisan := (v_ctx->>'artisanTenantId')::uuid;
  v_work_type := case when p_output->>'workType' in ('repair','assembly','installation','repair_and_installation') then p_output->>'workType' else 'repair' end;
  v_area := case when p_output->>'installationArea' in ('kitchen','bedroom','living_room','office','bathroom','outdoor','other') then p_output->>'installationArea' else 'other' end;
  v_photo_count := greatest(0,least(4,coalesce((p_output->>'photoCount')::integer,case when p_photo_used then 1 else 0 end)));

  insert into public.commissioning_projects(
    client_tenant_id,artisan_tenant_id,title,description,furniture_type,status,
    reference_photo_used,photo_count,work_type,installation_area,site_assessment,
    ai_observations,created_by
  ) values (
    v_client,v_artisan,left(p_output->>'title',180),left(p_description,8000),p_output->>'furnitureType','brief_draft',
    p_photo_used,v_photo_count,v_work_type,v_area,coalesce(p_output->'siteAssessment','{}'::jsonb),
    coalesce(p_output->'visualObservations','[]'::jsonb),auth.uid()
  ) returning id into v_project;

  insert into public.commission_job_cards(
    project_id,scope,dimensions,construction_notes,finish_specification,
    deliverables,production_stages,assumptions,clarifications
  ) values (
    v_project,p_output->>'scope',coalesce(p_output->'dimensions','[]'::jsonb),
    coalesce(p_output->>'constructionNotes',''),coalesce(p_output->>'finishSpecification',''),
    coalesce(p_output->'deliverables','[]'::jsonb),coalesce(p_output->'productionStages','[]'::jsonb),
    coalesce(p_output->'assumptions','[]'::jsonb),coalesce(p_output->'clarificationQuestions','[]'::jsonb)
  ) returning id into v_card;

  insert into public.bills_of_materials(project_id,job_card_id,artisan_tenant_id)
  values(v_project,v_card,v_artisan) returning id into v_bom;

  for v_item in select * from jsonb_array_elements(coalesce(p_output->'billOfMaterials','[]'::jsonb)) loop
    v_seq := v_seq + 1;
    insert into public.bill_of_material_items(
      bom_id,sequence_no,category,item_name,specification,quantity,unit,waste_percent,supplier_note
    ) values (
      v_bom,v_seq,coalesce(v_item->>'category','Material'),coalesce(v_item->>'itemName','Unspecified item'),
      coalesce(v_item->>'specification',''),greatest(.001,coalesce((v_item->>'quantity')::numeric,1)),
      coalesce(v_item->>'unit','each'),greatest(0,least(100,coalesce((v_item->>'wastePercent')::numeric,0))),
      coalesce(v_item->>'supplierNote','')
    );
  end loop;

  insert into public.commission_ai_runs(
    project_id,model,prompt_version,output,input_fingerprint,openai_response_id,generated_by
  ) values (
    v_project,p_model,p_prompt_version,p_output,p_input_fingerprint,p_openai_response_id,auth.uid()
  );
  return jsonb_build_object('projectId',v_project,'jobCardId',v_card,'bomId',v_bom);
end
$$;

create or replace function public.accept_commission_quote(p_quote_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_quote public.quotes;
  v_project public.commissioning_projects;
  v_card public.commission_job_cards;
  v_job uuid;
  v_jobno text;
  v_stage jsonb;
  v_seq integer := 0;
  v_mid uuid;
  v_area_label text;
begin
  select * into v_quote from public.quotes where id=p_quote_id for update;
  if v_quote.id is null or not public.has_tenant_role(v_quote.client_tenant_id,'user_client') or v_quote.status<>'submitted' then raise exception 'FORBIDDEN'; end if;
  select * into v_project from public.commissioning_projects
    where client_tenant_id=v_quote.client_tenant_id and artisan_tenant_id=v_quote.artisan_tenant_id and status='quoted'
    order by updated_at desc limit 1 for update;
  select * into v_card from public.commission_job_cards where project_id=v_project.id;
  v_jobno := 'JOB-'||to_char(now(),'YYYY')||'-'||lpad(v_project.project_number::text,5,'0');
  v_area_label := initcap(replace(v_project.installation_area,'_',' '))||' furniture '||replace(v_project.work_type,'_',' ');
  insert into public.jobs(
    accepted_quote_id,client_tenant_id,artisan_tenant_id,job_number,title,scope_baseline,area_label,status,created_by
  ) values (
    v_quote.id,v_quote.client_tenant_id,v_quote.artisan_tenant_id,v_jobno,v_project.title,v_card.scope,v_area_label,'accepted',auth.uid()
  ) returning id into v_job;
  update public.quotes set status='accepted' where id=v_quote.id;
  update public.commissioning_projects set status='accepted',updated_at=now() where id=v_project.id;
  update public.commission_job_cards set job_id=v_job,status='accepted',updated_at=now() where id=v_card.id;
  for v_stage in select * from jsonb_array_elements(v_card.production_stages) loop
    v_seq := v_seq + 1;
    insert into public.job_milestones(job_id,title,description,sequence_no,target_at)
    values(v_job,v_stage->>'title',coalesce(v_stage->>'description',''),v_seq,now()+make_interval(days=>coalesce((v_stage->>'targetDayOffset')::integer,v_seq*7)))
    returning id into v_mid;
    insert into public.job_checklist_items(job_id,milestone_id,label,required_evidence,sequence_no)
    values(v_job,v_mid,coalesce(v_stage->>'acceptanceCriteria','Confirm stage completion'),coalesce(v_stage->>'requiredEvidence','Dated photo and client-visible note'),1);
  end loop;
  return jsonb_build_object('jobId',v_job,'jobNumber',v_jobno);
end
$$;

create or replace function public.get_commissioning_workspace()
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_ctx jsonb;
  v_client uuid;
  v_artisan uuid;
  v_result jsonb;
begin
  v_ctx := public.ensure_marketplace_context(coalesce((select display_name from public.profiles where user_id=auth.uid()),'Fixit user'));
  v_client := (v_ctx->>'clientTenantId')::uuid;
  v_artisan := (v_ctx->>'artisanTenantId')::uuid;
  select jsonb_build_object(
    'context',v_ctx,
    'projects',coalesce((
      select jsonb_agg(row_to_json(x)) from (
        select p.id,p.project_number,p.title,p.furniture_type,p.work_type,p.installation_area,p.site_assessment,p.photo_count,
          p.status,p.description,p.reference_photo_used,p.created_at,p.updated_at,
          c.id job_card_id,c.scope,c.dimensions,c.finish_specification,c.production_stages,c.clarifications,c.job_id,
          b.id bom_id,b.status bom_status,b.materials_minor,b.labour_minor,b.markup_minor,b.vat_minor,b.total_minor,
          q.id quote_id,q.quote_number,q.status quote_status,q.total_minor quote_total,
          i.id invoice_id,i.invoice_number,i.status invoice_status,i.amount_due_minor
        from public.commissioning_projects p
        join public.commission_job_cards c on c.project_id=p.id
        join public.bills_of_materials b on b.project_id=p.id
        left join public.quotes q on q.client_tenant_id=p.client_tenant_id and q.artisan_tenant_id=p.artisan_tenant_id and q.created_at>=p.created_at
        left join public.invoices i on i.job_id=c.job_id
        where p.client_tenant_id=v_client or p.artisan_tenant_id=v_artisan
        order by p.updated_at desc
      ) x
    ),'[]'::jsonb),
    'bomItems',coalesce((
      select jsonb_agg(row_to_json(y)) from (
        select bi.* from public.bill_of_material_items bi
        join public.bills_of_materials b on b.id=bi.bom_id
        join public.commissioning_projects p on p.id=b.project_id
        where p.client_tenant_id=v_client or p.artisan_tenant_id=v_artisan
        order by bi.bom_id,bi.sequence_no
      ) y
    ),'[]'::jsonb),
    'milestones',coalesce((
      select jsonb_agg(row_to_json(z)) from (
        select m.id,m.job_id,m.title,m.description,m.status,m.target_at
        from public.job_milestones m
        join public.jobs j on j.id=m.job_id
        where j.client_tenant_id=v_client or j.artisan_tenant_id=v_artisan
        order by m.sequence_no
      ) z
    ),'[]'::jsonb)
  ) into v_result;
  return v_result;
end
$$;

grant execute on function public.save_commissioning_ai_draft(text,boolean,jsonb,text,text,text,text),
  public.accept_commission_quote(uuid),public.get_commissioning_workspace() to authenticated;
