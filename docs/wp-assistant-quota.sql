create table public.wp_tool_ai_quota (
  user_id uuid primary key,
  window_start timestamptz not null,
  requests integer not null check (requests >= 0)
);
alter table public.wp_tool_ai_quota enable row level security;
revoke all on table public.wp_tool_ai_quota from public, anon, authenticated;
grant select, insert, update on table public.wp_tool_ai_quota to service_role;
create function public.wp_tool_ai_allow(p_uid uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare allowed boolean;
begin
  if p_uid is null then return false; end if;
  insert into public.wp_tool_ai_quota as q (user_id, window_start, requests)
  values (p_uid, date_trunc('hour', now()), 1)
  on conflict (user_id) do update set
    requests = case when q.window_start < excluded.window_start then 1 else q.requests + 1 end,
    window_start = excluded.window_start
  where q.window_start < excluded.window_start or q.requests < 20
  returning true into allowed;
  return coalesce(allowed,false);
end; $$;
revoke all on function public.wp_tool_ai_allow(uuid) from public, anon, authenticated;
grant execute on function public.wp_tool_ai_allow(uuid) to service_role;
grant usage on schema public to service_role;
