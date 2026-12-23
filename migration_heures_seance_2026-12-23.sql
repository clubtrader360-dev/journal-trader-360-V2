-- 23/12/2026 (Manu, 12h33) : heures de début et de fin de séance. Appliquée le jour même, colonnes facultatives.
alter table public.journal_entries add column if not exists session_start time, add column if not exists session_end time;
