/* IMPORT TRADOVATE (Manu, 22/12/2026) : un bouton à côté de l import CSV, dans le Journal des trades.
   Il marche si le serveur répond « disponible » : tous les comptes actifs, le 04/01/2027 (Manu 29/12). Sinon les boutons
   restent grisés, « Bientôt disponible » dedans (Manu 23/12 18h38).
   Il ouvre l extension Chrome « Journal Trader 360 » ; le membre se connecte à Tradovate ou à TopstepX, choisit la période et
   autorise. Cette autorisation suffit (Manu 22/12) : les trades nouveaux s ajoutent tout seuls quand chaque compte est
   reconnu par son numéro. Seul un compte non reconnu fait poser la question « dans quel compte ? ». */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(action, corps) {
    const { data } = await window.supabaseClient.auth.getSession();
    const jeton = data && data.session && data.session.access_token;
    if (!jeton) throw new Error('Session expirée, reconnecte-toi.');
    const r = await fetch('/api/tradovate?action=' + action, { method: corps ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'réponse ' + r.status);
    return d;
  }
  const pl = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
  const dollars = (n) => (n < 0 ? '−' : '+') + Math.abs(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const argent = (n) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  let boite = null; let P = 'Tradovate'; // la plateforme en cours : Tradovate ou TopstepX
  let version = ''; let recu = null; let liens = {}; let occupe = false; let fait = '';

  // ── Le dialogue avec l extension
  const dire = (type, plus) => window.postMessage({ source: 't360-journal', type, ...plus }, location.origin);
  const presente = () => new Promise((ok) => {
    const f = (e) => { if (e.source === window && e.data && e.data.source === 't360-extension' && e.data.type === 'present') { version = String(e.data.version || ''); fin(true); } };
    const t = setTimeout(() => fin(false), 700);
    const fin = (v) => { clearTimeout(t); window.removeEventListener('message', f); ok(v); };
    window.addEventListener('message', f); dire('presence');
  });
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.source !== 't360-extension') return;
    if (e.data.type === 'ouvert' && !e.data.ok) cadre('<p class="err">' + P + ' n’a pas pu s’ouvrir. Recharge la page et recommence.</p>', FERMER);
    if (e.data.type === 'trades') { recu = e.data.comptes; P = recu.some((c) => c.plateforme === 'topstepx') ? 'TopstepX' : 'Tradovate'; liens = {}; fait = ''; montrer(); apercu(); }
  });

  function montrer() {
    if (!boite) {
      const st = document.createElement('style');
      st.textContent = '#itv{border:1px solid rgba(212,175,55,.35);border-radius:16px;padding:22px;width:min(560px,calc(100vw - 32px));max-height:85vh;overflow:auto;background:#121419;color:#f2f2f2;font:15px/1.5 Inter,sans-serif}#itv::backdrop{background:rgba(0,0,0,.6)}#itv h3{margin:0 0 12px;font-size:18px;font-weight:700;color:#f2f2f2}#itv article{border-top:1px solid #2b303b;padding:14px 0 6px}#itv h4{margin:0 0 6px;font:600 14px/1.4 "JetBrains Mono",monospace;color:#d4af37}#itv label span{display:block;font-size:13px;color:#b9bdc6;margin-bottom:6px}#itv select{width:100%;min-height:44px;border-radius:10px;border:1px solid #3a3f4b;background:#1b1e25;color:#f2f2f2;padding:0 10px;font-size:16px}#itv table{width:100%;border-collapse:collapse;margin:8px 0;font:13px/1.3 "JetBrains Mono",monospace;font-feature-settings:"tnum" 1}#itv td{padding:6px 4px;border-top:1px solid #22262f;color:#f2f2f2;text-align:right;background:none}#itv td:nth-child(-n+2){text-align:left}#itv summary{cursor:pointer;min-height:32px;color:#e8c766}#itv .itv-b{display:flex;gap:10px;margin-top:18px}#itv button{flex:1;min-height:44px;border-radius:10px;border:1px solid #3a3f4b;background:transparent;color:#f2f2f2;font-weight:600;cursor:pointer}#itv button.or{background:#d4af37;border-color:#d4af37;color:#14110a}#itv a.or{flex:1;display:flex;align-items:center;justify-content:center;min-height:44px;padding:0 10px;border-radius:10px;background:#d4af37;color:#14110a;font-weight:600;text-decoration:none;text-align:center}#itv ol{margin:8px 0;padding-left:20px;list-style:decimal}#itv li{margin:6px 0;font-size:14px;color:#f2f2f2;overflow-wrap:anywhere}#itv button[disabled]{opacity:.45;cursor:default}#itv p{margin:6px 0}#itv .petit{font-size:13px;color:#b9bdc6}#itv .err{color:#ff9d9d}';
      document.head.appendChild(st);
      boite = document.createElement('dialog'); boite.id = 'itv'; boite.setAttribute('aria-label', 'Import de trades');
      document.body.appendChild(boite);
      boite.addEventListener('click', (e) => {
        if (e.target.closest('[data-itv-fermer]')) boite.close();
        else if (e.target.closest('[data-itv-recharger]')) location.reload();
        else if (e.target.closest('[data-itv-ouvrir]')) { P = e.target.closest('[data-itv-ouvrir]').dataset.itvOuvrir; dire('ouvrir', { plateforme: P.toLowerCase() }); attente(); }
        else if (e.target.closest('[data-itv-ajouter]')) apercu(true);
      });
      boite.addEventListener('change', (e) => { const s = e.target.closest('select[data-tv]'); if (!s) return; if (s.value) liens[s.dataset.tv] = Number(s.value); else liens[s.dataset.tv] = 0; apercu(); });
    }
    if (!boite.open) boite.showModal();
  }
  const cadre = (html, boutons) => { boite.innerHTML = '<h3>Import ' + P + '</h3><div aria-live="polite">' + html + '</div><div class="itv-b">' + boutons + '</div>'; };
  const FERMER = '<button type="button" data-itv-fermer>Fermer</button>';
  const attente = () => cadre('<p>' + P + ' est ouvert dans un autre onglet.</p><p class="petit">Connecte-toi si besoin, choisis la période et autorise l’import. Garde cet onglet ouvert, tes trades arriveront ici.</p>', FERMER);

  // Un bouton par plateforme (Manu 22/12 23h51). Couleurs du logo : bleu Tradovate, blanc et noir TopstepX.
  const PLATEFORMES = {
    Tradovate: { logo: '/assets/marque/tradovate-rond.png', style: 'background:#056DFF !important;border-color:#056DFF !important;color:#fff !important' },
    TopstepX: { logo: '/assets/marque/topstepx-rond.png', style: 'background:#fff !important;border-color:#000 !important;color:#000 !important' },
  };
  const connaitTopstep = () => (([x, y]) => x > 0 || y >= 13)(version.split('.').map(Number)); // depuis la 0.13.0
  // En attendant la boutique Chrome, l extension s installe par un fichier (Manu 29/12). Dossier fixe, jamais Téléchargements (22/12).
  // Quand Google accepte : remplacer ZIP et INSTALLER par le lien de la boutique.
  const ZIP = '/assets/extension/Extension_Journal.zip';
  const MAC = /Mac/.test(navigator.platform);
  const INSTALLER = '<p>L’extension « Journal Trader 360 » ne répond pas.</p><p class="petit">Tu viens de l’installer ? Recharge simplement cette page.</p>'
    + '<p><b>Première fois ? Elle s’installe une seule fois, dans Chrome sur ordinateur.</b></p><ol>'
    + '<li>Télécharge l’extension avec le bouton doré.</li>'
    + (MAC ? '<li>Double-clique sur le fichier zip. Dans ton dossier de départ, crée un dossier Trader360 et glisse Extension_Journal dedans.</li>'
      : '<li>Clic droit sur le fichier zip, « Extraire tout ». Remplace l’emplacement proposé par C:\\Trader360 et clique sur « Extraire ».</li>')
    + '<li>Dans la barre d’adresse de Chrome, tape chrome://extensions. Allume « Mode développeur » en haut à droite.</li>'
    + '<li>Clique sur « Charger l’extension non empaquetée » et choisis le dossier Extension_Journal.</li>'
    + '<li>Recharge cette page.</li></ol><p class="petit">Garde ce dossier à sa place, sinon l’extension s’arrête.</p>';
  async function ouvrir(nom) {
    montrer(); recu = null; P = nom;
    const la = await presente();
    if (la && P === 'TopstepX' && !connaitTopstep()) cadre('<p>Ton extension « Journal Trader 360 » ne connaît pas encore TopstepX.</p><p class="petit">Mets-la à jour, puis recharge cette page.</p>', FERMER);
    else if (la) cadre('<p>' + P + ' s’ouvre, ou revient devant s’il est déjà ouvert. Tu choisis la période et tu autorises l’import de tes trades.</p><p class="petit">Les nouveaux trades s’ajouteront tout seuls à ton journal. Ceux qui y sont déjà ne seront pas ajoutés deux fois.</p>', FERMER + '<button type="button" class="or" style="' + PLATEFORMES[P].style.replace(/border-color:#000/, 'border-color:#fff') + '" data-itv-ouvrir="' + P + '">Ouvrir ' + P + '</button>');
    else cadre(matchMedia('(pointer:coarse)').matches ? '<p>L’import se fait sur ordinateur, avec Chrome.</p>' : INSTALLER, FERMER + '<button type="button" data-itv-recharger>Recharger la page</button><a class="or" href="' + ZIP + '" download>Télécharger l’extension</a>');
  }

  function ligne(t) {
    return '<tr><td>' + esc(t.trade_date.slice(8, 10) + '/' + t.trade_date.slice(5, 7) + ' ' + t.entry_time.slice(11, 16)) + '</td><td>' + esc(t.quantity + ' ' + t.instrument + ' ' + t.type) + '</td><td>' + esc(t.entry_price) + '</td><td>' + esc(t.exit_price) + '</td><td>' + (t.manual_pnl == null ? '' : dollars(t.manual_pnl)) + '</td></tr>';
  }
  // Un compte est sûr quand son numéro est sur la fiche du journal, ou qu il a déjà été importé
  const sur = (c) => (c.raison === 'numero' || c.raison === 'deja_importe') && c.compte_journal;
  function bilan(d, ajoutes) {
    const nomDe = (id) => (d.comptes_journal.find((j) => j.id === id) || {}).nom || '';
    return '<p><b>' + (ajoutes ? pl(ajoutes, 'trade') + (ajoutes > 1 ? ' ajoutés' : ' ajouté') + ' à ton journal.' : 'Ton journal est à jour, rien à ajouter.') + '</b></p>'
      + d.comptes.map((c) => { const la = c.deja + c.deja_saisis;
        return '<article><h4>' + esc(c.compte_journal ? nomDe(c.compte_journal) : c.nom) + '</h4><p>' + (c.neufs.length ? pl(c.neufs.length, 'nouveau trade').replace('nouveau trades', 'nouveaux trades') : 'Aucun nouveau trade') + (la ? ', ' + la + ' déjà dans ton journal' : '') + '.</p>'
          + (c.neufs.length && c.frais_reels ? '<p class="petit">Frais réels ' + argent(c.total_frais) + ', résultat net <b>' + dollars(c.total_net) + '</b>.</p>' : '')
          + alertes(c) + '</article>'; }).join('');
  }
  const alertes = (c) => (c.a_verifier.length ? '<p class="err">' + pl(c.a_verifier.length, 'trade') + ' ressemble' + (c.a_verifier.length > 1 ? 'nt' : '') + ' à un trade déjà noté, avec une différence. Pas ajouté' + (c.a_verifier.length > 1 ? 's' : '') + ', à vérifier.</p><table>' + c.a_verifier.map(ligne).join('') + '</table>' : '')
    + (c.ouverts.length ? '<p class="err">' + esc(c.ouverts.join(', ')) + ' : une position chevauche cette période. Recommence position fermée, ou sur une période plus longue.</p>' : '')
    + c.ecarts.map((e) => '<p class="err">' + esc(e.contrat) + ' : le résultat ne tombe pas juste avec ' + P + '. Rien n’est importé pour ce contrat.</p>').join('');
  async function apercu(confirmer) {
    if (!recu || occupe) return;
    occupe = true;
    cadre('<p>' + (confirmer ? 'Ajout de tes trades…' : 'Tri de tes trades…') + '</p>', FERMER);
    try {
      const d = await api('tv-import', { comptes: recu, liens: Object.fromEntries(Object.entries(liens).filter(([, v]) => v)), confirmer: !!confirmer });
      if (confirmer) {
        recu = null;
        cadre('<p><b>' + pl(d.ajoutes, 'trade') + (d.ajoutes > 1 ? ' ajoutés' : ' ajouté') + '</b> à ton journal.</p>', FERMER);
        if (typeof window.refreshAllModules === 'function') window.refreshAllModules();
        return;
      }
      // Chaque compte reconnu s ajoute tout de suite. Un compte inconnu à côté ne bloque plus les autres (Manu 22/12 20h03).
      const nouveaux = d.comptes.filter((c) => c.neufs.length);
      const surs = nouveaux.filter(sur); const cibles = surs.map((c) => c.compte_journal);
      if (!Object.keys(liens).length && !fait && new Set(cibles).size === cibles.length && (surs.length || !nouveaux.length)) {
        let n = 0;
        if (surs.length) n = (await api('tv-import', { comptes: recu, liens: Object.fromEntries(surs.map((c) => [c.nom, c.compte_journal])), confirmer: true })).ajoutes;
        if (n && typeof window.refreshAllModules === 'function') window.refreshAllModules();
        const reste = nouveaux.filter((c) => !surs.includes(c)).map((c) => c.nom);
        if (!reste.length) { recu = null; cadre(bilan(d, n), FERMER); return; }
        fait = bilan({ ...d, comptes: d.comptes.filter((c) => !reste.includes(c.nom)) }, n) + '<p><b>Il reste à choisir où ranger ' + (reste.length > 1 ? 'ces comptes' : 'ce compte') + '.</b></p>';
        recu = recu.filter((c) => reste.includes(c.compte)); d.comptes = d.comptes.filter((c) => reste.includes(c.nom));
      }
      let total = 0; let manque = false;
      const h = d.comptes.map((c) => {
        if (liens[c.nom] === undefined && c.compte_journal) liens[c.nom] = c.compte_journal;
        const ignore = !liens[c.nom];
        if (!ignore) total += c.neufs.length; else if (c.neufs.length) manque = true;
        const dejaLa = c.deja + c.deja_saisis;
        return '<article><h4>' + esc(c.nom) + '</h4>'
          + (c.lus || c.ouverts.length ? '' : '<p class="petit">Aucun trade sur cette période.</p>')
          + (c.lus ? '<label><span>' + (c.raison === 'numero' ? 'Compte reconnu grâce à son numéro' : c.raison === 'trades_retrouves' ? 'Compte reconnu grâce aux trades déjà notés' : c.raison === 'deja_importe' ? 'Compte déjà relié' : 'Dans quel compte du journal ?') + '</span><select data-tv="' + esc(c.nom) + '"><option value="">Ne pas importer</option>' + d.comptes_journal.map((j) => '<option value="' + esc(j.id) + '"' + (j.id === liens[c.nom] ? ' selected' : '') + '>' + esc(j.nom) + (j.actif ? '' : ' (décoché)') + '</option>').join('') + '</select></label>' : '')
          + (c.lus && !ignore ? '<p>' + (c.neufs.length ? '<b>' + pl(c.neufs.length, 'trade') + ' à ajouter</b>' : 'Rien à ajouter, ce compte est à jour') + (dejaLa ? ', ' + dejaLa + ' déjà dans ton journal' : '') + '.</p>' : '')
          + (c.neufs.length && !ignore ? '<details' + (c.neufs.length <= 6 ? ' open' : '') + '><summary>Voir les trades</summary><table>' + c.neufs.map(ligne).join('') + '</table></details>' : '')
          + (c.a_verifier.length && !ignore ? '<p class="err">' + pl(c.a_verifier.length, 'trade') + ' ressemble' + (c.a_verifier.length > 1 ? 'nt' : '') + ' à un trade déjà noté, avec une différence. Pas ajouté' + (c.a_verifier.length > 1 ? 's' : '') + ', à vérifier.</p><table>' + c.a_verifier.map(ligne).join('') + '</table>' : '')
          + (c.ouverts.length ? '<p class="err">' + esc(c.ouverts.join(', ')) + ' : une position chevauche cette période. Recommence position fermée, ou sur une période plus longue.</p>' : '')
          + (c.frais_reels && c.neufs.length && !ignore ? '<p class="petit">Frais réels relevés dans ' + P + ' : ' + argent(c.total_frais) + '. Résultat net : <b>' + dollars(c.total_net) + '</b>.</p>' : '')
          + c.ecarts.map((e) => '<p class="err">' + esc(e.contrat) + ' : le résultat ne tombe pas juste avec ' + P + '. Rien n’est importé pour ce contrat.</p>').join('')
          + (!ignore ? c.reglages.map((r) => '<p class="petit">Frais ' + esc(r.instrument) + ' sur la fiche du compte : ' + (r.regle === null ? 'aucun' : argent(r.regle)) + ', ' + P + ' prélève ' + argent(r.reel) + ' par contrat aller-retour.</p>').join('') : '')
          + (c.frais_differents.length && !ignore ? '<p class="err">' + pl(c.frais_differents.length, 'trade') + ' déjà noté' + (c.frais_differents.length > 1 ? 's ont' : ' a') + ' d’autres frais que ' + P + '. Rien n’est modifié.</p>' : '')
          + (c.sans_frais && !ignore ? '<p class="petit">Certains frais ne sont pas réglés sur ce compte, ils seront à zéro.</p>' : '') + '</article>';
      }).join('');
      const vals = d.comptes.filter((c) => liens[c.nom] && c.neufs.length).map((c) => liens[c.nom]);
      const double = new Set(vals).size !== vals.length;
      cadre(fait + h + (double ? '<p class="err" role="alert">Deux comptes ' + P + ' vont dans le même compte du journal. Choisis-en deux différents.</p>' : '') + (manque && !double ? '<p class="petit">Un compte sans choix ne sera pas importé.</p>' : ''),
        FERMER + (total ? '<button type="button" class="or" data-itv-ajouter' + (double ? ' disabled' : '') + '>Ajouter ' + pl(total, 'trade') + '</button>' : ''));
    } catch (e) { cadre('<p class="err">L’import n’a pas marché. ' + esc(e.message) + '</p>', FERMER); } finally { occupe = false; }
  }

  // Dans « Ajouter une séance », sous la checklist (Manu 23/12 19h58 à 20h00) : « Importer Tradovate » et « Importer
  // TopstepX ». Grisés, « Bientôt disponible », comme dans le Journal des trades. Avec l import, aux couleurs des marques :
  // un clic lance la synchronisation et les trades arrivent sous le texte de la séance.
  let importOuvert = false;
  function blocsSeance() {
    const z = document.getElementById('jqPlateformes'); if (!z) return;
    z.innerHTML = Object.keys(PLATEFORMES).map((nom) => '<button type="button" class="jq-pf jq-pf--' + (importOuvert ? nom.toLowerCase() : 'bientot') + '" data-pf="' + nom + '"' + (importOuvert ? '' : ' disabled') + '><img src="' + PLATEFORMES[nom].logo + '" alt="" width="26" height="26"><span>Importer ' + nom + (importOuvert ? '' : '<small>Bientôt disponible</small>') + '</span></button>').join('');
    z.onclick = (e) => { const a = e.target.closest('[data-pf]'); if (a && importOuvert) ouvrir(a.dataset.pf); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', blocsSeance); else blocsSeance();

  // On attend la connexion du membre aussi longtemps qu il faut (avant, le bouton abandonnait après 60 secondes)
  let essais = 0;
  function bientot(csv) {
    for (const nom of Object.keys(PLATEFORMES)) {
      const b = document.createElement('button');
      b.type = 'button'; b.disabled = true; b.id = 'itvBouton' + (nom === 'Tradovate' ? '' : nom); b.className = csv.className + ' itv-bientot';
      b.innerHTML = LOGO(nom, 'width:20px;height:20px') + '<span>Import ' + nom + '<small>Bientôt disponible</small></span>';
      csv.insertAdjacentElement('afterend', b);
    }
  }
  // Logos fournis par Manu (fichiers du 22/12), jamais redessinés : le X vient de son image TopstepX, posé dans un rond.
  const LOGO = (nom, style) => '<img src="' + PLATEFORMES[nom].logo + '" alt="" style="' + style + '">';
  const t = setInterval(async () => {
    const csv = document.querySelector('button[onclick="showImportCSVModal()"]');
    if (document.getElementById('itvBouton')) { clearInterval(t); return; }
    if (!csv || !window.currentUser || !window.supabaseClient || occupe) return;
    occupe = true;
    try {
      const ouvert = (await api('tv-etat')).disponible;
      clearInterval(t);
      importOuvert = ouvert; blocsSeance();
      if (!ouvert) { bientot(csv); return; }
      // Dans le Journal des trades, et en rond à côté du pignon du calendrier (Manu 22/12 19h15)
      const pignon = document.querySelector('button.cal-tete__ico[onclick="toggleCalendarSettings()"]');
      for (const nom of Object.keys(PLATEFORMES)) {
        const suite = nom === 'Tradovate' ? '' : nom;
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'itvBouton' + suite; b.className = csv.className; b.innerHTML = LOGO(nom, 'width:20px;height:20px;display:inline-block;vertical-align:-4px;' + 'margin-right:8px') + 'Import ' + nom;
        b.style.cssText = PLATEFORMES[nom].style; b.addEventListener('click', () => ouvrir(nom));
        csv.insertAdjacentElement('afterend', b); // TopstepX se place entre le CSV et Tradovate (Manu 22/12 23h58)
        if (!pignon) continue;
        const r = document.createElement('button');
        r.type = 'button'; r.id = 'itvRond' + suite; r.className = 'cal-tete__ico'; r.title = 'Import ' + nom; r.setAttribute('aria-label', 'Import ' + nom);
        r.style.cssText = 'padding:0;overflow:hidden'; r.innerHTML = LOGO(nom, 'width:100%;height:100%;display:block');
        r.addEventListener('click', () => ouvrir(nom)); pignon.insertAdjacentElement('afterend', r); // même ordre au calendrier : TopstepX puis Tradovate (Manu 23/12 0h05)
      }
      // Ronds du calendrier : au choix de chacun dans la roue, éteints par défaut (Manu 23/12 17h25). Le Journal des trades garde ses boutons.
      document.querySelectorAll('[data-import-calendrier]').forEach((l) => { l.style.display = ''; });
      if (window.appliquerImportsCalendrier) window.appliquerImportsCalendrier();
      dire('pret'); // l extension sait que le journal est prêt, et remet les trades lus en attente
    } catch (e) { console.warn('[IMPORT TRADOVATE]', e.message); essais += 1; if (essais > 5) clearInterval(t); } finally { occupe = false; }
  }, 1000);
})();
