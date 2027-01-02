-- 02/01/2027 (Emmanuel) : les replays de plus de 3 mois se lisent depuis YouTube, où ils restent en Privée.
-- Ajouts seulement, le site en ligne ne lit rien de tout ça. Retour arrière en bas de page.

alter table public.replays add column if not exists youtube_id text;
comment on column public.replays.youtube_id is 'Vidéo YouTube du même live. Lue à la place de Vimeo au-delà de 3 mois.';

-- Chaque ouverture (Privée -> Non répertoriée le temps que la lecture démarre). Serveur seulement.
create table if not exists public.replay_ouvertures (
  id           bigint generated always as identity primary key,
  replay_id    bigint,
  youtube_id   text not null,
  user_id      uuid,
  ouvert_le    timestamptz not null default now(),
  fermer_avant timestamptz not null,
  confirme_le  timestamptz,
  ferme_le     timestamptz
);
create index if not exists replay_ouvertures_a_fermer on public.replay_ouvertures (youtube_id) where ferme_le is null;
alter table public.replay_ouvertures enable row level security;
revoke all on public.replay_ouvertures from anon, authenticated;

-- Code à usage unique pour relier l'espace membre à YouTube. On ne garde que son empreinte.
create table if not exists public.youtube_liaison (
  empreinte  text primary key,
  expire_le  timestamptz not null,
  utilise_le timestamptz
);
alter table public.youtube_liaison enable row level security;
revoke all on public.youtube_liaison from anon, authenticated;

-- La connexion YouTube est chiffrée dans le coffre de Supabase, lisible par le serveur seul.
create or replace function public.youtube_connexion_lire() returns text
language sql security definer set search_path = '' as
$$ select decrypted_secret from vault.decrypted_secrets where name = 'youtube_replays' limit 1 $$;

create or replace function public.youtube_connexion_ecrire(p_valeur text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'youtube_replays';
  if v_id is null then perform vault.create_secret(p_valeur, 'youtube_replays', 'Connexion YouTube pour les vieux replays');
  else perform vault.update_secret(v_id, p_valeur); end if;
end $$;

revoke all on function public.youtube_connexion_lire() from public, anon, authenticated;
revoke all on function public.youtube_connexion_ecrire(text) from public, anon, authenticated;
grant execute on function public.youtube_connexion_lire() to service_role;
grant execute on function public.youtube_connexion_ecrire(text) to service_role;

-- Liaison avec YouTube (accord d'Emmanuel, 02/01/2027 1h17) : une fonction temporaire, youtube_relier(code, connexion),
-- reçoit la connexion du Mac une seule fois puis se ferme. Elle n'est pas gardée ici exprès, elle est à supprimer après usage :
-- drop function if exists public.youtube_relier(text, text); drop table if exists public.youtube_liaison;
-- Tant que le coffre est vide, un vieux replay continue de se lire sur Vimeo.

-- Retour arrière :
-- drop function public.youtube_connexion_lire(); drop function public.youtube_connexion_ecrire(text);
-- delete from vault.secrets where name = 'youtube_replays';
-- drop table public.youtube_liaison; drop table public.replay_ouvertures;
-- alter table public.replays drop column youtube_id;
