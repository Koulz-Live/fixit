-- Super admin: localisation and industrialisation impact view for the 29 Dec 2026 demo.
-- Every figure here is SAMPLE data for illustration. Real figures need the new fields listed in the
-- build plan (origin and local content per catalogue unit, supplier size and ownership, work-days per job).
create table public.impact_sample_figures (
  id uuid primary key default gen_random_uuid(),
  metric text not null check (metric in ('local_content','units_by_origin','spend_by_province','spend_by_supplier','artisans','work_supported')),
  series text not null check (series in ('sample','target','reference')),
  label text not null,
  value numeric not null,
  unit text not null check (unit in ('percent','count','zar_minor','days','people')),
  secondary_value numeric,
  sort_order integer not null default 0,
  is_sample boolean not null default true,
  note text not null default ''
);

insert into public.impact_sample_figures(metric,series,label,value,unit,secondary_value,sort_order,note) values
  ('local_content','sample','Year 1 (import-led)',12,'percent',null,1,'Sample: share of installed unit value made in South Africa'),
  ('local_content','target','Year 2 target',35,'percent',null,2,'Business plan v3 local value target'),
  ('local_content','target','Year 3 target',50,'percent',null,3,'Business plan v3 local value target'),
  ('local_content','target','Year 4 target',70,'percent',null,4,'Business plan v3 local value target'),
  ('local_content','target','Year 5 target',70,'percent',null,5,'Business plan v3 local value target'),
  ('units_by_origin','sample','Imported',84,'count',26400000,1,'Count of units, with rand value'),
  ('units_by_origin','sample','Assembled locally from imported parts',24,'count',8640000,2,'Count of units, with rand value'),
  ('units_by_origin','sample','Made locally',12,'count',4440000,3,'Count of units, with rand value'),
  ('spend_by_province','sample','Gauteng',41200000,'zar_minor',null,1,'Rand paid to South African installers and suppliers'),
  ('spend_by_province','sample','Western Cape',9600000,'zar_minor',null,2,''),
  ('spend_by_province','sample','KwaZulu-Natal',7400000,'zar_minor',null,3,''),
  ('spend_by_province','sample','Eastern Cape',1800000,'zar_minor',null,4,''),
  ('spend_by_province','sample','Share of platform spend paid to South African businesses',41,'percent',null,5,''),
  ('spend_by_province','reference','Medium Term Strategic Framework local procurement target',75,'percent',null,6,'IPAP 2016/17 to 2018/19, p40'),
  ('spend_by_supplier','sample','EMEs (turnover up to R10m)',58,'percent',null,1,'Share of spend'),
  ('spend_by_supplier','sample','QSEs (R10m to R50m)',17,'percent',null,2,'Share of spend'),
  ('spend_by_supplier','sample','Larger businesses',25,'percent',null,3,'Share of spend'),
  ('spend_by_supplier','sample','At least 51% black-owned',64,'percent',null,4,'Share of spend'),
  ('artisans','sample','Installers onboarded',24,'count',null,1,''),
  ('artisans','sample','Trade qualification verified',11,'count',null,2,''),
  ('artisans','sample','Trainees on jobs',6,'count',null,3,''),
  ('artisans','sample','Trainees who passed a trade test',2,'count',null,4,''),
  ('work_supported','sample','Jobs completed',42,'count',null,1,''),
  ('work_supported','sample','Installer work-days on jobs',186,'days',null,2,''),
  ('work_supported','sample','Average people on a job',2.3,'people',null,3,'An estimate of work supported, not a formal job count');

alter table public.impact_sample_figures enable row level security;
create policy "impact readers" on public.impact_sample_figures for select to authenticated
  using (public.has_platform_permission('audit.read') or public.has_platform_permission('platform.configure') or public.has_platform_permission('portfolio.read'));
grant select on public.impact_sample_figures to authenticated;

create or replace function public.get_impact_overview() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not (public.has_platform_permission('audit.read') or public.has_platform_permission('platform.configure') or public.has_platform_permission('portfolio.read')) then
    raise exception 'FORBIDDEN';
  end if;
  return jsonb_build_object(
    'isSample', true,
    'figures', (select coalesce(jsonb_object_agg(metric, rows), '{}'::jsonb) from (
      select metric, jsonb_agg(jsonb_build_object('series',series,'label',label,'value',value,'unit',unit,'secondaryValue',secondary_value,'note',note,'isSample',is_sample) order by sort_order) rows
      from public.impact_sample_figures group by metric) grouped)
  );
end $$;
revoke execute on function public.get_impact_overview() from public, anon;
grant execute on function public.get_impact_overview() to authenticated;
