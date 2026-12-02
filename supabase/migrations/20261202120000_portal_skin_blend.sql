-- Sanctuary portal: "My Skin Health Ritual" (shared) and "My Custom Blend" (private).
-- Run in the Supabase SQL editor AFTER the portal and plans migrations. Do not run it from a pull request.
-- Re-runnable: tables use "if not exists", functions and policies are replaced, seed rows use fixed ids
-- and "on conflict do nothing", so a re-run never overwrites text Clan Mother has edited.
-- The browser uses the publishable key. Row security decides every read. Only an admin can write,
-- and only through the admin functions below.
-- Everything seeded here is a DRAFT. A draft is invisible to every client until Clan Mother approves it.

-- ---------------------------------------------------------------------------
-- 1. Skin Health Ritual (shared by all clients, one place to edit)
-- ---------------------------------------------------------------------------

create table if not exists public.portal_skin_ritual_settings (
  id int primary key default 1,
  intro text not null default '',
  patch_test text not null default '',
  go_slowly text not null default '',
  status text not null default 'draft',
  updated_at timestamptz not null default now(),
  constraint portal_skin_settings_single check (id = 1),
  constraint portal_skin_settings_status check (status in ('draft', 'approved')),
  constraint portal_skin_settings_len check (
    char_length(intro) <= 2000 and char_length(patch_test) <= 2000 and char_length(go_slowly) <= 1000
  )
);

create table if not exists public.portal_skin_ritual_products (
  id uuid primary key default gen_random_uuid(),
  sort_order int not null default 100,
  product_name text not null,
  about text not null default '',
  morning text not null default '',
  evening text not null default '',
  weekly text not null default '',
  status text not null default 'draft',
  updated_at timestamptz not null default now(),
  constraint portal_skin_products_status check (status in ('draft', 'approved')),
  constraint portal_skin_products_len check (
    char_length(product_name) between 1 and 160
    and char_length(about) <= 2000
    and char_length(morning) <= 3000
    and char_length(evening) <= 3000
    and char_length(weekly) <= 3000
  )
);

create index if not exists portal_skin_products_sort_idx
  on public.portal_skin_ritual_products (status, sort_order);

-- ---------------------------------------------------------------------------
-- 2. Custom Blend (private to one client's edition)
-- ---------------------------------------------------------------------------
-- recipe is a json array: [{"ingredient": "...", "amount": "...", "why": "..."}]

create table if not exists public.portal_custom_blends (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.portal_editions (id) on delete cascade,
  blend_name text not null,
  made_on date,
  recipe jsonb not null default '[]'::jsonb,
  how_to_use text not null default '',
  how_to_store text not null default '',
  reorder_on date,
  reorder_text text not null default '',
  clan_mother_notes text not null default '',
  recipe_source text not null default '',
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_blends_status check (status in ('draft', 'approved', 'hidden')),
  constraint portal_blends_recipe_array check (jsonb_typeof(recipe) = 'array' and jsonb_array_length(recipe) <= 40),
  constraint portal_blends_len check (
    char_length(blend_name) between 1 and 160
    and char_length(how_to_use) <= 4000
    and char_length(how_to_store) <= 2000
    and char_length(reorder_text) <= 200
    and char_length(clan_mother_notes) <= 4000
    and char_length(recipe_source) <= 300
  )
);

-- reorder_text is plain words for the client, e.g. 'Reorder in 30 to 45 days'. reorder_on stays for a fixed date.
alter table public.portal_custom_blends add column if not exists reorder_text text not null default '';

create index if not exists portal_blends_edition_idx
  on public.portal_custom_blends (edition_id, status);

-- Clan Mother's private working notes. A separate table so row security can keep them
-- away from the client even after the blend itself is approved.
create table if not exists public.portal_custom_blend_internal (
  blend_id uuid primary key references public.portal_custom_blends (id) on delete cascade,
  admin_note text not null default '',
  updated_at timestamptz not null default now(),
  constraint portal_blend_internal_len check (char_length(admin_note) <= 4000)
);

-- ---------------------------------------------------------------------------
-- 3. Admin functions (the only way to write)
-- ---------------------------------------------------------------------------

create or replace function public.portal_admin_save_skin_settings(
  p_intro text,
  p_patch_test text,
  p_go_slowly text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.portal_is_admin() then
    raise exception 'Admin only';
  end if;
  if p_status not in ('draft', 'approved') then
    raise exception 'Unknown status';
  end if;
  insert into public.portal_skin_ritual_settings (id, intro, patch_test, go_slowly, status, updated_at)
  values (1, btrim(coalesce(p_intro, '')), btrim(coalesce(p_patch_test, '')), btrim(coalesce(p_go_slowly, '')), p_status, now())
  on conflict (id) do update
    set intro = excluded.intro,
        patch_test = excluded.patch_test,
        go_slowly = excluded.go_slowly,
        status = excluded.status,
        updated_at = now();
end;
$$;

create or replace function public.portal_admin_save_skin_product(
  p_id uuid,
  p_product_name text,
  p_about text,
  p_morning text,
  p_evening text,
  p_weekly text,
  p_sort int,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.portal_is_admin() then
    raise exception 'Admin only';
  end if;
  if p_status not in ('draft', 'approved') then
    raise exception 'Unknown status';
  end if;
  if nullif(btrim(coalesce(p_product_name, '')), '') is null then
    raise exception 'Product name required';
  end if;
  if p_id is null then
    insert into public.portal_skin_ritual_products
      (product_name, about, morning, evening, weekly, sort_order, status)
    values
      (btrim(p_product_name), btrim(coalesce(p_about, '')), btrim(coalesce(p_morning, '')),
       btrim(coalesce(p_evening, '')), btrim(coalesce(p_weekly, '')), coalesce(p_sort, 100), p_status)
    returning id into v_id;
  else
    update public.portal_skin_ritual_products
       set product_name = btrim(p_product_name),
           about = btrim(coalesce(p_about, '')),
           morning = btrim(coalesce(p_morning, '')),
           evening = btrim(coalesce(p_evening, '')),
           weekly = btrim(coalesce(p_weekly, '')),
           sort_order = coalesce(p_sort, sort_order),
           status = p_status,
           updated_at = now()
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Product not found';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.portal_admin_save_blend(
  p_id uuid,
  p_edition uuid,
  p_name text,
  p_made_on date,
  p_recipe jsonb,
  p_use text,
  p_store text,
  p_reorder date,
  p_reorder_text text,
  p_notes text,
  p_source text,
  p_status text,
  p_admin_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_recipe jsonb := coalesce(p_recipe, '[]'::jsonb);
begin
  if not public.portal_is_admin() then
    raise exception 'Admin only';
  end if;
  if p_status not in ('draft', 'approved', 'hidden') then
    raise exception 'Unknown status';
  end if;
  if nullif(btrim(coalesce(p_name, '')), '') is null then
    raise exception 'Blend name required';
  end if;
  if jsonb_typeof(v_recipe) <> 'array' or jsonb_array_length(v_recipe) > 40 then
    raise exception 'Recipe must be a list of up to 40 ingredients';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_recipe) e
    where jsonb_typeof(e) <> 'object' or nullif(btrim(coalesce(e ->> 'ingredient', '')), '') is null
  ) then
    raise exception 'Every ingredient needs a name';
  end if;
  if p_status = 'approved' and jsonb_array_length(v_recipe) = 0 then
    raise exception 'Add the recipe before approving';
  end if;
  if p_id is null then
    if p_edition is null or not exists (select 1 from public.portal_editions where id = p_edition) then
      raise exception 'Edition required';
    end if;
    insert into public.portal_custom_blends
      (edition_id, blend_name, made_on, recipe, how_to_use, how_to_store, reorder_on, reorder_text, clan_mother_notes, recipe_source, status)
    values
      (p_edition, btrim(p_name), p_made_on, v_recipe, btrim(coalesce(p_use, '')), btrim(coalesce(p_store, '')),
       p_reorder, btrim(coalesce(p_reorder_text, '')), btrim(coalesce(p_notes, '')), btrim(coalesce(p_source, '')), p_status)
    returning id into v_id;
  else
    update public.portal_custom_blends
       set blend_name = btrim(p_name),
           made_on = p_made_on,
           recipe = v_recipe,
           how_to_use = btrim(coalesce(p_use, '')),
           how_to_store = btrim(coalesce(p_store, '')),
           reorder_on = p_reorder,
           reorder_text = btrim(coalesce(p_reorder_text, '')),
           clan_mother_notes = btrim(coalesce(p_notes, '')),
           recipe_source = btrim(coalesce(p_source, '')),
           status = p_status,
           updated_at = now()
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Blend not found';
    end if;
  end if;
  insert into public.portal_custom_blend_internal (blend_id, admin_note, updated_at)
  values (v_id, btrim(coalesce(p_admin_note, '')), now())
  on conflict (blend_id) do update
    set admin_note = excluded.admin_note, updated_at = now();
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Row security
-- ---------------------------------------------------------------------------

alter table public.portal_skin_ritual_settings enable row level security;
alter table public.portal_skin_ritual_products enable row level security;
alter table public.portal_custom_blends enable row level security;
alter table public.portal_custom_blend_internal enable row level security;

revoke all on table public.portal_skin_ritual_settings from public, anon, authenticated;
revoke all on table public.portal_skin_ritual_products from public, anon, authenticated;
revoke all on table public.portal_custom_blends from public, anon, authenticated;
revoke all on table public.portal_custom_blend_internal from public, anon, authenticated;

-- Read only. No insert, update, or delete is granted to the browser.
grant select on table public.portal_skin_ritual_settings to authenticated;
grant select on table public.portal_skin_ritual_products to authenticated;
grant select on table public.portal_custom_blends to authenticated;
grant select on table public.portal_custom_blend_internal to authenticated;

drop policy if exists portal_skin_settings_select on public.portal_skin_ritual_settings;
create policy portal_skin_settings_select
  on public.portal_skin_ritual_settings
  for select
  to authenticated
  using (public.portal_is_admin() or status = 'approved');

drop policy if exists portal_skin_products_select on public.portal_skin_ritual_products;
create policy portal_skin_products_select
  on public.portal_skin_ritual_products
  for select
  to authenticated
  using (public.portal_is_admin() or status = 'approved');

-- A blend is readable only by the client who owns that edition, and only once approved.
-- Draft and hidden blends are readable by Clan Mother (admin) alone.
drop policy if exists portal_blends_select on public.portal_custom_blends;
create policy portal_blends_select
  on public.portal_custom_blends
  for select
  to authenticated
  using (
    public.portal_is_admin()
    or (status = 'approved' and public.portal_owns_edition(edition_id))
  );

drop policy if exists portal_blend_internal_select on public.portal_custom_blend_internal;
create policy portal_blend_internal_select
  on public.portal_custom_blend_internal
  for select
  to authenticated
  using (public.portal_is_admin());

revoke all on function public.portal_admin_save_skin_settings(text, text, text, text) from public, anon, authenticated;
revoke all on function public.portal_admin_save_skin_product(uuid, text, text, text, text, text, int, text) from public, anon, authenticated;
revoke all on function public.portal_admin_save_blend(uuid, uuid, text, date, jsonb, text, text, date, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.portal_admin_save_skin_settings(text, text, text, text) to authenticated;
grant execute on function public.portal_admin_save_skin_product(uuid, text, text, text, text, text, int, text) to authenticated;
grant execute on function public.portal_admin_save_blend(uuid, uuid, text, date, jsonb, text, text, date, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Seed content. ALL DRAFT. Nothing below is visible to a client until approved.
-- ---------------------------------------------------------------------------
-- Skin Health Ritual text is Clan Mother's own instructions, lightly edited for the portal (second person,
-- "Skin Health"). Sources, all on her Google Drive:
--   the Drive Doc "Instructions for Use" (May 2024): steps for the Daily Duo, Clay Masque, bath, shea butter.
--   "Success-Plan-Skin-Adaptogenics-Section" (Google Doc, Jul 2026): daily rhythm, three breaths, soak and no soap.
--   Wholeness Remembered page: the patch test, external use only, keep from eyes and children.
--   "Go Shop America Launch Kit" (Nov 2026): Essential Cleanser and Essential Cleansing Toner are the same product.
-- Still her decision: see the report. The seed is a draft until she sets it to Approved.

insert into public.portal_skin_ritual_settings (id, intro, patch_test, go_slowly, status)
values (
  1,
  E'Your Skin Health practice is a rhythm, not an event. Thirty seconds in the morning and thirty seconds at night, repeated, will do more than any single dramatic intervention you could purchase. Consistency is the active ingredient. Not a routine. A return.',
  E'Perform a patch test before first use and discontinue if irritation occurs. For external use only. Keep away from the eyes and out of reach of children.',
  E'Go slowly. One new thing at a time.',
  'draft'
)
on conflict (id) do nothing;

insert into public.portal_skin_ritual_products (id, sort_order, product_name, about, morning, evening, weekly, status)
values
  (
    '5a1d0001-0000-4000-8000-000000000001', 10, E'Essential Cleansing Toner',
    E'Your first step, morning and night. May also be used on rashes or bites on other skin areas.',
    E'Cup the vessel in your hands and take three slow breaths from it.\nUsing a flat cotton pad, apply your Essential Cleansing Toner to your face in upward and outward strokes, including your throat and ears.',
    E'Cup the vessel in your hands and take three slow breaths from it.\nUsing a flat cotton pad, apply your Essential Cleansing Toner to your face in upward and outward strokes, including your throat and ears.',
    '',
    'draft'
  ),
  (
    '5a1d0001-0000-4000-8000-000000000002', 20, E'Essential Elixir',
    E'Your second step, morning and night. Essential Elixir is great for oily skin issues because it corrects overactive sebaceous (oil) glands.',
    E'Cup the vessel in your hands and take three slow breaths from it.\nApply just a very small amount on your fingertips.\nBe gentle in the eye area. Use your small finger to glide in under the eye and out over the brow.',
    E'Cup the vessel in your hands and take three slow breaths from it.\nApply just a very small amount on your fingertips.\nBe gentle in the eye area. Use your small finger to glide in under the eye and out over the brow.',
    '',
    'draft'
  ),
  (
    '5a1d0001-0000-4000-8000-000000000003', 30, E'Clay Masque',
    E'The weekly draw. The thicker the application, the deeper the cleanse. Mild enough for everyday use.',
    '',
    '',
    E'Activate 1 tablespoon of the clay with your Essential Cleansing Toner or pure water, to the consistency you like.\nStart with a thin layer, and add more liquid as needed.\nUse once a week for dry skin, and two or three times a week for normal to oily skin.\nRemove with a wet, warm face cloth in a circular, exfoliating motion.\nFollow with your Essential Cleansing Toner and Essential Elixir.\nAs a facial or body exfoliating scrub, use it twice a week: wet your skin with pure water and apply in an upward circular motion, always gentle with your face. Rinse, then follow with your Toner and Elixir.',
    'draft'
  ),
  (
    '5a1d0001-0000-4000-8000-000000000004', 40, E'Living Waters Bath Salts and Oils',
    E'Hydrotherapy. Where the salt draws through the skin and the oil rises in the steam.',
    '',
    '',
    E'Soak two to three times every week, for 20 to 30 minutes, in warm (not hot) water. Use 2 to 4 tablespoons in a tub.\nNo soap during your soak. Soap is a stripping agent and will undo the soak.\nCaution: bath salts are not for those with high blood pressure.\nIf you ever feel lightheaded, sit up slowly and end the soak. Your comfort leads.',
    'draft'
  ),
  (
    '5a1d0001-0000-4000-8000-000000000005', 50, E'Creamy Elixir Shea Butter',
    E'Your finishing touch. It has the same formula as the Toner and Elixir, for a continuous layering effect.',
    '',
    '',
    E'After a bath or shower, apply it everywhere for a soft and radiant finishing touch.\nYou may also choose it as your moisturizer in place of the Essential Elixir, using just a very small amount on your fingertips.',
    'draft'
  )
on conflict (id) do nothing;

-- Monique Burton: custom blend test row. DRAFT, hidden from Monique.
-- The recipe was read from Clan Mother's photo of the Essential Oils Integrative Medical Guide
-- Clan Mother confirmed on Dec 2, 2026 that it is Monique's formula, the made-on date (Nov 25, 2026) and
-- the reorder window (30 to 45 days); the why lines are in her words. Amounts are in drops.
-- Still a draft until she approves it.
-- Skipped silently if her edition does not exist in this project.

insert into public.portal_custom_blends
  (id, edition_id, blend_name, made_on, recipe, how_to_use, how_to_store, reorder_on, reorder_text, clan_mother_notes, recipe_source, status)
select
  '5a1d0002-0000-4000-8000-000000000001',
  e.id,
  'Female Blend',
  date '2026-11-25',
  jsonb_build_array(
    jsonb_build_object('ingredient', 'Clary sage', 'amount', '30 drops', 'why', 'Clary Sage balances hormones.'),
    jsonb_build_object('ingredient', 'Fennel', 'amount', '20 drops', 'why', 'Fennel has hormone-like activity.'),
    jsonb_build_object('ingredient', 'Marjoram', 'amount', '20 drops', 'why', 'Marjoram aids relief of menopause symptoms.'),
    jsonb_build_object('ingredient', 'Jasmine', 'amount', '5 drops', 'why', 'Jasmine is beneficial for sensitive skin, muscular spasms, frigidity, and nervous exhaustion.'),
    jsonb_build_object('ingredient', 'Sage', 'amount', '8 drops', 'why', 'Sage is estrogen-like, balances levels, regulates circulation.')
  ),
  E'Apply a little to the Vita Flex points on your feet and around your ankles.\nFor other areas of the body, mix it half and half with a vegetable or massage oil first.\nYou can also use it in a warm compress over your lower belly or lower back, or diffuse it.\nThis blend may bother sensitive skin. Keep it away from your eyes. If it gets in an eye, put a few drops of plain vegetable oil in the eye (never water) and call a doctor if you need to.',
  'Store in a cool temperature. Our Infinity apothecary bottles preserve it for up to 2 years.',
  null,
  'Reorder in 30 to 45 days',
  '',
  'Essential Oils Integrative Medical Guide, Female Blend',
  'draft'
from public.portal_editions e
where e.id = '968db9b3-ce47-4074-89ed-f4b13ed97444'
on conflict (id) do nothing;

insert into public.portal_custom_blend_internal (blend_id, admin_note)
select
  b.id,
  'CONFIRMED BY CLAN MOTHER (Dec 2, 2026): the Female Blend is Monique''s formula. Recipe is from the book (photo p.183). The "why" lines are in her words. Still a DRAFT, hidden from Monique until you approve. Clan Mother decided: no doctor check-in line on her page. Made-on date Nov 25, 2026 and reorder in 30 to 45 days are confirmed by Clan Mother. Nothing left blank. Approve when ready to show Monique.'
from public.portal_custom_blends b
where b.id = '5a1d0002-0000-4000-8000-000000000001'
on conflict (blend_id) do nothing;
