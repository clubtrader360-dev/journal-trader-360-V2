-- Niveaux fermés pendant les 14 jours de rétractation, et levée signée (Manu, 22/12/2026, 17h45).
-- ⛔ À APPLIQUER SUR LA BASE DU JOURNAL (Londres) AVANT LA MISE EN LIGNE DU CODE. Rejouable.
-- Personne n'est bloqué par la migration : seules les commandes payées ENSUITE posent un délai.
alter table public.acces_membre add column if not exists retractation_fin timestamptz;
alter table public.acces_membre add column if not exists retractation_commande text;
alter table public.acces_membre add column if not exists levee_le timestamptz;

-- La preuve : le texte exact, qui, quand, et l'heure de la confirmation envoyée.
create table if not exists public.levees_retractation (
  id           bigint generated always as identity primary key,
  user_id      uuid not null,
  email        text not null,
  nom_signe    text not null,
  commande     text,
  texte        jsonb not null,
  version      text not null,
  signe_le     timestamptz not null default now(),
  confirme_le  timestamptz,
  mail_id      text
);
alter table public.levees_retractation enable row level security;  -- aucune politique : clé de service seule
revoke all on public.levees_retractation from anon, authenticated;

-- Le dernier verrou : quel que soit le chemin (back-office, script, SQL), la base refuse.
create or replace function public.niveau_apres_retractation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.niveau in ('intermediaire', 'confirme')
     and (tg_op = 'INSERT' or new.niveau is distinct from old.niveau)
     and new.retractation_fin > now()
     and not (new.niveau = 'intermediaire' and new.levee_le is not null) then
    raise exception 'niveau fermé pendant les 14 jours de rétractation (fin le %)', new.retractation_fin using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists niveau_apres_retractation on public.acces_membre;
create trigger niveau_apres_retractation before insert or update on public.acces_membre
  for each row execute function public.niveau_apres_retractation();
