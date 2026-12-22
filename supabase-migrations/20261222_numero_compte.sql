-- Manu, 22/12/2026 : le vrai numéro du compte (Tradovate, TopstepX…) à côté du nom choisi par le membre.
-- Facultatif, vide pour tous les comptes existants. Il sert à ranger les trades importés dans le bon compte.
alter table public.accounts add column if not exists numero_compte text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'accounts_numero_compte_format') then
    alter table public.accounts add constraint accounts_numero_compte_format
      check (numero_compte is null or numero_compte ~ '^[A-Za-z0-9][A-Za-z0-9_.#-]{2,59}$');
  end if;
end $$;
-- Un même numéro ne peut pas servir à deux comptes du même membre.
create unique index if not exists accounts_numero_compte_unique
  on public.accounts (user_id, upper(numero_compte)) where numero_compte is not null;
