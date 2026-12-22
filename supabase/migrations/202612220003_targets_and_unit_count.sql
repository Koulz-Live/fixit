-- Align the app with the revised Measured Markets documents (22 Dec 2026).
-- 1. Local value targets: 35, 50, 65, 75 and 80% for Years 1 to 5 (sample impact page).
-- 2. Units per running metre: the Essential layout is 4 base + 3 wall units = 7 units on a 3m
--    straight run with a 600 mm appliance gap, so 7/3 units per metre (was about 8 per 3m).
--    Installation stays at the R720 per unit placeholder until Sehlahlana confirms rates.

update public.impact_sample_figures as f
   set label = v.new_label, value = v.new_value, sort_order = v.new_sort, note = v.new_note
  from (values
    ('Year 1 (import-led)','Today (import-led)',12,1,'Sample: share of installed unit value made in South Africa'),
    ('Year 2 target','Year 1',35,2,'Five-year business plan local value target'),
    ('Year 3 target','Year 2',50,3,'Five-year business plan local value target'),
    ('Year 4 target','Year 3',65,4,'Five-year business plan local value target'),
    ('Year 5 target','Year 4',75,5,'Five-year business plan local value target')
  ) as v(old_label,new_label,new_value,new_sort,new_note)
 where f.metric = 'local_content' and f.label = v.old_label;

insert into public.impact_sample_figures(metric,series,label,value,unit,secondary_value,sort_order,note)
select 'local_content','target','Year 5',80,'percent',null,6,'Five-year business plan local value target'
 where not exists (select 1 from public.impact_sample_figures where metric = 'local_content' and label = 'Year 5');

update public.catalogue_items
   set factor = 2.333,
       description = 'Used when the buyer does not give a unit count',
       source = 'Essential layout: 4 base and 3 wall units on a 3m run with a 600 mm appliance gap'
 where category = 'kitchen' and item_type = 'rate' and code = 'units_per_metre';
