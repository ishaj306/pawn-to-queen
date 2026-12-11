-- ============================================================
-- Pawn to Queen — Lock down get_user_daily_aggregates
--
-- 0004 created get_user_daily_aggregates() as SECURITY DEFINER and
-- granted EXECUTE to service_role. But Postgres grants EXECUTE on new
-- functions to PUBLIC by default, and Supabase's default privileges
-- also grant it to anon + authenticated. Because the function runs as
-- its owner (bypassing RLS) and trusts the p_user_id argument, anyone
-- holding the public anon key could call
--   POST /rest/v1/rpc/get_user_daily_aggregates
-- with another user's Clerk id and read their daily activity counts
-- and ratings.
--
-- The app only calls this through the service-role admin client, so
-- revoking from every other role changes no app behaviour.
--
-- Non-destructive and idempotent. Apply AFTER 0001..0007.
-- ============================================================

revoke execute on function public.get_user_daily_aggregates(text, date, date) from public;
revoke execute on function public.get_user_daily_aggregates(text, date, date) from anon;
revoke execute on function public.get_user_daily_aggregates(text, date, date) from authenticated;
grant  execute on function public.get_user_daily_aggregates(text, date, date) to service_role;

-- Verify (should return only service_role / postgres):
--   select grantee, privilege_type
--   from   information_schema.routine_privileges
--   where  routine_schema = 'public'
--     and  routine_name   = 'get_user_daily_aggregates';
