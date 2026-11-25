-- Department order everywhere in the app: Mechanical, Powertrain, Electrical,
-- Operations, then Other.
update public.departments set sort_order = 10 where name = 'Mechanical';
update public.departments set sort_order = 20 where name = 'Powertrain';
update public.departments set sort_order = 30 where name = 'Electrical';
update public.departments set sort_order = 40 where name = 'Operations';
update public.departments set sort_order = 50 where name = 'Other';
