-- Installation is a fixed R5,000 for a whole kitchen, for now (K, 24 December 2026).
-- It replaces R720 per cupboard unit in the rough price for new kitchens and for units the buyer already has.
--   * The amount is the same for every wall length and unit count.
--   * It is a fixed amount, so the +25% upper allowance no longer applies to it.
--   * Repairs are not installations: they stay at R720 per unit with the +25% allowance.
-- To change the rate later, update rate_minor on the install_per_kitchen row. The page and the quote form read it from there.
-- Requests already sent keep the rough price they were given.

insert into public.catalogue_items(category,item_type,code,name,description,rate_minor,unit,source,source_read_on,sort_order)
values('kitchen','rate','install_per_kitchen','Installation, whole kitchen','Fixed for now, whatever the size of the kitchen',500000,'fixed','Set by BetaX on 24 December 2026','2026-12-24',0)
on conflict(category,item_type,code) do update set rate_minor=excluded.rate_minor,description=excluded.description,source=excluded.source,source_read_on=excluded.source_read_on,is_active=true;

create or replace function public.kitchen_price_band(p_starting_point text,p_tier text,p_wall_length numeric,p_unit_count integer) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare
  v_tier public.catalogue_items; v_install public.catalogue_items; v_kitchen public.catalogue_items; v_sink public.catalogue_items;
  v_install_spread numeric; v_supply_spread numeric; v_upm numeric; v_units integer;
  v_supply_low bigint:=0; v_supply_high bigint:=0; v_install_low bigint; v_install_high bigint; v_read date;
  r500 constant bigint:=50000;
begin
  select * into v_install from public.catalogue_items where category='kitchen' and item_type='rate' and code='install_per_unit' and is_active;
  select * into v_kitchen from public.catalogue_items where category='kitchen' and item_type='rate' and code='install_per_kitchen' and is_active;
  select * into v_sink from public.catalogue_items where category='kitchen' and item_type='rate' and code='sink_allowance' and is_active;
  select factor into v_install_spread from public.catalogue_items where category='kitchen' and item_type='rate' and code='install_spread';
  select factor into v_supply_spread from public.catalogue_items where category='kitchen' and item_type='rate' and code='supply_spread';
  select factor into v_upm from public.catalogue_items where category='kitchen' and item_type='rate' and code='units_per_metre';
  v_units:=coalesce(p_unit_count,greatest(1,ceil(coalesce(p_wall_length,3)*coalesce(v_upm,2.667))::integer));
  v_install_low:=floor(v_units*v_install.rate_minor/r500::numeric)*r500;
  v_install_high:=ceil(v_units*v_install.rate_minor*coalesce(v_install_spread,1.25)/r500::numeric)*r500;
  -- Installing a kitchen is one fixed amount, whatever its length. Repairs stay priced per unit.
  if p_starting_point<>'repair' and v_kitchen.id is not null then
    v_install_low:=v_kitchen.rate_minor; v_install_high:=v_kitchen.rate_minor;
  end if;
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
      case when p_starting_point<>'repair' and v_kitchen.id is not null
        then jsonb_build_object('label','Installation','detail','R'||to_char(v_kitchen.rate_minor/100,'FM999G999')||' for the whole kitchen, a fixed rate for now','source',v_kitchen.source)
        else jsonb_build_object('label',case when p_starting_point='repair' then 'Repair and touch-ups' else 'Installation' end,'detail','R'||to_char(v_install.rate_minor/100,'FM999G999')||' per unit x '||v_units||' units, upper end +'||round((coalesce(v_install_spread,1.25)-1)*100)||'%','source',v_install.source||' (placeholder until Sehlahlana confirms rates)') end
    ),'$[*] ? (@ != null)')
  );
end $$;
