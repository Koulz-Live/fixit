-- Localisation impact page: one row per calendar month of real records, for year, quarter and month views.
-- Read only. It adds no table and changes no record. The page works out shares and totals from these rows.
--
-- What Fixit records today: finished jobs, units fitted, accepted prices, the installer's province, artisans
-- who published a profile, and verified trade evidence.
-- What it does not record yet: where units were made, supplier size and ownership, work-days and trainees.
-- Those are reported as not recorded, never as zero. impact_sample_figures and get_impact_overview() stay
-- in place but the page no longer reads them; sample figures now live in demo mode only.
--
-- A job's month is the month its status became completed (jobs.updated_at), in South African time.
create or replace function public.get_impact_facts() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if not (public.has_platform_permission('audit.read') or public.has_platform_permission('platform.configure') or public.has_platform_permission('portfolio.read')) then
    raise exception 'FORBIDDEN';
  end if;
  return (
    with finished as (
      select to_char(j.updated_at at time zone 'Africa/Johannesburg','YYYY-MM') as month,
        case when r.category='suit' then 'other' when r.id is not null and r.starting_point<>'repair' then 'installation' else 'repair' end as kind,
        coalesce(r.unit_count,(r.price_band->>'units')::int,0) as units, coalesce(q.subtotal_minor,0) as value,
        coalesce((select a.province_region from public.artisan_service_areas a where a.artisan_tenant_id=j.artisan_tenant_id order by a.id limit 1),'Province not recorded') as province
      from public.jobs j
      left join public.design_requests r on r.job_id=j.id
      left join public.quotes q on q.id=j.accepted_quote_id
      where j.status='completed'
    ), joined as (
      select to_char(coalesce(p.published_at,p.created_at) at time zone 'Africa/Johannesburg','YYYY-MM') as month, count(*) as n
      from public.artisan_profiles p where p.profile_status='published' group by 1
    ), checked as (
      select to_char(first_at at time zone 'Africa/Johannesburg','YYYY-MM') as month, count(*) as n
      from (select v.artisan_tenant_id, min(coalesce(v.reviewed_at,v.created_at)) as first_at from public.artisan_verification_records v
            where v.status='verified' and v.verification_type ilike '%trade%' group by 1) x group by 1
    ), jobs_by_month as (
      select month, count(*) filter (where kind='installation') as installations, count(*) filter (where kind='repair') as repairs, count(*) filter (where kind='other') as other_jobs,
        coalesce(sum(units) filter (where kind='installation'),0) as units, sum(value) as value
      from finished group by month
    ), provinces as (
      select month, jsonb_object_agg(province,value) as spend from (select month,province,sum(value) as value from finished group by 1,2) x group by month
    ), months as (
      select month from jobs_by_month union select month from joined union select month from checked
    )
    select jsonb_build_object(
      'isSample',false,
      'today',to_char(now() at time zone 'Africa/Johannesburg','YYYY-MM-DD'),
      'recorded',jsonb_build_object('origin',false,'supplier',false,'workDays',false,'trainees',false),
      'months',coalesce((select jsonb_agg(jsonb_build_object(
        'month',m.month,'installations',coalesce(f.installations,0),'repairs',coalesce(f.repairs,0),'otherJobs',coalesce(f.other_jobs,0),
        'units',jsonb_build_object('local',0,'assembled',0,'imported',0,'unrecorded',coalesce(f.units,0)),
        'unitValue',jsonb_build_object('local',0,'assembled',0,'imported',0),'localUnitValue',0,
        'customerValue',coalesce(f.value,0),'materials',0,'artisanPay',coalesce(f.value,0),
        'spendByProvince',coalesce(p.spend,'{}'::jsonb),'spendOverseas',0,'spendEme',0,'spendQse',0,'spendLarge',0,'spendBlackOwned',0,
        'workDays',0,'people',0,'artisansJoined',coalesce(a.n,0),'artisansVerified',coalesce(c.n,0),'traineesStarted',0,'traineesPassed',0) order by m.month)
        from months m left join jobs_by_month f using(month) left join provinces p using(month) left join joined a using(month) left join checked c using(month)),'[]'::jsonb))
  );
end $$;
revoke all on function public.get_impact_facts() from public, anon;
grant execute on function public.get_impact_facts() to authenticated;
