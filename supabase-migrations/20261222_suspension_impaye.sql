-- Impayé (Manu, 22/12/2026) : tous les accès coupés, puis rendus dans l'état d'avant.
-- La colonne garde cet état le temps de la suspension. null = pas suspendu.
-- ⛔ À APPLIQUER SUR LA BASE DU JOURNAL (Londres) AVANT LA MISE EN LIGNE DU CODE.
-- Aucun droit de plus : le membre lit déjà sa ligne, et ne peut écrire que `journal_demande_le`.
alter table public.acces_membre add column if not exists suspension jsonb;
