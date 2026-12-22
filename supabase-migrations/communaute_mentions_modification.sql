-- 22/12/2026 (Manu) : ajouter une mention en modifiant un message prévient les personnes citées.
-- Seules les mentions AJOUTÉES comptent. Quelqu'un déjà cité sur ce message n'est jamais prévenu deux fois.
create or replace function public.communaute_cites(p_texte text, p_auteur uuid)
returns table(user_id uuid) language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select distinct a.id
  from regexp_matches(coalesce(p_texte, ''), '@([A-Za-zÀ-ÖØ-öø-ÿ''-]{2,30})(?:\s([A-ZÀ-Ö])\.)?', 'g') m
  join public.communaute_annuaire_interne() a
    on lower(a.prenom) = lower(m[1]) and (m[2] is null or upper(left(split_part(a.nom, ' ', 2), 1)) = upper(m[2]))
  where lower(m[1]) not in ('trader360', 'tous', 'everyone', 'team') and a.id <> p_auteur
$$;
revoke all on function public.communaute_cites(text, uuid) from public, anon, authenticated;

create or replace function public.communaute_notifier_modification()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_extrait text := left(regexp_replace(coalesce(new.contenu, ''), '\s+', ' ', 'g'), 140);
  v_tous boolean := new.auteur_role = 'coach'
    and new.contenu ~* '@(trader360|tous|everyone)\y'
    and coalesce(old.contenu, '') !~* '@(trader360|tous|everyone)\y';
  v_dest uuid[]; v_cites uuid[];
begin
  if new.source is distinct from 'app' or new.supprime or new.user_id is null then return new; end if;

  select coalesce(array_agg(x.user_id), '{}') into v_cites from (
    select c.user_id from public.communaute_cites(new.contenu, new.user_id) c
    except select c.user_id from public.communaute_cites(old.contenu, new.user_id) c) x;

  select coalesce(array_agg(d.id), '{}') into v_dest from (
    select unnest(v_cites) as id
    union
    select a.id from public.communaute_annuaire_interne() a
    where v_tous and a.id <> new.user_id
      and not exists (select 1 from public.communaute_alertes al where al.user_id = a.id and al.salon_id = new.salon_id
                      and (al.niveau = 'rien' or al.coupe_jusqua > now()))
  ) d
  where public.acces_salon(d.id, new.salon_id, 'voir')
    and not exists (select 1 from public.communaute_notifications n
                    where n.message_id = new.id and n.user_id = d.id and n.type in ('mention', 'tous'));
  if cardinality(v_dest) = 0 then return new; end if;

  -- La ligne « nouveau message » est remplacée : la cloche, la pastille et le téléphone repartent à neuf.
  delete from public.communaute_notifications n where n.message_id = new.id and n.user_id = any(v_dest);
  insert into public.communaute_notifications (user_id, message_id, salon_id, type, auteur_nom, extrait)
    select u, new.id, new.salon_id, case when u = any(v_cites) then 'mention' else 'tous' end, new.auteur_nom, v_extrait
    from unnest(v_dest) u
  on conflict (user_id, message_id) do nothing;

  perform net.http_post(
    url := 'https://t360-live-test.vercel.app/api/communaute-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('message_id', new.id));
  return new;
exception when others then
  raise warning '[communaute-modification] notification impossible : %', sqlerrm;
  return new;  -- la modification du message passe toujours
end $$;
revoke all on function public.communaute_notifier_modification() from public, anon, authenticated;

drop trigger if exists communaute_notifier_modification on public.communaute_messages;
create trigger communaute_notifier_modification after update of contenu on public.communaute_messages
  for each row when (new.contenu is distinct from old.contenu and new.contenu like '%@%')
  execute function public.communaute_notifier_modification();

-- « \b » veut dire retour arrière en Postgres, pas fin de mot (c'est « \y ») : « @trader360 » n'était
-- jamais reconnu à l'envoi. On ne remplace que ce morceau dans la fonction en place.
do $do$
declare d text := pg_get_functiondef('public.communaute_notifier()'::regprocedure);
begin
  if position('everyone)\b''' in d) > 0 then execute replace(d, 'everyone)\b''', 'everyone)\y'''); end if;
end $do$;
