-- Manu, 22/12/2026 : date du solde au démarrage du suivi, facultative, à côté du montant.
alter table public.accounts add column if not exists start_date date;
