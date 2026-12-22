-- Manu, 22/12/2026 : un compte désactivé l'est sur tous les appareils. null = jamais réglé.
alter table public.accounts add column if not exists desactive boolean;
