-- The shared department for tools, consumables and workshop kit is called
-- "Other" now, which reads better next to "All" in the department filters.
update public.departments set name = 'Other' where name = 'Team-wide';
