create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
  v_now timestamptz := clock_timestamp();
begin
  if p_key is null or length(p_key) < 1 or length(p_key) > 256 then
    raise exception 'Invalid rate limit key';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'Invalid rate limit';
  end if;

  if p_window_seconds is null
     or p_window_seconds < 1
     or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit window';
  end if;

  insert into public.rate_limits as rl (key, count, window_start)
  values (p_key, 1, v_now)
  on conflict (key) do update
  set
    count = case
      when rl.window_start <= v_now - make_interval(secs => p_window_seconds)
      then 1
      else rl.count + 1
    end,
    window_start = case
      when rl.window_start <= v_now - make_interval(secs => p_window_seconds)
      then v_now
      else rl.window_start
    end
  returning count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer)
from public, anon, authenticated;

grant execute on function public.check_rate_limit(text, integer, integer)
to service_role;
