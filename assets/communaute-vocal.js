/* LES MESSAGES VOCAUX (16/12/2026, Nadir : « laisse la possibilité de faire des vocaux »).
 *
 * Un bouton micro à côté du champ d écriture. Un appui lance l enregistrement : une barre remplace
 * le champ, avec le temps qui défile, « Annuler » et « Envoyer ». Envoyer dépose le son dans le
 * stockage (communaute-fichiers/membres/<moi>/…, même règle que les photos) et publie le message.
 * 3 minutes au plus. Inspiration : les notes vocales de WhatsApp et de Discord mobile.
 *
 * Formats : Chrome et Android enregistrent en WebM/Opus, Safari (iPhone, Mac) en MP4/AAC. Chacun
 * relit l autre sans souci dans les navigateurs récents. Rien n est envoyé tant qu on n a pas
 * appuyé sur Envoyer ; Annuler coupe le micro et jette l enregistrement.
 */
(function () {
  'use strict';
  const MAX_S = 180;
  const V = { rec: null, flux: null, morceaux: [], debut: 0, minuteur: null, zone: null, rappel: null, type: '' };
  const possible = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function typeChoisi() {
    const c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];
    for (const t of c) { try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (e) { /* rien */ } }
    return '';
  }
  const extension = (t) => (/mp4|aac/.test(t) ? 'm4a' : /ogg/.test(t) ? 'ogg' : 'webm');

  function barre(zone) {
    let b = zone.querySelector('.cm-vocal-rec');
    if (b) return b;
    b = document.createElement('div'); b.className = 'cm-vocal-rec'; b.setAttribute('role', 'status');
    b.innerHTML = `<span class="cm-vocal-rec__point" aria-hidden="true"></span><span class="cm-vocal-rec__t" data-vocal-temps>0:00</span>
      <span class="cm-vocal-rec__aide">Enregistrement…</span>
      <button type="button" class="cm-vocal-rec__annuler" data-vocal-annuler>Annuler</button>
      <button type="button" class="cm-vocal-rec__envoyer" data-vocal-envoyer>Envoyer</button>`;
    zone.appendChild(b);
    return b;
  }

  /** Démarre l enregistrement dans la zone (le formulaire). `rappel(blob, type, duree)` à l envoi. */
  async function demarrer(zone, rappel) {
    if (V.rec) return;
    if (!possible()) { alert('Ton navigateur ne permet pas d enregistrer un vocal. Mets-le à jour, ou passe par l appli installée.'); return; }
    let flux;
    try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { alert('Le micro n est pas autorisé. Autorise-le dans les réglages du navigateur, puis réessaie.'); return; }
    V.type = typeChoisi();
    V.flux = flux; V.morceaux = []; V.zone = zone; V.rappel = rappel;
    V.rec = new MediaRecorder(flux, V.type ? { mimeType: V.type } : undefined);
    V.rec.addEventListener('dataavailable', (e) => { if (e.data && e.data.size) V.morceaux.push(e.data); });
    V.rec.start(250);
    V.debut = Date.now();
    zone.classList.add('est-vocal');
    const b = barre(zone);
    const t = b.querySelector('[data-vocal-temps]');
    V.minuteur = setInterval(() => {
      const s = (Date.now() - V.debut) / 1000;
      t.textContent = mm(s);
      if (s >= MAX_S) arreter(true);
    }, 250);
  }

  function couper() {
    clearInterval(V.minuteur); V.minuteur = null;
    if (V.flux) V.flux.getTracks().forEach((x) => x.stop());
    if (V.zone) { V.zone.classList.remove('est-vocal'); const b = V.zone.querySelector('.cm-vocal-rec'); if (b) b.remove(); }
  }

  /** Arrête ; `envoyer` = true : rend le son au rappel, sinon le jette. */
  function arreter(envoyer) {
    const rec = V.rec; if (!rec) return;
    const duree = Math.round((Date.now() - V.debut) / 1000);
    const rappel = V.rappel; const type = rec.mimeType || V.type || 'audio/webm';
    rec.addEventListener('stop', () => {
      const blob = new Blob(V.morceaux, { type });
      V.rec = null; V.morceaux = [];
      if (envoyer && blob.size && duree >= 1 && rappel) rappel(blob, type, duree, extension(type));
    }, { once: true });
    try { rec.stop(); } catch (e) { V.rec = null; }
    couper();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-vocal-annuler]')) { e.preventDefault(); arreter(false); }
    else if (e.target.closest('[data-vocal-envoyer]')) { e.preventDefault(); arreter(true); }
  });
  // On quitte la page en enregistrant : on coupe le micro, rien n est envoyé.
  window.addEventListener('pagehide', () => { if (V.rec) arreter(false); });

  window.T360Vocal = {
    possible, demarrer, arreter, enCours: () => !!V.rec, duree: mm,
    bouton: () => (possible() ? '<button type="button" class="cm-vocal-b" data-cm-vocal aria-label="Enregistrer un message vocal" title="Message vocal"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' : ''),
  };
})();
