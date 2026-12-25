-- 25/12/2026 (Manu) : « pourquoi je n'ai pas reçu les notifications sur mon tel ? Il faudrait ! »
-- Les alertes de la rubrique Admin (table app_admin_fil) sont poussées vers les téléphones des coachs,
-- comme les messages de la communauté (déclencheur zz_communaute_push). La salle envoie : /api/admin-push.
-- À passer en production APRÈS la mise en ligne de /api/admin-push sur la salle, sur GO de Manu.
-- Retour arrière : drop trigger zz_admin_fil_push on public.app_admin_fil;

alter table public.app_admin_fil add column if not exists push_le timestamptz;

create or replace function public.admin_fil_pousser_telephone()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  perform net.http_post(
    url := 'https://t360-live-test.vercel.app/api/admin-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('id', new.id)
  );
  return new;
exception when others then
  raise warning '[admin-push] appel impossible : %', sqlerrm;
  return new;
end $function$;

drop trigger if exists zz_admin_fil_push on public.app_admin_fil;
create trigger zz_admin_fil_push after insert on public.app_admin_fil
  for each row execute function public.admin_fil_pousser_telephone();
