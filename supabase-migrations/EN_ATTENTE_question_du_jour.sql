-- EN ATTENTE (Manu, 23/12/2026 16h05) : ne pas appliquer le 04/01/2027. Voir QUESTION_JOUR dans assets/communaute-accueil.js.
-- Question du jour (Manu, 22/12/2026). ⛔ À appliquer à la mise en ligne du 04/01/2027, pas avant,
-- et seulement une fois les questions validées par Manu.
create table if not exists public.questions_jour (jour date primary key, question text not null, message_id uuid);
alter table public.questions_jour enable row level security;
revoke all on public.questions_jour from anon, authenticated;
insert into public.questions_jour (jour, question) values
  ('2027-01-04', 'Quelle est ta règle numéro un avant de prendre un trade ?'),
  ('2027-01-05', 'Qu’est-ce que tu veux améliorer en premier dans ton trading cette année ?'),
  ('2027-01-06', 'Qu’est-ce qui te fait fermer ton écran sans avoir pris de trade ?'),
  ('2027-01-07', 'Combien de trades maximum tu t’autorises par séance, et pourquoi ce chiffre ?'),
  ('2027-01-08', 'Quelle erreur revient le plus souvent dans ton journal ?'),
  ('2027-01-11', 'Tu regardes quoi en premier quand tu ouvres ton graphique ?'),
  ('2027-01-12', 'Quel est ton rituel juste avant la séance ?'),
  ('2027-01-13', 'Après une perte, tu fais quoi dans les dix minutes qui suivent ?'),
  ('2027-01-14', 'Quel setup tu maîtrises le mieux aujourd’hui ?'),
  ('2027-01-15', 'Quel setup tu devrais arrêter de prendre pour l’instant ?'),
  ('2027-01-18', 'À quel moment tu sais que tu n’es pas en état de trader ?'),
  ('2027-01-19', 'Ton risque par trade est-il écrit quelque part, ou décidé sur le moment ?'),
  ('2027-01-20', 'Quelle est la dernière chose que ton journal t’a apprise sur toi ?'),
  ('2027-01-21', 'Tu préfères rater un bon trade ou prendre un trade hors méthode ?'),
  ('2027-01-22', 'Qu’est-ce qui te pousse à déplacer ton stop ?'),
  ('2027-01-25', 'Comment tu gères une annonce économique pendant ta séance ?'),
  ('2027-01-26', 'Quelle partie de la formation t’a le plus fait progresser ?'),
  ('2027-01-27', 'Ta meilleure séance récente, c’était grâce à quoi ?'),
  ('2027-01-28', 'Tu arrêtes ta séance après combien de pertes ?'),
  ('2027-01-29', 'Quelle émotion te coûte le plus cher en trading ?'),
  ('2027-02-01', 'Comment tu choisis entre sortir en partie et tout garder jusqu’à l’objectif ?'),
  ('2027-02-02', 'Qu’est-ce que tu as compris récemment que tu aurais aimé savoir au début ?'),
  ('2027-02-03', 'Quelle question tu n’oses pas poser en live ?'),
  ('2027-02-04', 'Quel est ton plan si la première demi-heure part dans tous les sens ?'),
  ('2027-02-05', 'Tu tiens ton journal à quel moment, et qu’est-ce qui t’aide à être régulier ?'),
  ('2027-02-08', 'Quelle règle de ta prop firm te demande le plus d’attention ?'),
  ('2027-02-09', 'Comment tu fêtes une séance où tu as respecté ton plan, même perdante ?'),
  ('2027-02-10', 'Qu’est-ce qui te distrait le plus pendant une séance ?'),
  ('2027-02-11', 'Si tu ne gardais qu’un seul conseil reçu ici, ce serait lequel ?'),
  ('2027-02-12', 'Quel objectif, sans parler d’argent, tu te fixes pour le mois prochain ?')
on conflict (jour) do nothing;

alter table public.communaute_messages drop constraint communaute_messages_source_check;
alter table public.communaute_messages add constraint communaute_messages_source_check check (source in ('app', 'discord', 'question'));

-- Le message est déposé par la base, au nom de Trader 360 : source « question » = ni notification ni envoi téléphone
-- (communaute_notifier et communaute_pousser_telephone ne traitent que la source « app »).
create or replace function public.communaute_avant_insert() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare n text; r text;
begin
  if auth.uid() is null and new.source in ('discord', 'question') then
    new.supprime := coalesce(new.supprime, false);
    new.auteur_nom := coalesce(nullif(trim(new.auteur_nom), ''), 'Membre');
    new.auteur_role := coalesce(new.auteur_role, 'membre');
    return new;
  end if;
  new.user_id := auth.uid();
  select u.name, u.role into n, r from public.users u where u.uuid = auth.uid();
  n := trim(coalesce(n,''));
  new.auteur_nom := public.nom_affiche(auth.uid());
  new.auteur_role := case when r in ('coach','admin') then 'coach' else 'membre' end;
  new.epingle := case when public.is_coach() then new.epingle else false end;
  new.supprime := false;
  new.source := 'app';
  new.discord_id := null;
  new.auteur_discord := null;
  new.created_at := now();
  return new;
end $function$;

create or replace function prive.question_du_jour() returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare q record; mid uuid;
begin
  select * into q from public.questions_jour where jour = (now() at time zone 'Europe/Paris')::date and message_id is null for update skip locked;
  if not found then return; end if;
  insert into public.communaute_messages (salon_id, contenu, source, auteur_nom, auteur_role) values ('cafe', q.question, 'question', 'Trader 360', 'coach') returning id into mid;
  update public.questions_jour set message_id = mid where jour = q.jour;
end $function$;
revoke all on function prive.question_du_jour() from public, anon, authenticated;
select cron.schedule('t360-question-du-jour', '0 5 * * 1-5', 'select prive.question_du_jour()');
-- Retour arrière : select cron.unschedule('t360-question-du-jour');
