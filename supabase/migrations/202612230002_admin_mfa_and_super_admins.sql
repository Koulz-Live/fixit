-- Admin portal: require a second sign-in step (authenticator app, Supabase Auth MFA) for every
-- platform-admin power, and make the two BetaX addresses super admins.
--
-- How enforcement works: every admin check in the database goes through current_platform_role()
-- and has_platform_permission() (RLS policies on admin tables, get_admin_portal, change_platform_role
-- and the other admin functions). Both now also require the session to be at assurance level aal2,
-- which Supabase sets only after the person enters a code from their authenticator app.
-- A session without that step keeps its normal Fixit access but has no admin power.
--
-- Why this can't lock anyone out:
--   * Setting up and using an authenticator app goes through Supabase Auth itself, not through
--     these admin checks, so an admin can always enrol from the app at aal1.
--   * The assignment row stays readable to its own user at aal1 (policy unchanged), so the app
--     still knows to ask an admin for the code.
--   * A lost phone is fixed by the project owner removing the factor in the Supabase dashboard
--     (Authentication > Users), after which the admin enrols again. A second super admin is added
--     below as a further fallback.

create or replace function public.session_has_mfa() returns boolean
language sql stable set search_path=public as $$
  select coalesce(auth.jwt()->>'aal','') = 'aal2'
$$;

create or replace function public.current_platform_role() returns public.platform_admin_role
language sql stable security definer set search_path=public as $$
  select role from public.platform_admin_assignments
  where user_id=auth.uid() and status='active' and revoked_at is null and (expires_at is null or expires_at>now())
    and public.session_has_mfa()
$$;

create or replace function public.has_platform_permission(p_permission text) returns boolean
language sql stable security definer set search_path=public as $$
  select public.session_has_mfa() and exists(
    select 1 from public.platform_admin_assignments a
    join public.role_permissions p on p.role=a.role
    where a.user_id=auth.uid() and a.status='active' and a.revoked_at is null
      and (a.expires_at is null or a.expires_at>now()) and p.permission=p_permission
  )
$$;

-- Admin invitations by email, claimed the first time that person's Fixit profile is created.
-- Only addresses the person has proved they own count: a confirmed email sign-up, or Google
-- (which verifies the address). Other providers can carry an unverified email, so they don't claim.
create table if not exists public.platform_admin_invites (
  email text primary key check (email = lower(email)),
  role public.platform_admin_role not null,
  invited_by uuid references public.profiles(user_id),
  reason text not null default 'Invited by email',
  created_at timestamptz not null default now(),
  claimed_by uuid references public.profiles(user_id),
  claimed_at timestamptz
);
alter table public.platform_admin_invites enable row level security;
-- No policies: only the functions below read or change invites.

create or replace function public.claim_platform_admin_invite(p_user_id uuid) returns void
language plpgsql security definer set search_path=public, auth as $$
declare v_invite public.platform_admin_invites; v_email text;
begin
  select lower(u.email) into v_email from auth.users u
  where u.id = p_user_id and u.email_confirmed_at is not null
    and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider in ('email','google')
                and lower(coalesce(i.identity_data->>'email', u.email)) = lower(u.email));
  if v_email is null then return; end if;
  select * into v_invite from public.platform_admin_invites where email = v_email and claimed_at is null for update;
  if not found then return; end if;
  insert into public.platform_admin_assignments(user_id, role, granted_by, reason)
  values (p_user_id, v_invite.role, coalesce(v_invite.invited_by, p_user_id), v_invite.reason)
  on conflict (user_id) do update set role=excluded.role, status='active', granted_by=excluded.granted_by,
    granted_at=now(), expires_at=null, revoked_at=null, reason=excluded.reason;
  update public.platform_admin_invites set claimed_by = p_user_id, claimed_at = now() where email = v_email;
end $$;
revoke execute on function public.claim_platform_admin_invite(uuid) from public, anon, authenticated;

create or replace function public.claim_platform_admin_invite_on_profile() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  perform public.claim_platform_admin_invite(new.user_id);
  return new;
end $$;
revoke execute on function public.claim_platform_admin_invite_on_profile() from public, anon, authenticated;

drop trigger if exists claim_platform_admin_invite on public.profiles;
create trigger claim_platform_admin_invite after insert on public.profiles
for each row execute function public.claim_platform_admin_invite_on_profile();

-- The two BetaX super admins.
insert into public.platform_admin_invites(email, role, invited_by, reason)
select v.email, 'super_admin', (select p.user_id from public.profiles p where lower(p.email) = 'mncubekhulekani@gmail.com' limit 1), 'BetaX super admin'
from (values ('mncubekhulekani@gmail.com'), ('khulekani@betax.co.za')) v(email)
on conflict (email) do nothing;

-- Claim now for anyone who already has a profile (khulekani@betax.co.za claims on first sign-up).
select public.claim_platform_admin_invite(p.user_id)
from public.profiles p where lower(p.email) in ('mncubekhulekani@gmail.com','khulekani@betax.co.za');

revoke execute on function public.session_has_mfa() from public, anon;
grant execute on function public.session_has_mfa() to authenticated, service_role;
