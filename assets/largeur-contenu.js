/* 18/12 18h38 (Manu, modèle Discord) : SITE, dans Mon journal et la Communauté, la colonne de gauche reste collée au
   bord gauche de la fenêtre, et chacun choisit jusqu où s étire la partie de droite en tirant la poignée dorée
   (double-clic : toute la largeur). Le choix est gardé sur cet ordinateur. L appli n est pas concernée. */
(function () {
  const CLE = 't360Largeur';
  const MIN = 640;
  let poignee, glisse = false;
  const appli = () => document.documentElement.classList.contains('t360-appli');
  function zone() {
    if (appli() || window.innerWidth < 1024) return null;
    const j = document.querySelector('#mainApp[style*="display: flex"]');
    if (j) { const mc = j.querySelector('.main-content'); if (mc) return { el: mc, type: 'j' }; }
    const c = document.getElementById('communauteApp');
    if (c && !c.classList.contains('mode-accueil') && getComputedStyle(c).display !== 'none') {
      const corps = c.querySelector('.cm-corps'); if (corps) return { el: corps, type: 'c' };
    }
    return null;
  }
  const lire = () => { try { const v = parseInt(localStorage.getItem(CLE), 10); return v > 0 ? v : 0; } catch (e) { return 0; } };
  function appliquer() {
    const z = zone(); const html = document.documentElement;
    if (!poignee) return;
    if (!z) { poignee.hidden = true; return; }
    const r = z.el.getBoundingClientRect();
    const dispo = window.innerWidth - r.left;
    const w = lire();
    const largeur = w ? Math.max(MIN, Math.min(w, dispo)) : dispo;
    const zoomJ = parseFloat(getComputedStyle(html).getPropertyValue('--t360-z-journal')) || 1;
    html.style.setProperty('--t360-largeur-j', w ? Math.round((largeur - 64 * zoomJ) / zoomJ) + 'px' : 'none');
    html.style.setProperty('--t360-largeur-c', w ? Math.round(largeur) + 'px' : 'none');
    poignee.hidden = false;
    poignee.style.left = Math.round(r.left + largeur - 5) + 'px';
    poignee.classList.toggle('est-plein', !w);
  }
  function creer() {
    if (poignee) return;
    poignee = document.createElement('div');
    poignee.id = 't360Poignee'; poignee.hidden = true;
    poignee.title = 'Tirer pour régler la largeur · double-clic : toute la largeur';
    poignee.setAttribute('role', 'separator'); poignee.setAttribute('aria-orientation', 'vertical'); poignee.setAttribute('aria-label', 'Largeur du contenu');
    document.body.appendChild(poignee);
    poignee.addEventListener('pointerdown', (e) => { glisse = true; poignee.setPointerCapture(e.pointerId); poignee.classList.add('est-actif'); e.preventDefault(); });
    poignee.addEventListener('pointermove', (e) => {
      if (!glisse) return; const z = zone(); if (!z) return;
      const left = z.el.getBoundingClientRect().left;
      const w = Math.round(e.clientX - left);
      try { localStorage.setItem(CLE, String(e.clientX >= window.innerWidth - 12 ? 0 : Math.max(MIN, w))); } catch (er) {}
      appliquer();
    });
    const fin = () => { glisse = false; poignee.classList.remove('est-actif'); window.dispatchEvent(new Event('resize')); };
    poignee.addEventListener('pointerup', fin); poignee.addEventListener('pointercancel', fin);
    poignee.addEventListener('dblclick', () => { try { localStorage.removeItem(CLE); } catch (e) {} appliquer(); window.dispatchEvent(new Event('resize')); });
  }
  function demarrer() { creer(); appliquer(); setInterval(() => { if (!glisse) appliquer(); }, 800); window.addEventListener('resize', () => { if (!glisse) appliquer(); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
