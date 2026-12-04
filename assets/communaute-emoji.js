/* LE SÉLECTEUR D'EMOJIS (03/12/2026, demande de Nadir : « à chaque fois dans la communauté »).
 *
 * Un bouton 😊 à côté de chaque champ d'écriture (salons, réponses, messages privés, questions)
 * ouvre un petit panneau ; un clic insère l'emoji là où se trouve le curseur.
 * Aucune bibliothèque : une sélection d'emojis utiles à la communauté, rangés par thème, et
 * les derniers utilisés en tête (retenus sur ce navigateur seulement).
 * Inspiration : le sélecteur de Slack (onglets par thème, « Récents » d'abord).
 */
(function () {
  'use strict';
  const THEMES = [
    ['🙂', 'Visages', '😀 😃 😄 😁 😆 😅 😂 🤣 😊 🙂 😉 😍 🥰 😘 😎 🤩 🥳 🤔 🤨 😐 😏 😌 😴 😮 😯 😲 😳 🥺 😢 😭 😤 😡 🤯 😱 🙄 😬 🤗 🤝 🫡 🤭 🤫'],
    ['👍', 'Gestes', '👍 👎 👏 🙌 🙏 💪 👊 ✊ 🤞 ✌️ 🤙 👌 🤌 👋 ✋ 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💯 ✅ ❌ ⚠️ ❓ ❗ 💡'],
    ['📈', 'Trading', '📈 📉 📊 💹 💰 💵 💶 💸 🏦 🎯 🧠 🧘 ⏱️ ⏰ 🕘 🔔 📣 📌 🗓️ 📓 ✍️ 🔍 🛡️ ⚡ 🔥 🚀 🌙 ☀️ 🌧️ 🐂 🐻 🏆 🥇 🥈 🥉'],
    ['🎉', 'Fête', '🎉 🎊 🥂 🍾 🎁 🎂 🍕 ☕ 🍻 🏝️ ✈️ 🌍 🏠 🚗 ⚽ 🏀 🎾 🏋️ 🏃 🚴 🎮 🎧 🎬 📸 🌟 ✨ 🌈'],
  ];
  const CLE = 't360.emojis.recents';
  const recents = () => { try { return JSON.parse(localStorage.getItem(CLE) || '[]').slice(0, 16); } catch (e) { return []; } };
  const retenir = (e) => { try { const r = [e, ...recents().filter((x) => x !== e)].slice(0, 16); localStorage.setItem(CLE, JSON.stringify(r)); } catch (x) { /* rien */ } };
  const E = { el: null, champ: null, onglet: 0 };

  function panneau() {
    if (E.el) return E.el;
    E.el = document.createElement('div'); E.el.className = 't360-emojis'; E.el.hidden = true; E.el.setAttribute('role', 'dialog'); E.el.setAttribute('aria-label', 'Emojis');
    document.body.appendChild(E.el);
    E.el.addEventListener('mousedown', (e) => e.preventDefault()); // le champ garde le curseur
    E.el.addEventListener('click', (e) => {
      const o = e.target.closest('[data-em-onglet]'); if (o) { E.onglet = +o.dataset.emOnglet; dessiner(); return; }
      const b = e.target.closest('[data-em]'); if (b) inserer(b.dataset.em);
    });
    return E.el;
  }
  function dessiner() {
    const r = recents();
    const listes = [['🕘', 'Récents', r.join(' ')], ...THEMES].filter((x, i) => i > 0 || r.length);
    if (E.onglet >= listes.length) E.onglet = 0;
    E.el.innerHTML = `<div class="t360-emojis__o">${listes.map(([ic, nom], i) => `<button type="button" data-em-onglet="${i}" class="${i === E.onglet ? 'est-actif' : ''}" title="${nom}" aria-label="${nom}">${ic}</button>`).join('')}</div>
      <div class="t360-emojis__g">${listes[E.onglet][2].split(/\s+/).filter(Boolean).map((x) => `<button type="button" data-em="${x}" aria-label="${x}">${x}</button>`).join('')}</div>`;
  }
  function inserer(e) {
    const t = E.champ; if (!t) return;
    const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? t.value.length;
    t.value = t.value.slice(0, a) + e + t.value.slice(b);
    const p = a + e.length; t.focus(); t.setSelectionRange(p, p);
    t.dispatchEvent(new Event('input', { bubbles: true }));
    retenir(e);
  }
  function ouvrir(champ, bouton) {
    E.champ = champ; const el = panneau(); dessiner(); el.hidden = false;
    const r = bouton.getBoundingClientRect(); const l = 300;
    el.style.left = Math.max(8, Math.min(window.innerWidth - l - 8, r.left)) + 'px';
    el.style.bottom = (window.innerHeight - r.top + 8) + 'px';
  }
  function fermer() { if (E.el) E.el.hidden = true; }

  // Tout bouton [data-emoji-pour] ouvre le panneau pour le champ voisin
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-emoji-pour]');
    if (b) {
      e.preventDefault();
      const zone = b.closest('form, section, .cs-ask, .mp-composer') || document;
      const champ = zone.querySelector(b.dataset.emojiPour);
      if (!champ) return;
      if (E.el && !E.el.hidden && E.champ === champ) fermer(); else ouvrir(champ, b);
      return;
    }
    if (E.el && !E.el.hidden && !e.target.closest('.t360-emojis')) fermer();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermer(); });

  window.T360Emoji = { ouvrir, fermer, bouton: (selecteur) => `<button type="button" class="t360-emoji-b" data-emoji-pour="${selecteur}" aria-label="Insérer un emoji" title="Emojis">😊</button>` };
})();
