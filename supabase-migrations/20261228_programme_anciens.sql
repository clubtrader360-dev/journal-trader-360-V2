-- Qui fait partie du programme des anciens membres (Manu, 28/12/2026, 05h20) : le cadenas ne concerne QUE ces personnes.
-- ⛔ À APPLIQUER SUR LA BASE DU JOURNAL APRÈS 20261223_fin_abonnement.sql ET APRÈS LE « PUBLIE » DE MANU.
-- La colonne naît à « non » pour tout le monde : à elle seule, elle ne change rien pour personne.
-- Les 23 sont marqués et fermés ensuite, nom par nom, sur GO de Manu.
alter table public.acces_membre add column if not exists programme_anciens boolean not null default false;
