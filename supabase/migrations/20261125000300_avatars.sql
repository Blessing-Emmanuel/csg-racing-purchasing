-- =============================================================================
-- Profile pictures.
--
-- Everyone gets an initials avatar by default. Its colour comes from
-- avatar_colour_slot: a unique number per member that the app turns into a
-- hue (see src/lib/avatar.ts), so no two people share a colour.
--
-- Members can upload their own photo. Files go in the private "avatars"
-- bucket under <member id>/..., and are read through signed URLs like the
-- other app files.
-- =============================================================================

create sequence public.avatar_colour_slot_seq;

alter table public.members
  add column avatar_colour_slot integer unique default nextval('public.avatar_colour_slot_seq'),
  add column avatar_path text;

alter sequence public.avatar_colour_slot_seq owned by public.members.avatar_colour_slot;

-- Give existing members a slot, oldest first.
update public.members m set avatar_colour_slot = s.slot
  from (select id, row_number() over (order by created_at, id) as slot from public.members) s
 where m.id = s.id;
select setval('public.avatar_colour_slot_seq', coalesce((select max(avatar_colour_slot) from public.members), 0) + 1, false);

alter table public.members alter column avatar_colour_slot set not null;

-- Storage: one folder per member. Everyone signed in can see avatars; you can
-- only add or remove files in your own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "members read avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.is_member());

create policy "members upload own avatar" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars' and public.is_member()
    and (storage.foldername(name))[1] = public.current_member_id()::text
  );

create policy "members remove own avatar" on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = public.current_member_id()::text
  );

-- Sets (or, with null, clears) the caller's photo. The file must be in their
-- own folder. The change is written to the audit log by the members trigger.
create function public.set_my_avatar(p_path text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.current_member_id();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_path is not null and p_path not like v_me::text || '/%' then
    raise exception 'That picture belongs to someone else' using errcode = '42501';
  end if;
  update public.members set avatar_path = p_path where id = v_me;
end;
$$;

revoke all on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;
