-- Rappel du journal à 20h30 et annonce des replays dans l appli (Manu, 22/12/2026).
-- ⛔ À appliquer SEULEMENT à la publication, après la mise en ligne de la salle live (api/journal-push.js).
-- Une ligne par envoi déjà fait : la clé unique empêche tout doublon. Réservée au serveur.
create table if not exists public.push_envois (cle text primary key, le timestamptz not null default now());
alter table public.push_envois enable row level security;
revoke all on public.push_envois from anon, authenticated;
-- Les deux heures UTC couvrent 20h30 de Paris, hiver comme été : la salle ignore celle qui ne tombe pas juste.
select cron.schedule('t360-rappel-journal', '30 18,19 * * 1-5',
  $$select net.http_post(url := 'https://t360-live-test.vercel.app/api/journal-push', body := '{"quoi":"rappel"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 30000)$$);
-- Retour arrière : select cron.unschedule('t360-rappel-journal');
