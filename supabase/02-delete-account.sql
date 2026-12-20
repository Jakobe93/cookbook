-- Lets a signed-in person delete their own account from the app (Settings › Account ›
-- Delete account), which Google Play requires. It can only ever delete the account of
-- whoever calls it. Their profile row goes with it (on delete cascade).

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
