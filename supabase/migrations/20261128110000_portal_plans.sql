-- Wellness Success Plan. Run in the Supabase SQL editor after the portal migration.
-- Re-runnable. Does not change existing tables or intake functions.
-- The browser uses the publishable key. Row security decides every read.

create table if not exists public.portal_plans (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.portal_editions (id) on delete cascade,
  title text not null default 'Wellness Success Plan',
  body text not null default '',
  link_url text,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint portal_plans_status check (status in ('draft', 'approved', 'rejected')),
  constraint portal_plans_title_len check (char_length(title) between 1 and 160),
  constraint portal_plans_body_len check (char_length(body) <= 20000),
  constraint portal_plans_link check (
    link_url is null
    or (link_url ~ '^https://' and char_length(link_url) <= 500)
  ),
  constraint portal_plans_content check (
    char_length(btrim(body)) > 0 or link_url is not null
  )
);

create index if not exists portal_plans_edition_idx on public.portal_plans (edition_id, status);

alter table public.portal_plans enable row level security;

revoke all on table public.portal_plans from public, anon, authenticated;
grant select on table public.portal_plans to authenticated;

drop policy if exists portal_plans_select on public.portal_plans;
create policy portal_plans_select
  on public.portal_plans
  for select
  to authenticated
  using (
    public.portal_is_admin()
    or (
      status = 'approved'
      and public.portal_owns_edition(edition_id)
    )
  );

create or replace function public.portal_admin_add_plan(
  p_edition uuid,
  p_title text,
  p_body text,
  p_link text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := coalesce(nullif(btrim(coalesce(p_title, '')), ''), 'Wellness Success Plan');
  v_body text := btrim(coalesce(p_body, ''));
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_id uuid;
begin
  if not public.portal_is_admin() then
    raise exception 'Admin only';
  end if;
  if p_edition is null or not exists (select 1 from public.portal_editions where id = p_edition) then
    raise exception 'Edition required';
  end if;
  if char_length(v_title) > 160 then
    raise exception 'Title is too long';
  end if;
  if char_length(v_body) > 20000 then
    raise exception 'Plan text is too long';
  end if;
  if v_link is not null and (v_link !~ '^https://' or char_length(v_link) > 500) then
    raise exception 'Link must start with https://';
  end if;
  if v_body = '' and v_link is null then
    raise exception 'Add the plan text or a link';
  end if;
  insert into public.portal_plans (edition_id, title, body, link_url, status)
  values (p_edition, v_title, v_body, v_link, 'draft')
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.portal_admin_set_plan(
  p_id uuid,
  p_action text,
  p_body text,
  p_link text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
begin
  if not public.portal_is_admin() then
    raise exception 'Admin only';
  end if;
  if p_action = 'approve' then
    update public.portal_plans
       set status = 'approved', reviewed_at = now()
     where id = p_id;
  elsif p_action = 'reject' then
    update public.portal_plans
       set status = 'rejected', reviewed_at = now()
     where id = p_id;
  elsif p_action = 'edit' then
    if char_length(v_body) > 20000 then
      raise exception 'Plan text is too long';
    end if;
    if v_link is not null and (v_link !~ '^https://' or char_length(v_link) > 500) then
      raise exception 'Link must start with https://';
    end if;
    if v_body = '' and v_link is null then
      raise exception 'Add the plan text or a link';
    end if;
    update public.portal_plans
       set body = v_body,
           link_url = v_link
     where id = p_id;
  else
    raise exception 'Unknown action';
  end if;
end;
$$;

revoke all on function public.portal_admin_add_plan(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.portal_admin_set_plan(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.portal_admin_add_plan(uuid, text, text, text) to authenticated;
grant execute on function public.portal_admin_set_plan(uuid, text, text, text) to authenticated;
