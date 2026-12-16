/* LE SÉLECTEUR D'EMOJIS (03/12/2026, refait le 16/12, demande de Nadir : « comme Discord »).
 *
 * Deux usages, un seul panneau :
 *   - écrire : le bouton 😊 à côté d un champ insère l emoji là où se trouve le curseur ;
 *   - réagir : le bouton « + » sous un message ouvre le même panneau, et l emoji choisi devient une
 *     réaction (T360Emoji.choisir(bouton, rappel)). Toutes les réactions sont permises (la base
 *     n en acceptait que six jusqu au 16/12).
 * Les onglets (Récents, Visages, Gestes…) changent de section SANS refermer le panneau : un clic dans
 * le panneau ne remonte plus jusqu au « clic ailleurs » qui le fermait (le bouton d onglet était
 * redessiné, donc détaché, et le test « est-ce dans le panneau ? » répondait non).
 * Placement : au-dessus du bouton, sinon en dessous ; sur téléphone, mesuré dans la partie visible de
 * l écran (le clavier ouvert la réduit), pour ne jamais partir hors de vue.
 * Aucune bibliothèque. Inspiration : les sélecteurs de Discord et de Slack (onglets, Récents d abord).
 */
(function () {
  'use strict';
  const THEMES = [
    ['🙂', 'Visages', '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🫣 🤗 🫡 🤔 🫢 🤭 🤫 🤥 😶 😐 😑 😬 🫠 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 💀 👻 👽 🤖 💩 🙈 🙉 🙊'],
    ['👍', 'Gestes', '👍 👎 👏 🙌 🫶 👐 🤲 🙏 🤝 💪 🦾 👊 ✊ 🤛 🤜 🤞 ✌️ 🫰 🤟 🤘 👌 🤌 🤏 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤙 ✍️ 💅 🫵 👀 🧠 🫀 🗣️ 👤 👥 🏃 🧘 🏋️ 🚶 🤷 🙋 🙆 🙅 🤦 💁'],
    ['❤️', 'Cœurs et symboles', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✅ ☑️ ✔️ ❌ ❎ ⚠️ ⛔ 🚫 ❓ ❔ ❗ ❕ ‼️ ⁉️ 💡 🔔 🔕 📣 📢 💬 💭 🗯️ ♻️ 🔁 🔄 ⏩ ⏪ ⬆️ ⬇️ ➡️ ⬅️ ↗️ ↘️ 🆕 🆗 🆙 🔝 🔥 ✨ ⭐ 🌟 💫 ⚡ 💥 🎯 🏁 🚩'],
    ['📈', 'Trading et bureau', '📈 📉 📊 💹 💰 💵 💶 💷 💴 💸 💳 🏦 🪙 🧾 💼 📁 📂 🗂️ 📅 🗓️ 📆 📌 📍 📎 🖇️ 📏 📐 ✂️ 🖊️ ✏️ 📝 📓 📒 📕 📗 📘 📙 📚 🔍 🔎 🔒 🔓 🔑 🛡️ ⚙️ 🧮 💻 🖥️ ⌨️ 🖱️ 📱 ☎️ ⏱️ ⏰ ⏳ ⌛ 🕘 🐂 🐻 🚀 🛸 🎲 🧩 🏆 🥇 🥈 🥉 🏅 🎖️'],
    ['🌍', 'Nature et voyages', '☀️ 🌤️ ⛅ 🌥️ ☁️ 🌧️ ⛈️ 🌩️ ❄️ 🌈 🌙 🌛 🌍 🌎 🌏 🌋 🏔️ 🏝️ 🏖️ 🌊 🌴 🌵 🌲 🌳 🍀 🌸 🌹 🌻 🌼 🍁 🐶 🐱 🦁 🐯 🐺 🦊 🐻 🐼 🐨 🐸 🐵 🦅 🦉 🐝 🦋 🐢 🐍 🐬 🐳 🦈 🏠 🏡 🏢 🏙️ ✈️ 🚗 🏎️ 🚕 🚆 🚢 ⛵ 🗺️ 🧭 🏕️ 🎡'],
    ['🎉', 'Fête et loisirs', '🎉 🎊 🥳 🎂 🎁 🎈 🍾 🥂 🍻 🍺 🍷 🥃 🍸 ☕ 🍵 🧃 🍕 🍔 🍟 🌮 🍣 🍝 🥗 🍰 🍪 🍫 🍿 🍩 🍎 🍌 🍓 🥑 ⚽ 🏀 🏈 🎾 🏐 🏓 🥊 ⛳ 🚴 🏊 🏄 ⛷️ 🎮 🕹️ 🎧 🎵 🎶 🎸 🎹 🎬 📸 🎨 🎭 🎤'],
    ['🇫🇷', 'Drapeaux', '🇫🇷 🇧🇪 🇨🇭 🇨🇦 🇱🇺 🇲🇦 🇩🇿 🇹🇳 🇸🇳 🇨🇮 🇺🇸 🇬🇧 🇩🇪 🇪🇸 🇮🇹 🇵🇹 🇳🇱 🇯🇵 🇨🇳 🇦🇪 🇹🇭 🇧🇷 🇲🇽 🇷🇪 🇬🇵 🇲🇶 🇳🇨 🇪🇺 🏳️ 🏴 🏁'],
  ];
  const CLE = 't360.emojis.recents';
  const recents = () => { try { return JSON.parse(localStorage.getItem(CLE) || '[]').slice(0, 24); } catch (e) { return []; } };
  const retenir = (e) => { try { const r = [e, ...recents().filter((x) => x !== e)].slice(0, 24); localStorage.setItem(CLE, JSON.stringify(r)); } catch (x) { /* rien */ } };
  const E = { el: null, champ: null, rappel: null, bouton: null, onglet: 0 };

  function panneau() {
    if (E.el) return E.el;
    E.el = document.createElement('div'); E.el.className = 't360-emojis'; E.el.hidden = true; E.el.setAttribute('role', 'dialog'); E.el.setAttribute('aria-label', 'Emojis');
    document.body.appendChild(E.el);
    E.el.addEventListener('mousedown', (e) => e.preventDefault()); // le champ garde le curseur
    E.el.addEventListener('click', (e) => {
      e.stopPropagation(); // un clic DANS le panneau ne le ferme jamais
      const o = e.target.closest('[data-em-onglet]');
      if (o) { E.onglet = +o.dataset.emOnglet; dessiner(); E.el.querySelector('.t360-emojis__g').scrollTop = 0; return; }
      const b = e.target.closest('[data-em]'); if (b) choisi(b.dataset.em);
    });
    return E.el;
  }
  function listes() {
    const r = recents();
    return [['🕘', 'Récents', r.join(' ')], ...THEMES].filter((x, i) => i > 0 || r.length);
  }
  function dessiner() {
    const L = listes();
    if (E.onglet >= L.length) E.onglet = 0;
    E.el.innerHTML = `<div class="t360-emojis__o" role="tablist">${L.map(([ic, nom], i) => `<button type="button" role="tab" data-em-onglet="${i}" class="${i === E.onglet ? 'est-actif' : ''}" aria-selected="${i === E.onglet}" title="${nom}" aria-label="${nom}">${ic}</button>`).join('')}</div>
      <p class="t360-emojis__t">${L[E.onglet][1]}</p>
      <div class="t360-emojis__g">${L[E.onglet][2].split(/\s+/).filter(Boolean).map((x) => `<button type="button" data-em="${x}" aria-label="${x}">${x}</button>`).join('')}</div>`;
  }
  function choisi(e) {
    retenir(e);
    if (E.rappel) { const f = E.rappel; fermer(); f(e); return; } // une réaction : on choisit, on ferme
    const t = E.champ; if (!t) return;
    const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? t.value.length;
    t.value = t.value.slice(0, a) + e + t.value.slice(b);
    const p = a + e.length; t.focus(); t.setSelectionRange(p, p);
    t.dispatchEvent(new Event('input', { bubbles: true }));
    // On écrit : le panneau reste ouvert pour enchaîner plusieurs emojis.
  }
  /** Place le panneau au-dessus du bouton, sinon en dessous, dans la partie VISIBLE de l écran. */
  function placer(bouton) {
    const el = E.el; const vv = window.visualViewport;
    const haut = vv ? vv.offsetTop : 0, hauteur = vv ? vv.height : window.innerHeight, largeur = vv ? vv.width : window.innerWidth;
    const r = bouton.getBoundingClientRect();
    const l = Math.min(320, largeur - 16);
    el.style.width = l + 'px';
    el.style.left = Math.max(8, Math.min(largeur - l - 8, r.left)) + 'px';
    el.style.bottom = 'auto';
    const h = el.offsetHeight || 320;
    let top = r.top - h - 8;
    if (top < haut + 8) top = Math.min(r.bottom + 8, haut + hauteur - h - 8);
    el.style.top = Math.max(haut + 8, top) + 'px';
  }
  function ouvrir(champ, bouton) {
    E.champ = champ; E.rappel = null; E.bouton = bouton;
    const el = panneau(); dessiner(); el.hidden = false; placer(bouton);
  }
  /** Mode réaction : le panneau choisit un emoji et le rend au rappel. */
  function choisir(bouton, rappel) {
    E.champ = null; E.rappel = rappel; E.bouton = bouton;
    const el = panneau(); dessiner(); el.hidden = false; placer(bouton);
  }
  function fermer() { if (E.el) E.el.hidden = true; E.rappel = null; E.champ = null; E.bouton = null; }
  const ouvert = () => E.el && !E.el.hidden;

  // Tout bouton [data-emoji-pour] ouvre le panneau pour le champ voisin
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-emoji-pour]');
    if (b) {
      e.preventDefault();
      const zone = b.closest('form, section, .cs-ask, .mp-composer, .cm-edition') || document;
      const champ = zone.querySelector(b.dataset.emojiPour);
      if (!champ) return;
      if (ouvert() && E.champ === champ) fermer(); else ouvrir(champ, b);
      return;
    }
    if (ouvert() && !e.target.closest('.t360-emojis') && !e.target.closest('[data-emoji-reaction]')) fermer();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouvert()) fermer(); });
  // Le clavier du téléphone qui s ouvre ou se ferme : le panneau suit le bouton.
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (ouvert() && E.bouton && document.contains(E.bouton)) placer(E.bouton); });

  window.T360Emoji = { ouvrir, choisir, fermer, bouton: (selecteur) => `<button type="button" class="t360-emoji-b" data-emoji-pour="${selecteur}" aria-label="Insérer un emoji" title="Emojis">😊</button>` };
})();
