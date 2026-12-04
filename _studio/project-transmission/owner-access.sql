-- Applied separately as owner_access_check. No public registration trigger was applied.
create function public.takecut_owner_access() returns boolean
language sql stable security invoker set search_path='' as
$$select takecut_private.is_owner()$$;
revoke all on function public.takecut_owner_access() from public,anon;
grant execute on function public.takecut_owner_access() to authenticated;

-- Owner enrollment was performed after confirming the existing verified Auth user.
-- No credentials are stored here. A replacement owner needs a deliberate review.
