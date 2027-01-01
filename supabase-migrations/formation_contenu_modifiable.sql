-- ════════════════════════════════════════════════════════════════════════════
-- LA FORMATION MODIFIABLE DEPUIS LE BACK-OFFICE (GO d'Emmanuel, 01/01/2027, 23h09)
-- ════════════════════════════════════════════════════════════════════════════
-- « Le moindre titre ou sous titre ou lien des vidéos modifiables par nous ou doc a ajouté. »
-- « On aurait même 2 choix. Le publié et la préversion. »
--
-- ⛔ AJOUT SEULEMENT : deux tables, un espace de fichiers, deux fonctions. Aucune table
-- existante n'est touchée, `formation_videos` et `formation_progression` non plus.
-- Le contenu de départ reste dans assets/formation-donnees.js ; ici ne vivent que les
-- CHANGEMENTS posés par-dessus. Deux lignes vides = la formation telle qu'elle est publiée.

create table if not exists public.formation_contenu (
  etat      text primary key check (etat in ('publie', 'preversion')),
  reglages  jsonb not null default '{}'::jsonb check (jsonb_typeof(reglages) = 'object'),
  revision  integer not null default 0,
  maj_le    timestamptz not null default now(),
  maj_par   uuid
);

create table if not exists public.formation_contenu_versions (
  id         bigint generated always as identity primary key,
  publie_le  timestamptz not null default now(),
  publie_par uuid,
  auteur     text not null default '',
  resume     jsonb not null default '[]'::jsonb,
  reglages   jsonb not null
);

insert into public.formation_contenu (etat) values ('publie'), ('preversion') on conflict do nothing;
insert into public.formation_contenu_versions (auteur, resume, reglages)
select 'Trader 360', '["La formation de départ"]'::jsonb, '{}'::jsonb
where not exists (select 1 from public.formation_contenu_versions);

alter table public.formation_contenu enable row level security;
alter table public.formation_contenu_versions enable row level security;

-- Un élève qui a la formation lit le publié. La préversion et l'historique : les coachs seulement.
drop policy if exists formation_contenu_select on public.formation_contenu;
create policy formation_contenu_select on public.formation_contenu for select to authenticated
  using ((etat = 'publie' and (select public.a_acces_formation())) or (select public.is_coach()));
drop policy if exists formation_contenu_versions_select on public.formation_contenu_versions;
create policy formation_contenu_versions_select on public.formation_contenu_versions for select to authenticated
  using ((select public.is_coach()));

-- ⛔ Personne n'écrit depuis un navigateur, coach compris : tout passe par /api/coach/membres
-- (action `formation`), qui exige un coach et vérifie ce qui est écrit.
revoke all on public.formation_contenu, public.formation_contenu_versions from anon, authenticated;
grant select on public.formation_contenu, public.formation_contenu_versions to authenticated;
grant all on public.formation_contenu, public.formation_contenu_versions to service_role;

-- Publier : le publié change ET l'historique s'écrit, ou rien. `p_revision` refuse d'écraser
-- une publication faite entre-temps par l'autre coach.
create or replace function public.formation_contenu_publier(
  p_reglages jsonb, p_revision integer, p_resume jsonb, p_par uuid, p_auteur text
) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $$
declare v integer;
begin
  update public.formation_contenu
     set reglages = p_reglages, revision = revision + 1, maj_le = now(), maj_par = p_par
   where etat = 'publie' and revision = p_revision
  returning revision into v;
  if v is null then return null; end if;
  insert into public.formation_contenu_versions (publie_par, auteur, resume, reglages)
  values (p_par, coalesce(p_auteur, ''), coalesce(p_resume, '[]'::jsonb), p_reglages);
  return v;
end $$;
revoke all on function public.formation_contenu_publier(jsonb, integer, jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.formation_contenu_publier(jsonb, integer, jsonb, uuid, text) to service_role;

-- Les documents des leçons. Espace privé : l'adresse donnée à l'élève est temporaire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('formation-documents', 'formation-documents', false, 26214400, array[
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;

drop policy if exists formation_documents_lire on storage.objects;
create policy formation_documents_lire on storage.objects for select to authenticated
  using (bucket_id = 'formation-documents' and ((select public.a_acces_formation()) or (select public.is_coach())));
drop policy if exists formation_documents_deposer on storage.objects;
create policy formation_documents_deposer on storage.objects for insert to authenticated
  with check (bucket_id = 'formation-documents' and (select public.is_coach()));
