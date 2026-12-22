-- Measured Markets prototype: kitchen installation and made-to-measure suits as categories on one request engine.
-- Flow: buyer request (+ photos) -> indicative price band -> AI work card / mockup -> maker quotes -> accept -> job milestones.
-- Reuses Fixit's tenants, quotes, quote_details, jobs, job_milestones and job_evidence.

-- Fix: since 202608050001 memberships only allow 'tenant_user', but ensure_access_profile still gave the first
-- user 'super_admin', so the first sign-in on an empty database failed. Platform roles now live in
-- platform_admin_assignments, so the first user is bootstrapped there instead.
create or replace function public.ensure_access_profile(p_display_name text) returns uuid language plpgsql security definer set search_path=public as $$
declare v_tenant uuid;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  insert into public.profiles(user_id,email,display_name) values(auth.uid(),coalesce(auth.jwt()->>'email',''),p_display_name)
  on conflict(user_id) do update set email=excluded.email,display_name=excluded.display_name,last_seen_at=now();
  select id into v_tenant from public.tenants where slug='enterprise-architecture-office';
  if v_tenant is null then
    insert into public.tenants(name,slug,tenant_type,created_by) values('Enterprise Architecture Office','enterprise-architecture-office','platform_internal',auth.uid()) returning id into v_tenant;
  end if;
  if not exists(select 1 from public.platform_admin_assignments) then
    insert into public.platform_admin_assignments(user_id,role,granted_by,reason)
    values(auth.uid(),'super_admin',auth.uid(),'First user on an empty platform') on conflict(user_id) do nothing;
  end if;
  insert into public.memberships(tenant_id,user_id,role) values(v_tenant,auth.uid(),'tenant_user') on conflict(tenant_id,user_id) do nothing;
  return v_tenant;
end $$;

insert into public.disciplines(code,name) values
  ('kitchen_installation','Kitchen installation and repair'),
  ('tailoring','Tailoring')
on conflict(code) do nothing;

-- Catalogue: options buyers choose from, and the indicative rates behind the price band.
create table public.catalogue_items (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('kitchen','suit')),
  item_type text not null check (item_type in ('tier','door','worktop','handle','style','fabric','rate')),
  code text not null,
  name text not null,
  description text not null default '',
  brand text,
  rate_minor bigint,
  low_minor bigint,
  high_minor bigint,
  factor numeric(6,3),
  unit text,
  prompt_hint text not null default '',
  origin text not null default 'unknown' check (origin in ('local','assembled_locally','imported','unknown')),
  source text,
  source_read_on date,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  unique (category,item_type,code)
);

insert into public.catalogue_items(category,item_type,code,name,description,brand,rate_minor,unit,prompt_hint,source,source_read_on,sort_order) values
  ('kitchen','tier','budget','Budget','Flat-pack melamine units with a laminate worktop','Modukitchen (Leroy Merlin)',390000,'per_metre','flat-pack melamine kitchen units','Leroy Merlin Modukitchen white, 3m kitchen R11,717 incl. laminate worktop','2026-12-22',1),
  ('kitchen','tier','mid','Mid','Melamine units with drawers and a laminate worktop','Modukitchen (Leroy Merlin)',440000,'per_metre','melamine kitchen units with drawer stacks','Leroy Merlin Modukitchen grey with drawers, 3m kitchen R13,271 incl. laminate worktop','2026-12-22',2),
  ('kitchen','tier','premium','Premium','Solid wood units with a stone worktop','SA Pine Furniture (marketplace)',920000,'per_metre','solid wood kitchen units','SA Pine Furniture via Leroy Merlin marketplace with quartz top, 3m kitchen about R27,600','2026-12-22',3);

insert into public.catalogue_items(category,item_type,code,name,prompt_hint,sort_order) values
  ('kitchen','door','white','White matt','plain white matt flat cabinet doors',1),
  ('kitchen','door','grey','Grey matt','light grey matt flat cabinet doors',2),
  ('kitchen','door','charcoal','Charcoal','charcoal grey matt flat cabinet doors',3),
  ('kitchen','door','oak','Oak woodgrain','light oak woodgrain melamine cabinet doors',4),
  ('kitchen','door','pine','Natural pine','natural solid pine cabinet doors',5),
  ('kitchen','door','sage','Sage green','sage green painted shaker cabinet doors',6),
  ('kitchen','worktop','laminate_oak','Laminate, oak look','oak-look laminate worktop',1),
  ('kitchen','worktop','laminate_stone','Laminate, white stone look','white stone-look laminate worktop',2),
  ('kitchen','worktop','quartz_white','Quartz, white','white quartz worktop',3),
  ('kitchen','worktop','solid_wood','Solid wood','solid wood worktop',4),
  ('kitchen','handle','bar_steel','Brushed steel bar','brushed stainless steel bar handles',1),
  ('kitchen','handle','bar_black','Matt black bar','matt black bar handles',2),
  ('kitchen','handle','knob','Round knobs','small round knobs',3),
  ('kitchen','handle','handleless','Handleless','handleless doors with a finger-pull edge',4),
  ('suit','style','two_piece','Two-piece, single-breasted','a classic two-piece single-breasted suit with notch lapels and two buttons',1),
  ('suit','style','double_breasted','Double-breasted','a double-breasted suit with peak lapels and six buttons',2),
  ('suit','style','three_piece','Three-piece with waistcoat','a three-piece suit with a matching waistcoat',3),
  ('suit','style','tuxedo','Dinner suit','a black-tie dinner suit with satin shawl lapels',4),
  ('suit','style','mandarin','Mandarin collar','a suit jacket with a mandarin collar and no lapels',5),
  ('suit','style','linen_summer','Unstructured summer suit','an unstructured, relaxed summer suit with patch pockets',6),
  ('suit','fabric','navy_wool','Navy wool','navy blue worsted wool',1),
  ('suit','fabric','charcoal_wool','Charcoal wool','charcoal grey worsted wool',2),
  ('suit','fabric','light_grey','Light grey','light grey wool',3),
  ('suit','fabric','black','Black','black wool',4),
  ('suit','fabric','beige_linen','Beige linen','beige linen',5),
  ('suit','fabric','brown_check','Brown check','brown and tan check wool',6);

insert into public.catalogue_items(category,item_type,code,name,description,rate_minor,low_minor,high_minor,factor,unit,source,source_read_on,sort_order) values
  ('kitchen','rate','install_per_unit','Installation per unit','Placeholder until Sehlahlana confirms installation rates',72000,null,null,null,'per_unit','Builders "Kitchen Select" assembly, installation and fitment, per unit','2026-12-22',1),
  ('kitchen','rate','install_spread','Installation upper allowance','Upper end of the installation band, for levelling, scribing and touch-ups',null,null,null,1.250,'factor','Fixit placeholder assumption','2026-12-22',2),
  ('kitchen','rate','supply_spread','Supply upper allowance','Upper end of the units band, for corner, tall and appliance units',null,null,null,1.200,'factor','Fixit placeholder assumption','2026-12-22',3),
  ('kitchen','rate','sink_allowance','Sink allowance','Drop-in sink to double-bowl sink unit',null,94400,436900,null,'fixed','Leroy Merlin sinks and sink units','2026-12-22',4),
  ('kitchen','rate','units_per_metre','Units per running metre','Used when the buyer does not give a unit count',null,null,null,2.667,'factor','About eight units for a 3m kitchen','2026-12-22',5);

-- Requests
create table public.design_requests (
  id uuid primary key default gen_random_uuid(),
  request_number bigint generated always as identity unique,
  category text not null check (category in ('kitchen','suit')),
  client_tenant_id uuid not null references public.tenants(id),
  created_by uuid not null references public.profiles(user_id),
  starting_point text check (starting_point in ('new_install','units_bought','repair')),
  title text not null,
  description text not null default '',
  area_label text not null default '',
  wall_length_m numeric(5,2) check (wall_length_m is null or wall_length_m between 0.5 and 30),
  unit_count integer check (unit_count is null or unit_count between 1 and 60),
  selections jsonb not null default '{}'::jsonb,
  measurements jsonb not null default '{}'::jsonb,
  photo_paths text[] not null default '{}',
  price_band jsonb,
  work_card jsonb,
  work_card_model text,
  status text not null default 'open' check (status in ('open','quoted','accepted','in_progress','completed','cancelled')),
  accepted_quote_id uuid references public.quotes(id),
  job_id uuid references public.jobs(id),
  privacy_ack_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index design_requests_client_idx on public.design_requests(client_tenant_id,updated_at desc);
create index design_requests_category_idx on public.design_requests(category,status,updated_at desc);

create table public.design_mockups (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.design_requests(id) on delete cascade,
  storage_path text not null,
  model text not null,
  quality text not null,
  size text not null,
  used_photo boolean not null default false,
  input_tokens integer,
  output_tokens integer,
  est_cost_usd numeric(8,4),
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now()
);
create index design_mockups_request_idx on public.design_mockups(request_id,created_at);
create index design_mockups_created_idx on public.design_mockups(created_at desc);

alter table public.quotes add column if not exists design_request_id uuid references public.design_requests(id);
create index if not exists quotes_design_request_idx on public.quotes(design_request_id) where design_request_id is not null;

-- Helpers
create or replace function public.design_discipline(p_category text) returns text language sql immutable set search_path=public as $$
  select case p_category when 'kitchen' then 'kitchen_installation' when 'suit' then 'tailoring' end
$$;

-- The caller's own artisan tenant when it is registered for the category's discipline.
create or replace function public.my_maker_tenant(p_category text) returns uuid language sql stable security definer set search_path=public as $$
  select t.id from public.tenants t
  join public.artisan_disciplines ad on ad.artisan_tenant_id=t.id
  join public.disciplines d on d.id=ad.discipline_id and d.code=public.design_discipline(p_category)
  where t.slug='artisan-'||replace(auth.uid()::text,'-','') and public.has_tenant_role(t.id,'user_artisan')
  limit 1
$$;

create or replace function public.can_view_design_request(p_request_id uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.design_requests r
    where r.id=p_request_id and (
      public.is_tenant_member(r.client_tenant_id)
      or (r.status in ('open','quoted') and public.my_maker_tenant(r.category) is not null)
      or exists(select 1 from public.quotes q where q.design_request_id=r.id and public.is_tenant_member(q.artisan_tenant_id))
    )
  )
$$;

-- Indicative kitchen price band, in cents, from catalogue rates. Rounded outward to R500.
create or replace function public.kitchen_price_band(p_starting_point text,p_tier text,p_wall_length numeric,p_unit_count integer) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare
  v_tier public.catalogue_items; v_install public.catalogue_items; v_sink public.catalogue_items;
  v_install_spread numeric; v_supply_spread numeric; v_upm numeric; v_units integer;
  v_supply_low bigint:=0; v_supply_high bigint:=0; v_install_low bigint; v_install_high bigint; v_read date;
  r500 constant bigint:=50000;
begin
  select * into v_install from public.catalogue_items where category='kitchen' and item_type='rate' and code='install_per_unit' and is_active;
  select * into v_sink from public.catalogue_items where category='kitchen' and item_type='rate' and code='sink_allowance' and is_active;
  select factor into v_install_spread from public.catalogue_items where category='kitchen' and item_type='rate' and code='install_spread';
  select factor into v_supply_spread from public.catalogue_items where category='kitchen' and item_type='rate' and code='supply_spread';
  select factor into v_upm from public.catalogue_items where category='kitchen' and item_type='rate' and code='units_per_metre';
  v_units:=coalesce(p_unit_count,greatest(1,ceil(coalesce(p_wall_length,3)*coalesce(v_upm,2.667))::integer));
  v_install_low:=floor(v_units*v_install.rate_minor/r500::numeric)*r500;
  v_install_high:=ceil(v_units*v_install.rate_minor*coalesce(v_install_spread,1.25)/r500::numeric)*r500;
  v_read:=v_install.source_read_on;
  if p_starting_point='new_install' then
    select * into v_tier from public.catalogue_items where category='kitchen' and item_type='tier' and code=p_tier and is_active;
    if v_tier.id is null or p_wall_length is null then raise exception 'INVALID_REQUEST'; end if;
    v_supply_low:=floor((v_tier.rate_minor*p_wall_length+v_sink.low_minor)/r500::numeric)*r500;
    v_supply_high:=ceil((v_tier.rate_minor*p_wall_length*coalesce(v_supply_spread,1.2)+v_sink.high_minor)/r500::numeric)*r500;
    v_read:=least(v_read,v_tier.source_read_on);
  end if;
  return jsonb_build_object(
    'currency','ZAR','units',v_units,'unitsEstimated',p_unit_count is null,
    'supplyLow',v_supply_low,'supplyHigh',v_supply_high,
    'installLow',v_install_low,'installHigh',v_install_high,
    'totalLow',v_supply_low+v_install_low,'totalHigh',v_supply_high+v_install_high,
    'pricesReadOn',v_read,
    'basis',jsonb_path_query_array(jsonb_build_array(
      case when p_starting_point='new_install' then jsonb_build_object('label',v_tier.name||' units and worktop','detail','R'||to_char(v_tier.rate_minor/100,'FM999G999')||' per metre x '||p_wall_length||'m, upper end +'||round((coalesce(v_supply_spread,1.2)-1)*100)||'%','source',v_tier.source) end,
      case when p_starting_point='new_install' then jsonb_build_object('label','Sink','detail','R'||to_char(v_sink.low_minor/100,'FM999G999')||' to '||'R'||to_char(v_sink.high_minor/100,'FM999G999'),'source',v_sink.source) end,
      jsonb_build_object('label',case when p_starting_point='repair' then 'Repair and touch-ups' else 'Installation' end,'detail','R'||to_char(v_install.rate_minor/100,'FM999G999')||' per unit x '||v_units||' units, upper end +'||round((coalesce(v_install_spread,1.25)-1)*100)||'%','source',v_install.source||' (placeholder until Sehlahlana confirms rates)')
    ),'$[*] ? (@ != null)')
  );
end $$;

-- Maker profile: a signed-in user registers their artisan tenant to quote in a category.
create or replace function public.set_design_maker_profile(p_trading_name text,p_categories text[],p_province text,p_city text) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_ctx jsonb; v_artisan uuid; v_cat text;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if length(trim(coalesce(p_trading_name,'')))<2 then raise exception 'INVALID_REQUEST'; end if;
  v_ctx:=public.ensure_marketplace_context(coalesce(auth.jwt()->'user_metadata'->>'full_name',split_part(auth.jwt()->>'email','@',1)));
  v_artisan:=(v_ctx->>'artisanTenantId')::uuid;
  update public.artisan_profiles set trading_name=left(trim(p_trading_name),120),profile_status='published',published_at=coalesce(published_at,now()),updated_at=now() where tenant_id=v_artisan;
  update public.tenants set name=left(trim(p_trading_name),120) where id=v_artisan;
  delete from public.artisan_disciplines ad using public.disciplines d where ad.artisan_tenant_id=v_artisan and d.id=ad.discipline_id and d.code in ('kitchen_installation','tailoring');
  foreach v_cat in array coalesce(p_categories,'{}') loop
    if v_cat not in ('kitchen','suit') then raise exception 'INVALID_REQUEST'; end if;
    insert into public.artisan_disciplines(artisan_tenant_id,discipline_id,is_primary) select v_artisan,d.id,false from public.disciplines d where d.code=public.design_discipline(v_cat) on conflict do nothing;
  end loop;
  if length(trim(coalesce(p_province,'')))>1 then
    delete from public.artisan_service_areas where artisan_tenant_id=v_artisan;
    insert into public.artisan_service_areas(artisan_tenant_id,country_code,province_region,municipality_city,public_label)
    values(v_artisan,'ZA',left(trim(p_province),60),left(trim(coalesce(p_city,'')),80),left(trim(concat_ws(', ',nullif(trim(p_city),''),trim(p_province))),140));
  end if;
  return jsonb_build_object('artisanTenantId',v_artisan);
end $$;

-- Create a request. Prices are computed here, never trusted from the browser.
create or replace function public.create_design_request(p_category text,p_starting_point text,p_title text,p_description text,p_area_label text,p_wall_length numeric,p_unit_count integer,p_selections jsonb,p_measurements jsonb,p_photo_paths text[],p_privacy_ack boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_ctx jsonb; v_client uuid; v_id uuid; v_band jsonb; v_key text; v_path text; v_clean jsonb:='{}'::jsonb; v_types text[];
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if p_category not in ('kitchen','suit') or coalesce(p_privacy_ack,false)=false or length(trim(coalesce(p_title,'')))<3 then raise exception 'INVALID_REQUEST'; end if;
  if coalesce(array_length(p_photo_paths,1),0)>4 then raise exception 'INVALID_REQUEST'; end if;
  foreach v_path in array coalesce(p_photo_paths,'{}') loop
    if split_part(v_path,'/',1)<>auth.uid()::text or v_path !~ '^[0-9a-f-]{36}/requests/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then raise exception 'INVALID_PHOTO_PATH'; end if;
  end loop;
  v_types:=case p_category when 'kitchen' then array['tier','door','worktop','handle'] else array['style','fabric'] end;
  foreach v_key in array v_types loop
    if p_selections ? v_key then
      if not exists(select 1 from public.catalogue_items where category=p_category and item_type=v_key and code=p_selections->>v_key and is_active) then raise exception 'INVALID_SELECTION'; end if;
      v_clean:=v_clean||jsonb_build_object(v_key,p_selections->>v_key);
    end if;
  end loop;
  if p_category='kitchen' then
    if p_starting_point not in ('new_install','units_bought','repair') then raise exception 'INVALID_REQUEST'; end if;
    if p_starting_point='new_install' and not (v_clean ? 'tier') then raise exception 'INVALID_SELECTION'; end if;
    if p_wall_length is null and p_unit_count is null then raise exception 'INVALID_REQUEST'; end if;
    v_band:=public.kitchen_price_band(p_starting_point,v_clean->>'tier',p_wall_length,p_unit_count);
  else
    if not (v_clean ? 'style' and v_clean ? 'fabric') then raise exception 'INVALID_SELECTION'; end if;
    if jsonb_typeof(coalesce(p_measurements,'{}'::jsonb))<>'object' then raise exception 'INVALID_REQUEST'; end if;
  end if;
  v_ctx:=public.ensure_marketplace_context(coalesce(auth.jwt()->'user_metadata'->>'full_name',split_part(auth.jwt()->>'email','@',1)));
  v_client:=(v_ctx->>'clientTenantId')::uuid;
  insert into public.design_requests(category,client_tenant_id,created_by,starting_point,title,description,area_label,wall_length_m,unit_count,selections,measurements,photo_paths,price_band,privacy_ack_at)
  values(p_category,v_client,auth.uid(),case when p_category='kitchen' then p_starting_point end,left(trim(p_title),140),left(trim(coalesce(p_description,'')),4000),left(trim(coalesce(p_area_label,'')),120),
    case when p_category='kitchen' then p_wall_length end,case when p_category='kitchen' then p_unit_count end,v_clean,
    case when p_category='suit' then coalesce(p_measurements,'{}'::jsonb) else '{}'::jsonb end,coalesce(p_photo_paths,'{}'),v_band,now())
  returning id into v_id;
  return jsonb_build_object('id',v_id,'priceBand',v_band);
end $$;

-- Data the server needs to call the AI for a request the caller owns.
create or replace function public.get_design_request_for_ai(p_request_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_r public.design_requests; v_hints jsonb;
begin
  select * into v_r from public.design_requests where id=p_request_id;
  if v_r.id is null or not public.is_tenant_member(v_r.client_tenant_id) then raise exception 'FORBIDDEN'; end if;
  select coalesce(jsonb_object_agg(c.item_type,jsonb_build_object('name',c.name,'hint',c.prompt_hint)),'{}'::jsonb) into v_hints
  from public.catalogue_items c where c.category=v_r.category and v_r.selections ? c.item_type and c.code=v_r.selections->>c.item_type;
  return jsonb_build_object('id',v_r.id,'category',v_r.category,'startingPoint',v_r.starting_point,'title',v_r.title,'description',v_r.description,
    'wallLengthM',v_r.wall_length_m,'unitCount',v_r.unit_count,'selections',v_hints,'measurements',v_r.measurements,'photoPaths',to_jsonb(v_r.photo_paths),
    'mockupCount',(select count(*) from public.design_mockups m where m.request_id=v_r.id));
end $$;

create or replace function public.save_design_work_card(p_request_id uuid,p_work_card jsonb,p_model text) returns void language plpgsql security definer set search_path=public as $$
begin
  update public.design_requests set work_card=p_work_card,work_card_model=left(p_model,80),updated_at=now()
  where id=p_request_id and public.is_tenant_member(client_tenant_id);
  if not found then raise exception 'FORBIDDEN'; end if;
end $$;

-- Spend guard for image generation. Limits hold until K sets a monthly cap.
create or replace function public.reserve_design_mockup(p_request_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_r public.design_requests;
begin
  select * into v_r from public.design_requests where id=p_request_id;
  if v_r.id is null or not public.is_tenant_member(v_r.client_tenant_id) then raise exception 'FORBIDDEN'; end if;
  if v_r.status not in ('open','quoted') then raise exception 'MOCKUP_CLOSED'; end if;
  if (select count(*) from public.design_mockups where request_id=p_request_id)>=2 then raise exception 'MOCKUP_LIMIT_REQUEST'; end if;
  if (select count(*) from public.design_mockups where created_by=auth.uid() and created_at>now()-interval '1 day')>=6 then raise exception 'MOCKUP_LIMIT_DAILY'; end if;
  if (select count(*) from public.design_mockups where created_at>now()-interval '1 day')>=60 then raise exception 'MOCKUP_LIMIT_PLATFORM'; end if;
  if (select coalesce(sum(est_cost_usd),0) from public.design_mockups where created_at>=date_trunc('month',now()))>=10 then raise exception 'MOCKUP_LIMIT_MONTHLY'; end if;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.record_design_mockup(p_request_id uuid,p_storage_path text,p_model text,p_quality text,p_size text,p_used_photo boolean,p_input_tokens integer,p_output_tokens integer,p_est_cost_usd numeric) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  if not exists(select 1 from public.design_requests r where r.id=p_request_id and public.is_tenant_member(r.client_tenant_id)) then raise exception 'FORBIDDEN'; end if;
  if split_part(p_storage_path,'/',1)<>auth.uid()::text then raise exception 'INVALID_PHOTO_PATH'; end if;
  insert into public.design_mockups(request_id,storage_path,model,quality,size,used_photo,input_tokens,output_tokens,est_cost_usd,created_by)
  values(p_request_id,p_storage_path,left(p_model,80),left(p_quality,20),left(p_size,20),p_used_photo,p_input_tokens,p_output_tokens,p_est_cost_usd,auth.uid()) returning id into v_id;
  update public.design_requests set updated_at=now() where id=p_request_id;
  return v_id;
end $$;

-- Maker quotes. One live quote per maker per request; a new one replaces the old.
create or replace function public.submit_design_quote(p_request_id uuid,p_line_items jsonb,p_vat_rate numeric,p_timeline text,p_guarantee text,p_payment_terms text,p_valid_until date,p_notes text) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_r public.design_requests; v_maker uuid; v_item jsonb; v_clean jsonb:='[]'::jsonb; v_subtotal bigint:=0; v_line bigint; v_vat bigint; v_quote uuid; v_qno text; v_n integer;
begin
  select * into v_r from public.design_requests where id=p_request_id for update;
  if v_r.id is null then raise exception 'FORBIDDEN'; end if;
  v_maker:=public.my_maker_tenant(v_r.category);
  if v_maker is null or v_r.status not in ('open','quoted') then raise exception 'FORBIDDEN'; end if;
  if jsonb_typeof(p_line_items)<>'array' or jsonb_array_length(p_line_items)=0 or jsonb_array_length(p_line_items)>30 or p_vat_rate<0 or p_vat_rate>0.15 then raise exception 'INVALID_QUOTE'; end if;
  for v_item in select * from jsonb_array_elements(p_line_items) loop
    if length(trim(coalesce(v_item->>'description','')))<2 or coalesce((v_item->>'quantity')::numeric,0)<=0 or coalesce((v_item->>'unitPriceMinor')::bigint,-1)<0 then raise exception 'INVALID_QUOTE'; end if;
    v_line:=round((v_item->>'quantity')::numeric*(v_item->>'unitPriceMinor')::bigint);
    v_subtotal:=v_subtotal+v_line;
    v_clean:=v_clean||jsonb_build_array(jsonb_build_object('description',left(trim(v_item->>'description'),200),'quantity',(v_item->>'quantity')::numeric,'unit',left(coalesce(v_item->>'unit','each'),20),'unitPriceMinor',(v_item->>'unitPriceMinor')::bigint,'lineTotalMinor',v_line));
  end loop;
  v_vat:=round(v_subtotal*p_vat_rate);
  update public.quotes set status='withdrawn' where design_request_id=p_request_id and artisan_tenant_id=v_maker and status='submitted';
  select count(*)+1 into v_n from public.quotes where design_request_id=p_request_id;
  v_qno:=case v_r.category when 'kitchen' then 'KQ-' else 'SQ-' end||lpad(v_r.request_number::text,5,'0')||'-'||v_n;
  insert into public.quotes(design_request_id,client_tenant_id,artisan_tenant_id,quote_number,status,currency_code,subtotal_minor,tax_minor,total_minor,valid_until,created_by)
  values(p_request_id,v_r.client_tenant_id,v_maker,v_qno,'submitted','ZAR',v_subtotal,v_vat,v_subtotal+v_vat,p_valid_until,auth.uid()) returning id into v_quote;
  insert into public.quote_details(quote_id,scope_summary,warranty_terms,timeline_text,payment_terms,line_items,assumptions)
  values(v_quote,left(coalesce(p_notes,''),2000),left(coalesce(p_guarantee,''),300),left(coalesce(p_timeline,''),300),left(coalesce(p_payment_terms,''),300),v_clean,'{}');
  update public.design_requests set status='quoted',updated_at=now() where id=p_request_id;
  return jsonb_build_object('quoteId',v_quote,'quoteNumber',v_qno,'totalMinor',v_subtotal+v_vat);
end $$;

-- Buyer accepts one quote: the others are declined and a job with milestones is created.
create or replace function public.accept_design_quote(p_quote_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_q public.quotes; v_r public.design_requests; v_job uuid; v_jobno text; v_titles text[]; v_i integer;
begin
  select * into v_q from public.quotes where id=p_quote_id for update;
  if v_q.id is null or v_q.design_request_id is null or v_q.status<>'submitted' or not public.has_tenant_role(v_q.client_tenant_id,'user_client') then raise exception 'FORBIDDEN'; end if;
  select * into v_r from public.design_requests where id=v_q.design_request_id for update;
  if v_r.status not in ('open','quoted') then raise exception 'FORBIDDEN'; end if;
  v_jobno:=case v_r.category when 'kitchen' then 'KIT-' else 'SUIT-' end||to_char(now(),'YYYY')||'-'||lpad(v_r.request_number::text,5,'0');
  insert into public.jobs(accepted_quote_id,client_tenant_id,artisan_tenant_id,job_number,title,scope_baseline,area_label,status,created_by)
  values(v_q.id,v_q.client_tenant_id,v_q.artisan_tenant_id,v_jobno,v_r.title,coalesce(nullif(v_r.description,''),v_r.title),coalesce(nullif(v_r.area_label,''),initcap(v_r.category)),'accepted',auth.uid()) returning id into v_job;
  update public.quotes set status='accepted' where id=v_q.id;
  update public.quotes set status='declined' where design_request_id=v_r.id and id<>v_q.id and status='submitted';
  v_titles:=case
    when v_r.category='suit' then array['Measurements confirmed','First fitting','Final fitting','Ready for collection']
    when v_r.starting_point='repair' then array['Site check and photos before work','Repairs and adjustments','Touch-ups and clean-up','Handover and sign-off']
    else array['Delivery and parts check','Carcasses assembled and levelled','Units fixed, worktop and sink fitted','Doors, handles and touch-ups','Handover and sign-off'] end;
  for v_i in 1..array_length(v_titles,1) loop
    insert into public.job_milestones(job_id,title,description,sequence_no,target_at)
    values(v_job,v_titles[v_i],'Add a photo of the finished stage for the buyer',v_i,now()+make_interval(days=>v_i*2));
  end loop;
  update public.design_requests set status='accepted',accepted_quote_id=v_q.id,job_id=v_job,updated_at=now() where id=v_r.id;
  return jsonb_build_object('jobId',v_job,'jobNumber',v_jobno);
end $$;

create or replace function public.complete_design_milestone(p_milestone_id uuid,p_note text,p_photo_path text) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_m public.job_milestones; v_job public.jobs; v_open integer;
begin
  select * into v_m from public.job_milestones where id=p_milestone_id for update;
  select * into v_job from public.jobs where id=v_m.job_id;
  if v_m.id is null or not public.has_tenant_role(v_job.artisan_tenant_id,'user_artisan') or not exists(select 1 from public.design_requests where job_id=v_job.id) then raise exception 'FORBIDDEN'; end if;
  if p_photo_path is not null and (split_part(p_photo_path,'/',1)<>auth.uid()::text or p_photo_path !~ '^[0-9a-f-]{36}/evidence/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$') then raise exception 'INVALID_PHOTO_PATH'; end if;
  update public.job_milestones set status='completed' where id=p_milestone_id;
  if coalesce(trim(p_note),'')<>'' or p_photo_path is not null then
    insert into public.job_evidence(job_id,milestone_id,evidence_type,description,storage_path,submitted_by)
    values(v_job.id,p_milestone_id,case when p_photo_path is null then 'note' else 'photo' end,left(coalesce(nullif(trim(p_note),''),'Milestone completed'),1000),p_photo_path,auth.uid());
  end if;
  select count(*) into v_open from public.job_milestones where job_id=v_job.id and status<>'completed';
  update public.jobs set status=case when v_open=0 then 'completed' else 'in_progress' end,updated_at=now() where id=v_job.id;
  update public.design_requests set status=case when v_open=0 then 'completed' else 'in_progress' end,updated_at=now() where job_id=v_job.id;
  return jsonb_build_object('openMilestones',v_open);
end $$;

create or replace function public.cancel_design_request(p_request_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  update public.design_requests set status='cancelled',updated_at=now() where id=p_request_id and status in ('open','quoted') and public.is_tenant_member(client_tenant_id);
  if not found then raise exception 'FORBIDDEN'; end if;
  update public.quotes set status='declined' where design_request_id=p_request_id and status='submitted';
end $$;

-- One call for the whole screen: buyer requests, maker queue and jobs for a category.
create or replace function public.get_design_workspace(p_category text) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_ctx jsonb; v_client uuid; v_artisan uuid; v_maker uuid; v_result jsonb;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if p_category not in ('kitchen','suit') then raise exception 'INVALID_REQUEST'; end if;
  v_ctx:=public.ensure_marketplace_context(coalesce(auth.jwt()->'user_metadata'->>'full_name',split_part(auth.jwt()->>'email','@',1)));
  v_client:=(v_ctx->>'clientTenantId')::uuid; v_artisan:=(v_ctx->>'artisanTenantId')::uuid;
  v_maker:=public.my_maker_tenant(p_category);
  with req as (
    select r.* from public.design_requests r
    where r.category=p_category and (
      r.client_tenant_id=v_client
      or (v_maker is not null and r.status in ('open','quoted'))
      or exists(select 1 from public.quotes q where q.design_request_id=r.id and q.artisan_tenant_id=v_artisan))
  )
  select jsonb_build_object(
    'category',p_category,
    'maker',jsonb_build_object(
      'tenantId',v_maker,
      'tradingName',(select trading_name from public.artisan_profiles where tenant_id=v_artisan),
      'categories',(select coalesce(jsonb_agg(case d.code when 'kitchen_installation' then 'kitchen' else 'suit' end),'[]'::jsonb) from public.artisan_disciplines ad join public.disciplines d on d.id=ad.discipline_id where ad.artisan_tenant_id=v_artisan and d.code in ('kitchen_installation','tailoring')),
      'area',(select public_label from public.artisan_service_areas where artisan_tenant_id=v_artisan limit 1)),
    'catalogue',(select coalesce(jsonb_agg(to_jsonb(c) order by c.item_type,c.sort_order),'[]'::jsonb) from public.catalogue_items c where c.category=p_category and c.is_active),
    'requests',(select coalesce(jsonb_agg(jsonb_build_object(
        'id',r.id,'requestNumber',r.request_number,'category',r.category,'startingPoint',r.starting_point,'title',r.title,'description',r.description,'areaLabel',r.area_label,
        'wallLengthM',r.wall_length_m,'unitCount',r.unit_count,'selections',r.selections,'measurements',case when r.client_tenant_id=v_client or exists(select 1 from public.quotes q where q.design_request_id=r.id and q.artisan_tenant_id=v_artisan and q.status='accepted') or v_maker is not null then r.measurements else '{}'::jsonb end,
        'photoPaths',to_jsonb(r.photo_paths),'priceBand',r.price_band,'workCard',r.work_card,'status',r.status,'jobId',r.job_id,'acceptedQuoteId',r.accepted_quote_id,
        'createdAt',r.created_at,'updatedAt',r.updated_at,'isMine',r.client_tenant_id=v_client,
        'buyerName',(select display_name from public.profiles p where p.user_id=r.created_by),
        'mockups',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'path',m.storage_path,'usedPhoto',m.used_photo,'createdAt',m.created_at) order by m.created_at),'[]'::jsonb) from public.design_mockups m where m.request_id=r.id),
        'quotes',(select coalesce(jsonb_agg(jsonb_build_object(
            'id',q.id,'quoteNumber',q.quote_number,'status',q.status,'subtotalMinor',q.subtotal_minor,'vatMinor',q.tax_minor,'totalMinor',q.total_minor,'validUntil',q.valid_until,'createdAt',q.created_at,
            'isMine',q.artisan_tenant_id=v_artisan,
            'makerName',(select ap.trading_name from public.artisan_profiles ap where ap.tenant_id=q.artisan_tenant_id),
            'makerArea',(select sa.public_label from public.artisan_service_areas sa where sa.artisan_tenant_id=q.artisan_tenant_id limit 1),
            'lineItems',d.line_items,'timeline',d.timeline_text,'guarantee',d.warranty_terms,'paymentTerms',d.payment_terms,'notes',d.scope_summary) order by q.total_minor),'[]'::jsonb)
          from public.quotes q left join public.quote_details d on d.quote_id=q.id
          where q.design_request_id=r.id and q.status<>'withdrawn' and (r.client_tenant_id=v_client or q.artisan_tenant_id=v_artisan)),
        'job',(select jsonb_build_object('id',j.id,'jobNumber',j.job_number,'status',j.status,'isMaker',j.artisan_tenant_id=v_artisan,
            'makerName',(select ap.trading_name from public.artisan_profiles ap where ap.tenant_id=j.artisan_tenant_id),
            'milestones',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'title',m.title,'description',m.description,'status',m.status,'sequence',m.sequence_no,'targetAt',m.target_at,
                'evidence',(select coalesce(jsonb_agg(jsonb_build_object('description',e.description,'path',e.storage_path,'createdAt',e.created_at) order by e.created_at),'[]'::jsonb) from public.job_evidence e where e.milestone_id=m.id)) order by m.sequence_no),'[]'::jsonb) from public.job_milestones m where m.job_id=j.id))
          from public.jobs j where j.id=r.job_id and (j.client_tenant_id=v_client or j.artisan_tenant_id=v_artisan))
      ) order by r.updated_at desc),'[]'::jsonb) from req r)
  ) into v_result;
  return v_result;
end $$;

-- Row-level security: reads go through the functions above; direct selects follow the same rules.
alter table public.catalogue_items enable row level security;
alter table public.design_requests enable row level security;
alter table public.design_mockups enable row level security;
create policy "catalogue readable" on public.catalogue_items for select to authenticated using (is_active);
create policy "design request participants" on public.design_requests for select using (public.can_view_design_request(id));
create policy "design mockup participants" on public.design_mockups for select using (public.can_view_design_request(request_id));
grant select on public.catalogue_items,public.design_requests,public.design_mockups to authenticated;

revoke execute on function public.kitchen_price_band(text,text,numeric,integer),public.my_maker_tenant(text),public.can_view_design_request(uuid) from public, anon;
revoke execute on function public.set_design_maker_profile(text,text[],text,text),public.create_design_request(text,text,text,text,text,numeric,integer,jsonb,jsonb,text[],boolean),public.get_design_request_for_ai(uuid),public.save_design_work_card(uuid,jsonb,text),public.reserve_design_mockup(uuid),public.record_design_mockup(uuid,text,text,text,text,boolean,integer,integer,numeric),public.submit_design_quote(uuid,jsonb,numeric,text,text,text,date,text),public.accept_design_quote(uuid),public.complete_design_milestone(uuid,text,text),public.cancel_design_request(uuid),public.get_design_workspace(text) from public, anon;
grant execute on function public.kitchen_price_band(text,text,numeric,integer),public.my_maker_tenant(text),public.can_view_design_request(uuid),public.set_design_maker_profile(text,text[],text,text),public.create_design_request(text,text,text,text,text,numeric,integer,jsonb,jsonb,text[],boolean),public.get_design_request_for_ai(uuid),public.save_design_work_card(uuid,jsonb,text),public.reserve_design_mockup(uuid),public.record_design_mockup(uuid,text,text,text,text,boolean,integer,integer,numeric),public.submit_design_quote(uuid,jsonb,numeric,text,text,text,date,text),public.accept_design_quote(uuid),public.complete_design_milestone(uuid,text,text),public.cancel_design_request(uuid),public.get_design_workspace(text) to authenticated;

-- Private storage for request photos, mockups and job evidence. Files live under the uploader's user id.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('design-media','design-media',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;

create or replace function public.can_view_design_object(p_name text) returns boolean language sql stable security definer set search_path=public as $$
  select split_part(p_name,'/',1)=auth.uid()::text
    or exists(select 1 from public.design_requests r where p_name=any(r.photo_paths) and public.can_view_design_request(r.id))
    or exists(select 1 from public.design_mockups m where m.storage_path=p_name and public.can_view_design_request(m.request_id))
    or exists(select 1 from public.job_evidence e join public.jobs j on j.id=e.job_id where e.storage_path=p_name and (public.is_tenant_member(j.client_tenant_id) or public.is_tenant_member(j.artisan_tenant_id)))
$$;
revoke execute on function public.can_view_design_object(text) from public, anon;
grant execute on function public.can_view_design_object(text) to authenticated;

create policy "design media upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id='design-media' and split_part(name,'/',1)=auth.uid()::text);
create policy "design media read participants" on storage.objects for select to authenticated
  using (bucket_id='design-media' and public.can_view_design_object(name));
