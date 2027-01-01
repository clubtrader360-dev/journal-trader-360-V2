/**
 * MON ESPACE AMBASSADEUR (Emmanuel, 31/12/2026, 11h42 à 11h50), ouvert depuis le menu du profil.
 * Repris des meilleurs espaces de parrainage : Rewardful (en attente, à payer, versé), Dub (la date où
 * chaque commission se débloque), Stripe (le détail au clic, sans quitter la liste).
 *
 * ⛔ Tout vient du serveur déjà filtré sur le compte connecté : cette page n'envoie aucun numéro
 * d'ambassadeur et ne reçoit que le prénom et l'initiale des filleuls.
 */
(function () {
  const S = { d: null, ouvert: new Set(), erreur: '', envoi: false, message: '', exemple: 'plusieurs', retour: null };
  const POIDS = 3 * 1024 * 1024;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => { const v = Number(n || 0); return v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: Math.round(v * 100) % 100 ? 2 : 0 }); };
  const date = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
  const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    retour: SVG('<path d="M15 5l-7 7 7 7"/>'), copier: SVG('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
    gens: SVG('<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c.8-3.6 3.4-5.4 6.2-5.4s5.400 1.800 6.200 5.400"/><path d="M16 5.200a3.200 3.200 0 0 1 0 5.900M18 14.900c1.700.7 2.800 2.400 3.200 5.100"/>'),
    attente: SVG('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'), payer: SVG('<rect x="3" y="6" width="18" height="13" rx="2.500"/><path d="M3 10.500h18M7 15h3"/>'),
    versee: SVG('<circle cx="12" cy="12" r="8.500"/><path d="M8.300 12.300l2.600 2.600 4.900-5.300"/>'), fleche: SVG('<path d="M9 6l6 6-6 6"/>'), pdf: SVG('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 13h5M10 16.500h5"/>'),
  };

  async function api(action, corps) {
    const { data } = await window.supabaseClient.auth.getSession(); const jeton = data && data.session && data.session.access_token;
    const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ action, ...(corps || {}) }) });
    const c = await r.json().catch(() => ({}));
    if (!r.ok || !c.ok) throw new Error(r.status < 500 && c.motif ? c.motif : 'Ça n’a pas marché. Réessaie dans un instant.');
    return c.resultat;
  }

  function page() {
    let el = document.getElementById('t360Ambassadeur');
    if (el) return el;
    el = document.createElement('div'); el.id = 't360Ambassadeur'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ambTitre'); el.tabIndex = -1;
    document.body.appendChild(el);
    el.addEventListener('click', clic); el.addEventListener('change', (e) => { if (e.target.matches('[data-amb-fichier]')) deposer(e.target.files && e.target.files[0]); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) fermer(); });
    return el;
  }

  const ETATS = { 'actif': 'ok', 'en pause': 'pause', 'terminé': 'fin', 'à payer': 'ok', 'versée': 'fait', 'en attente': 'pause', 'retirée': 'fin', 'sans commission': 'fin' };
  const pastille = (e) => `<span class="amb-etat amb-etat--${ETATS[e] || 'fin'}">${esc(e[0].toUpperCase() + e.slice(1))}</span>`;

  function versement(d) {
    const input = `<input type="file" accept="application/pdf,.pdf" data-amb-fichier hidden ${S.envoi ? 'disabled' : ''}>`;
    const parti = d.parti_le ? `<p class="amb-note">Tu n’es plus membre depuis le ${date(d.parti_le)}. Ce qui est débloqué reste à toi.</p>` : '';
    if (d.facture && d.facture.mode === 'deduction') return `<div class="amb-carte amb-verse"><h2>Ton prochain versement</h2>
      <p class="amb-verse__gros">${eur(d.facture.montant)}</p>
      <p>Ta demande est bien reçue le ${date(d.facture.deposee_le)}. Cette somme sera déduite de tes prochaines mensualités.</p>
      <div class="amb-verse__actions"><label class="amb-btn amb-btn--lien">${S.envoi ? 'Envoi…' : 'Déposer une facture à la place'}${input}</label></div></div>`;
    if (d.facture) return `<div class="amb-carte amb-verse"><h2>Ton prochain versement</h2>
      <p class="amb-verse__gros">${eur(d.facture.montant)}</p>
      <p>Ta facture est bien reçue, déposée le ${date(d.facture.deposee_le)}. Le virement suit, une fois par mois.</p>
      <div class="amb-verse__actions"><button type="button" class="amb-btn" data-amb-facture="${d.facture.id}">${I.pdf}Voir ma facture</button><label class="amb-btn amb-btn--lien">${S.envoi ? 'Envoi…' : 'La remplacer'}${input}</label></div></div>`;
    const part = Math.min(100, Math.round(d.a_facturer / (d.seuil || 1) * 100));
    if (!d.ouverte) return `<div class="amb-carte amb-verse"><h2>Ton prochain versement</h2>
      <p class="amb-verse__gros">${eur(d.a_facturer)}</p>${parti}
      <div class="amb-jauge" role="img" aria-label="${eur(d.a_facturer)} sur ${eur(d.seuil)}"><i style="width:${part}%"></i></div>
      <p>${d.a_facturer > 0 ? `Encore ${eur(d.seuil - d.a_facturer)} avant de pouvoir demander ton paiement.` : `Tu peux demander ton paiement à partir de ${eur(d.seuil)} de commission débloquée.`}</p></div>`;
    // Deux façons d'être payé : une facture, ou ses mensualités quand il n'a ni micro ni société.
    const k = d.deduction; const reste = Math.round((d.a_facturer - k.montant) * 100) / 100;
    const sans = k.retard ? '<p>Une de tes mensualités est en retard. Dès qu’elle est réglée, tu peux la faire déduire ici.</p>'
      : k.montant > 0 ? `<p>On déduit <b>${eur(k.montant)}</b> de tes prochaines mensualités.${reste > 0 ? ` Il te restera ${eur(reste)} à demander, tes mensualités s’arrêtent avant.` : ''}</p>
        <div class="amb-verse__actions"><button type="button" class="amb-btn" data-amb-deduire ${S.envoi ? 'disabled' : ''}>Déduire de mes mensualités</button></div>`
        : '<p>Tu ne paies plus de mensualité chez nous. Il te faut une micro-entreprise pour être payé.</p>';
    return `<div class="amb-carte amb-verse"><h2>Ton prochain versement</h2>
      <p class="amb-verse__gros">${eur(d.a_facturer)}</p>${parti}${d.seuil_leve ? '<p class="amb-note">Les 2 ans de ton filleul sont finis, tu peux demander ce reste.</p>' : ''}
      <div class="amb-choix"><h3>J’ai une micro ou une société</h3>
        <p>Fais une facture de <b>${eur(d.a_facturer)} hors taxes</b> et dépose-la ici en PDF.</p>
        <div class="amb-verse__actions"><label class="amb-btn amb-btn--or">${I.pdf}${S.envoi ? 'Envoi…' : 'Déposer ma facture'}${input}</label><small>PDF, 3 Mo au plus</small></div></div>
      <div class="amb-choix"><h3>Je n’ai pas de société</h3>${sans}</div></div>`;
  }

  function detail(f) {
    return `<div class="amb-detail"><div class="amb-dl amb-dl--tete"><span>Paiement</span><span>Montant</span><span>Ta commission</span><span>Payable le</span><span></span></div>
      ${f.paiements.map((p) => `<div class="amb-dl"><span>${date(p.le)}</span><span data-l="Montant">${eur(p.paye)}</span><span data-l="Ta commission"><b>${eur(p.commission)}</b></span><span data-l="Payable le">${p.payable_le ? date(p.payable_le) : p.etat === 'en attente' ? 'Après son dernier paiement' : 'Rien à payer'}</span><span>${pastille(p.etat)}</span></div>`).join('')}</div>`;
  }
  function filleuls(d) {
    if (!d.filleuls.length) return `<div class="amb-carte amb-vide">${I.gens}<b>Ton premier filleul apparaîtra ici</b><p>Partage ton lien. Dès que quelqu’un s’inscrit grâce à toi, tu suis ses paiements et ta commission sur cette page.</p></div>`;
    return `<div class="amb-carte amb-liste"><h2>Tes filleuls</h2>
      <div class="amb-l amb-l--tete"><span>Filleul</span><span>Inscrit le</span><span>Formule</span><span class="n">Total payé</span><span class="n">Ta commission</span><span>État</span><span></span></div>
      ${d.filleuls.map((f, i) => `<div class="amb-f ${S.ouvert.has(i) ? 'est-ouvert' : ''}"><button type="button" class="amb-l" data-amb-filleul="${i}" aria-expanded="${S.ouvert.has(i)}">
        <span class="amb-nom">${esc(f.nom)}</span><span data-l="Inscrit le">${date(f.inscrit_le)}</span><span data-l="Formule">${esc(f.formule)}</span><span class="n" data-l="Total payé">${eur(f.paye)}</span><span class="n amb-gain" data-l="Ta commission">${eur(f.commission)}</span><span class="amb-e">${pastille(f.etat)}</span><span class="amb-ouvre">${I.fleche}</span></button>
        ${S.ouvert.has(i) ? detail(f) : ''}</div>`).join('')}</div>`;
  }
  function historique(d) {
    if (!d.versements.length) return '';
    return `<div class="amb-carte"><h2>Tes versements</h2>${d.versements.map((v) => `<div class="amb-v"><span>${date(v.verse_le)}</span><b>${eur(v.montant)}</b>${v.mode === 'deduction' ? '<small>Déduit de tes mensualités</small>' : `<button type="button" class="amb-btn amb-btn--lien" data-amb-facture="${v.id}">${I.pdf}Ma facture</button>`}</div>`).join('')}</div>`;
  }
  const NOMS = { aucun: 'Aucun filleul', un: 'Un filleul', plusieurs: 'Plusieurs filleuls', deposee: 'Facture déposée', a_deduire: 'Paiement à demander', deduction: 'Déduction demandée', fin: 'Fin des 2 ans', parti: 'Plus membre' };

  function rendre() {
    const el = page(); const d = S.d; const haut = el.querySelector('.amb-corps') ? el.scrollTop : 0;
    const c = d && d.chiffres;
    const tuile = (ic, l, v, s) => `<div class="amb-tuile">${ic}<span>${l}</span><b>${v}</b><small>${s}</small></div>`;
    el.innerHTML = `<div class="amb-haut"><button type="button" class="amb-retour" data-amb-fermer>${I.retour}Retour</button></div>
      <div class="amb-corps">
        ${d && d.exemple ? `<div class="amb-exemple"><b>Aperçu, données inventées</b>${Object.keys(NOMS).map((k) => `<button type="button" data-amb-exemple="${k}" aria-pressed="${d.exemple === k}">${NOMS[k]}</button>`).join('')}</div>` : ''}
        <h1 id="ambTitre">Mon espace <em>ambassadeur</em></h1>
        ${S.erreur ? `<div class="amb-carte amb-vide"><b>${esc(S.erreur)}</b><button type="button" class="amb-btn" data-amb-recharger>Réessayer</button></div>` : !d ? '<p class="amb-charge" role="status">Chargement…</p>' : `
        <div class="amb-lien"><span><small>Ton lien</small><b>${esc(String(d.lien).replace(/^https?:\/\/(www\.)?/, ''))}</b></span><button type="button" class="amb-btn amb-btn--or" data-amb-copier>${I.copier}<i>Copier</i></button></div>
        <p class="amb-message" role="status" aria-live="polite">${esc(S.message)}</p>
        <div class="amb-tuiles">
          ${tuile(I.gens, 'Filleuls inscrits', c.filleuls, 'grâce à ton lien')}
          ${tuile(I.attente, 'En attente', eur(c.en_attente), 'pas encore payable')}
          ${tuile(I.payer, 'À payer', eur(c.a_payer), c.a_payer < 0 ? 'déduit du prochain versement' : 'commission débloquée')}
          ${tuile(I.versee, 'Déjà versée', eur(c.versee), pluriel(d.versements.length, 'versement', 'versements'))}
        </div>
        ${filleuls(d)}
        <div class="amb-deux">${versement(d)}<div class="amb-carte amb-regle"><h2>Comment ça marche</h2><ol>${d.regle.map((r) => `<li>${esc(r)}</li>`).join('')}</ol></div></div>
        ${historique(d)}`}
      </div>`;
    el.scrollTop = haut;
  }

  async function charger() {
    S.erreur = '';
    try { S.d = await api('mon_espace_ambassadeur', { exemple: S.exemple }); } catch (e) { S.d = null; S.erreur = e.message; }
    rendre();
  }
  async function ouvrir() {
    const el = page(); S.retour = document.activeElement; S.message = ''; S.ouvert.clear();
    el.hidden = false; document.documentElement.classList.add('amb-ouvert'); rendre(); el.scrollTop = 0; el.focus({ preventScroll: true });
    await charger();
  }
  function fermer() {
    page().hidden = true; document.documentElement.classList.remove('amb-ouvert');
    if (S.retour && S.retour.isConnected && S.retour.focus) S.retour.focus({ preventScroll: true });
  }
  async function deposer(fichier) {
    if (!fichier || S.envoi) return;
    if (!/\.pdf$/i.test(fichier.name) && fichier.type !== 'application/pdf') { S.message = 'Ta facture doit être un fichier PDF.'; return rendre(); }
    if (fichier.size > POIDS) { S.message = 'Ta facture dépasse 3 Mo. Réduis-la, puis recommence.'; return rendre(); }
    S.envoi = true; S.message = ''; rendre();
    try {
      const contenu = await new Promise((ok, ko) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1]); l.onerror = () => ko(new Error('Ce fichier ne s’ouvre pas.')); l.readAsDataURL(fichier); });
      S.d = await api('deposer_facture_ambassadeur', { nom: fichier.name, contenu }); S.message = 'Ta facture est déposée.';
    } catch (e) { S.message = e.message; }
    S.envoi = false; rendre();
  }
  async function deduire() {
    if (S.envoi) return;
    S.envoi = true; S.message = ''; rendre();
    try { S.d = await api('deduire_commission_ambassadeur'); S.message = 'Ta demande est envoyée.'; } catch (e) { S.message = e.message; }
    S.envoi = false; rendre(); page().querySelector('.amb-message').scrollIntoView({ block: 'center' });
  }
  async function voirFacture(id) {
    // L'onglet s'ouvre dans le geste, sinon le téléphone le bloque. Dans l'appli installée, il n'y en a pas : même fenêtre.
    const w = window.open('', '_blank');
    try { const r = await api('facture_ambassadeur', { id }); if (r.exemple) { if (w) w.close(); S.message = 'Aperçu, il n’y a pas de vraie facture à ouvrir.'; return rendre(); } if (w) { w.opener = null; w.location.href = r.lien; } else location.href = r.lien; }
    catch (e) { if (w) w.close(); S.message = e.message; rendre(); }
  }
  async function copier(b) {
    try { await navigator.clipboard.writeText(S.d.lien); const t = b.querySelector('i'); t.textContent = 'Copié'; setTimeout(() => { t.textContent = 'Copier'; }, 1800); }
    catch { S.message = `Copie ce lien à la main, ${S.d.lien}`; rendre(); }
  }
  function clic(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-amb-fermer')) return fermer();
    if (b.hasAttribute('data-amb-copier')) return copier(b);
    if (b.hasAttribute('data-amb-recharger')) { S.erreur = ''; rendre(); return charger(); }
    if (b.hasAttribute('data-amb-deduire')) return deduire();
    if (b.dataset.ambExemple) { S.exemple = b.dataset.ambExemple; S.ouvert.clear(); S.message = ''; return charger(); }
    if (b.dataset.ambFacture) return voirFacture(Number(b.dataset.ambFacture));
    if (b.dataset.ambFilleul) { const i = Number(b.dataset.ambFilleul); if (S.ouvert.has(i)) S.ouvert.delete(i); else S.ouvert.add(i); rendre(); const n = page().querySelector(`[data-amb-filleul="${i}"]`); if (n) n.focus({ preventScroll: true }); }
  }
  window.EspaceAmbassadeur = { ouvrir, fermer };
})();
