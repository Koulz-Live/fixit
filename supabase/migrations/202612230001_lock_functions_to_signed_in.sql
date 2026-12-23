-- Lock database functions to signed-in users before the production site opens publicly.
-- Every function in the public schema that the anon role (no sign-in) could still execute
-- loses that right, and the implicit PUBLIC grant is removed. Signed-in users (authenticated)
-- and the service role keep execute rights, so the app behaves the same once a person signs in.
-- All app and API calls already run as a signed-in user (api/_supabase.ts requireIdentity).
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and has_function_privilege('anon', p.oid, 'execute')
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;

-- New functions created later in this schema no longer get anon or PUBLIC execute by default.
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;
