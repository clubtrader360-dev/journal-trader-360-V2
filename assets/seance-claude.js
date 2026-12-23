/* ÉTOILE CLAUDE SUR LES SÉANCES DU JOURNAL (Manu, 23/12/2026, 11h49)
   « Que pour Emmanuel et que pour Nadir pour l'instant ». Un appui ouvre Claude avec le récit de la séance, les trades
   du jour et l'autorisation d'écrire. Aucun appel payant : c'est l'application Claude, avec son accès à la base.
   Garde-fous dans le message : seuls les trades listés, seules les cases vides, jamais un prix, une quantité, des frais
   ou un résultat, jamais une valeur devinée. */
(function () {
  'use strict';
  const QUI = { '8385d4c3-904f-4a0f-a620-3de0a708c642': 'Emmanuel', '0d9561c8-d909-4de2-802c-616a3397a499': 'Nadir' };
  const moi = () => (window.currentUser && window.currentUser.uuid) || '';
  const vide = (v) => v == null || v === '' || v === 'N/A' || v === 'Non spécifié' || (Array.isArray(v) && !v.length) || v === '[]';
  function manque(t) {
    const l = [];
    if (vide(t.setup)) l.push('setup'); if (vide(t.protections)) l.push('protections');
    if (vide(t.stopLoss) || !Number(t.stopLoss)) l.push('stop_loss'); if (vide(t.takeProfit) || !Number(t.takeProfit)) l.push('take_profit');
    if (vide(t.notes)) l.push('notes');
    return l;
  }
  function message(e, trades) {
    const qui = QUI[moi()];
    const tete = `Séance du ${e.entry_date} dans le journal Trader 360, compte de ${qui}.\n\n`
      + `Rapproche mon récit de mes trades et complète ce qui manque dans le journal. Je t'autorise à écrire directement dans la base Supabase du journal (projet zgihbpgoorymomtsbxpz), avec ces limites :\n`
      + `- table trades, seulement les id listés plus bas, avec user_id = ${moi()}\n`
      + `- seulement les colonnes setup, protections, trade_trend_type, stop_loss, take_profit, theoretical_r, is_methode, is_hors_methode, notes, type, et seulement si la case est vide (« Non spécifié » compte comme vide). Pour type, tu peux seulement ajouter le RR atteint (voir plus bas), jamais changer le sens\n`
      + `- jamais un prix, une quantité, une heure, des frais ou un résultat\n`
      + `- table journal_entries, id ${e.id} : tu peux compléter positive_points et errors_committed, sans toucher à mon texte\n`
      + `- relis chaque trade dans la base avant d'écrire\n\n`
      + `Valeurs admises :\n- setup : Retournement, Pullback, Cassure, Ordre limite, Range (plusieurs séparées par « , »)\n`
      + `- protections (tableau JSON écrit en texte) : Extrémité bougie, VWAP, MM20, Pivot, Clôture veille, Liquidité 30m/H1/H4, Liquidité 1m, Liquidité 5m\n`
      + `- trade_trend_type : Tendance, Contre-tendance, Neutre\n`
      + `- type, si je dis que RR1 ou RR2 est atteint : Long (RR1 atteint), Long (RR2 atteint), Short (RR1 atteint), Short (RR2 atteint)\n`
      + `- stop_loss : si je donne mon risque en points, calcule-le depuis le prix d'entrée\n`
      + `- theoretical_r : le RR théorique, en nombre (exemple 1)\n`
      + `- notes : une ligne par point, zone, protection, sortie, leçon, avec mes mots\n\n`
      + `Un même trade peut exister sur plusieurs comptes (même heure, même sens) : complète-les tous pareil. Si tu n'es pas sûr de quel trade je parle, ou si je n'ai pas donné l'information, n'invente rien et pose-moi la question. À la fin, liste ce que tu as écrit, trade par trade, et ce qui manque encore.\n\n`;
    const ck = window.etatChecklistDuJour && window.etatChecklistDuJour(e.entry_date);
    const cr = window.creneauSeance ? window.creneauSeance(e) : '';
    const recit = (cr ? `Créneau de la séance : ${cr}. Mon récit parle d'abord des trades de ce créneau.\n\n` : '') + `MON RÉCIT\n${String(e.content || '').trim().slice(0, 4500)}\n`
      + (ck ? `${ck.t}\n` : '')
      + (e.emotion_before || e.emotion_after ? `Émotions : ${[e.emotion_before, e.emotion_after].filter(Boolean).join(' puis ')}\n` : '')
      + [e.image_url, e.image_url_2].filter(Boolean).map((u, i) => `Image ${i + 1} : ${u}\n`).join('') + '\n';
    let liste = `MES TRADES DU JOUR (${trades.length}), heures du journal\n`; const max = 11500 - tete.length - recit.length; let mis = 0;
    for (const t of trades) {
      const l = `id ${t.id} | ${t.accountName || ''} | ${t.entryTime} à ${t.exitTime} | ${t.symbol} ${t.type || t.direction || ''} x${t.quantity} | ${t.entryPrice} vers ${t.exitPrice} | ${Number(t.pnl || 0).toFixed(2)} $ | manque : ${manque(t).join(', ') || 'rien'}\n`;
      if (liste.length + l.length > max) break; liste += l; mis++;
    }
    if (mis < trades.length) liste += `Il en reste ${trades.length - mis} : lis-les dans la table trades (trade_date = ${e.entry_date}, même user_id), les mêmes règles valent pour eux.\n`;
    if (!trades.length) liste += 'Aucun trade importé ce jour-là. Dis-le moi, ne crée aucun trade.\n';
    return tete + recit + liste;
  }
  window.SeanceClaude = {
    get icone() { return (window.T360Claude && window.T360Claude.icone) || ''; },
    autorise: () => !!QUI[moi()] && !(window.CoachView && window.CoachView.isActive()) && !!window.T360Claude,
    message, envoyer: (e, trades) => window.T360Claude.ouvrir(message(e, trades)),
  };
})();
