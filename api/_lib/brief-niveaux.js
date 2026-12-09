/* Niveaux du brief pour l'indicateur Tradovate « T360 Indicateurs » (Manu, 08-09/12/2026).
   Lit le tableau « Zones à surveiller » du courriel (colonne ES) et rend la ligne à coller
   dans le champ « Niveaux du brief » de l'indicateur, au format lu par lireBrief() :
   « 09/12 | Clôture 7261.5 | POC 7268 | R2 7315.67 | R1 7288.58 | Pivot 7250.42 | S1 7223.33 | S2 7185.17 | Psy 7350 7300 7250 7200 »
   Un niveau introuvable est omis ; sans Clôture ni Pivot, on ne rend rien (pas de ligne fausse). */
const ETIQ = [['Clôture', 'Clôture'], ['POC', 'POC'], ['Résistance 2', 'R2'], ['Résistance 1', 'R1'], ['Pivot', 'Pivot'], ['Support 1', 'S1'], ['Support 2', 'S2']];

const nombre = (s) => {
  const t = String(s || '').replace(/&nbsp;| | |\s/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? String(Number(t)) : null;
};
const texte = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();

export function extraireNiveaux(html, jour) {
  const i = html.indexOf('Zones à surveiller');
  if (i < 0) return null;
  const bloc = html.slice(i, html.indexOf('VIX', i) > 0 ? html.indexOf('VIX', i) : i + 20000);
  const vals = {};
  for (const tr of bloc.split(/<tr[\s>]/i)) {
    const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => texte(m[1]));
    if (tds.length < 2) continue;
    const e = ETIQ.find(([lib]) => tds[0].toLowerCase() === lib.toLowerCase());
    const v = e && nombre(tds[1]); // colonne ES
    if (e && v) vals[e[1]] = v;
  }
  if (!vals['Clôture'] || !vals.Pivot) return null;
  const psy = (bloc.match(/Niveaux psychologiques\s*<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i) || [])[1];
  const psyVals = psy ? texte(psy).split('·').map(nombre).filter(Boolean) : [];
  const [a, m, d] = String(jour).split('-');
  const parts = [`${d}/${m}`, ...ETIQ.filter(([, c]) => vals[c]).map(([, c]) => `${c} ${vals[c]}`)];
  if (psyVals.length) parts.push('Psy ' + psyVals.join(' '));
  return { jour, ligne: parts.join(' | '), niveaux: vals, psy: psyVals, annee: a };
}

