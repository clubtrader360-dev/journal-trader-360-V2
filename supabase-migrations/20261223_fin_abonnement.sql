-- Abonnement terminé (Manu, 23/12/2026, 02h30) : il ne garde que la formation.
-- ⛔ À APPLIQUER SUR LA BASE DU JOURNAL (Londres) AVANT LA MISE EN LIGNE DU CODE. null = abonné comme avant.
alter table public.acces_membre add column if not exists fin_abonnement_le timestamptz;

-- Lue par la salle live et Bourse 360 avec le jeton du membre : chacun n'apprend que son propre état.
create or replace function public.abonnement_termine() returns boolean
  language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (select 1 from public.acces_membre a where a.user_id = auth.uid() and a.fin_abonnement_le is not null);
$$;
revoke all on function public.abonnement_termine() from public, anon;
grant execute on function public.abonnement_termine() to authenticated, service_role;

-- Les replays ne regardaient que le statut du compte.
create or replace function public.can_view_replays() returns boolean
  language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.users
    where uuid = auth.uid()
    and ((status in ('active', 'approved') and not public.abonnement_termine()) or role in ('coach', 'admin'))
  );
$$;
