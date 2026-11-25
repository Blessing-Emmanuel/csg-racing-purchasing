-- Light is the default appearance. People can still pick Dark or
-- "Match my device" in Settings.
alter table public.members alter column theme set default 'light';

-- Nobody has picked a theme yet (the app isn't live), so move everyone who
-- has the old default onto the new one.
update public.members set theme = 'light' where theme = 'system';
