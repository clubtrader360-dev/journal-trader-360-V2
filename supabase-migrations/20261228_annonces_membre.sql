-- L'annonce personnelle (Manu, 28/12/2026) : une annonce vue par UNE personne, avec son lien à elle.
-- ⛔ À APPLIQUER SUR LA BASE DU JOURNAL SEULEMENT APRÈS LE « PUBLIE » DE MANU. Rien ne part à l'application :
-- une annonce préparée reste invisible tant que `envoyee_le` est vide. L'envoi, c'est remplir cette date.
create table if not exists public.annonces_membre (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cle text not null,
  titre text not null check (length(titre) between 1 and 120),
  texte text not null check (length(texte) between 1 and 900),
  bouton text,
  lien text check (lien is null or lien like 'https://www.trader360.fr/%'),
  envoyee_le timestamptz,
  lue_le timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, cle)
);
alter table public.annonces_membre enable row level security;
revoke all on public.annonces_membre from anon, authenticated;
grant select on public.annonces_membre to authenticated;
drop policy if exists annonces_membre_les_siennes on public.annonces_membre;
create policy annonces_membre_les_siennes on public.annonces_membre for select to authenticated
  using (user_id = auth.uid() and envoyee_le is not null);

-- « J'ai lu » : chacun ferme les siennes, et rien d'autre.
create or replace function public.annonce_membre_lue(p_id uuid) returns void
  language sql security definer set search_path to 'public', 'pg_temp' as $$
  update public.annonces_membre set lue_le = now() where id = p_id and user_id = auth.uid() and lue_le is null;
$$;
revoke all on function public.annonce_membre_lue(uuid) from public, anon;
grant execute on function public.annonce_membre_lue(uuid) to authenticated;

-- La cloche connaît un type de plus.
alter table public.communaute_notifications drop constraint if exists communaute_notifications_type_check;
alter table public.communaute_notifications add constraint communaute_notifications_type_check
  check (type = any (array['mention', 'tous', 'reponse', 'salon', 'niveau', 'annonce']));

-- À l'envoi : une ligne dans la cloche du membre, puis son téléphone (la salle live envoie, comme pour la communauté).
create or replace function public.annonce_membre_envoyer() returns trigger
  language plpgsql security definer set search_path to 'public', 'extensions', 'pg_temp' as $$
declare v_id uuid;
begin
  if new.envoyee_le is null or (tg_op = 'UPDATE' and old.envoyee_le is not null) then return new; end if;
  insert into public.communaute_notifications (user_id, message_id, salon_id, type, auteur_nom, extrait)
    values (new.user_id, null, 'accueil', 'annonce', 'Trader 360', new.titre) returning id into v_id;
  begin
    perform net.http_post(
      url := 'https://t360-live-test.vercel.app/api/communaute-push',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('notification_id', v_id));
  exception when others then raise warning '[annonce-membre] téléphone non prévenu : %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists annonce_membre_envoyer on public.annonces_membre;
create trigger annonce_membre_envoyer after insert or update of envoyee_le on public.annonces_membre
  for each row execute function public.annonce_membre_envoyer();
