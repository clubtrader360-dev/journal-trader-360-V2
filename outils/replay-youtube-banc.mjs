// Banc des vieux replays lus depuis YouTube (02/01/2027). Faux YouTube, fausse base, aucun appel réel.
// Usage : NP=$(npm root -g) node outils/replay-youtube-banc.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { visibilite, fermer, balai } from '../api/_lib/youtube-replays.js';
let rates = 0;
const ok = (nom, vrai, vu = '') => { console.log(`${vrai ? 'OK ' : 'ECHEC'} ${nom}${vrai ? '' : ' -> ' + JSON.stringify(vu)}`); if (!vrai) rates++; };

// ---------- 1. Serveur ----------
class Base {
  constructor() { this.l = []; this.n = 0; }
  ajoute(o) { const r = { id: ++this.n, ouvert_le: new Date().toISOString(), confirme_le: null, ferme_le: null, ...o }; this.l.push(r); return r; }
  rpc() { return Promise.resolve({ data: JSON.stringify({ client_id: 'a', client_secret: 'b', refresh_token: 'c' }) }); }
  from() {
    const moi = this, f = []; let maj = null, lim = 1e9;
    const q = { select: () => q, update: (v) => { maj = v; return q; }, eq: (c, v) => { f.push((r) => r[c] === v); return q; }, is: (c, v) => { f.push((r) => r[c] === v); return q; },
      gt: (c, v) => { f.push((r) => r[c] > v); return q; }, lt: (c, v) => { f.push((r) => r[c] < v); return q; }, lte: (c, v) => { f.push((r) => r[c] <= v); return q; }, limit: (n) => { lim = n; return q; },
      then: (bon) => { const d = moi.l.filter((r) => f.every((x) => x(r))).slice(0, lim); if (maj) d.forEach((r) => Object.assign(r, maj)); return Promise.resolve({ data: d.map((r) => ({ ...r })), error: null }).then(bon); } };
    return q;
  }
}
const dans = (s) => new Date(Date.now() + s * 1000).toISOString();
const YT = { v1: { privacyStatus: 'private', embeddable: true, license: 'youtube', publicStatsViewable: false, selfDeclaredMadeForKids: false, uploadStatus: 'processed' } };
let puts = [];
globalThis.fetch = async (u, o = {}) => {
  const r = (d, s = 200) => ({ ok: s < 300, status: s, json: async () => d });
  if (String(u).includes('oauth2')) return r({ access_token: 'x', expires_in: 3600 });
  if (o.method === 'PUT') { const c = JSON.parse(o.body); puts.push(c); YT[c.id] = { ...YT[c.id], ...c.status }; return r({ status: YT[c.id] }); }
  const id = new URL(u).searchParams.get('id'); return r({ items: YT[id] ? [{ status: YT[id] }] : [] });
};
let b = new Base();
await visibilite(b, 'v1', 'unlisted');
ok('ouvrir passe la vidéo en Non répertoriée', YT.v1.privacyStatus === 'unlisted');
ok('les autres réglages sont renvoyés tels quels', puts[0].status.publicStatsViewable === false && puts[0].status.license === 'youtube' && puts[0].status.selfDeclaredMadeForKids === false, puts[0]);
ok('un champ en lecture seule n’est pas renvoyé', !('uploadStatus' in puts[0].status), puts[0]);
const n0 = puts.length; await visibilite(b, 'v1', 'unlisted'); ok('déjà ouverte, aucun appel de plus', puts.length === n0);
b.ajoute({ youtube_id: 'v1', fermer_avant: dans(45), confirme_le: dans(0) });
ok('lecture partie, la vidéo est refermée', await fermer(b, 'v1') === 'fermée' && YT.v1.privacyStatus === 'private' && b.l.every((x) => x.ferme_le), b.l);
await visibilite(b, 'v1', 'unlisted'); b.ajoute({ youtube_id: 'v1', fermer_avant: dans(45), confirme_le: dans(0) }); const autre = b.ajoute({ youtube_id: 'v1', fermer_avant: dans(45) });
ok('un autre membre ouvre la même vidéo, on attend', /autre membre/.test(await fermer(b, 'v1')) && YT.v1.privacyStatus === 'unlisted');
autre.fermer_avant = dans(-1); await balai(b);
ok('le balai referme une page quittée sans prévenir', YT.v1.privacyStatus === 'private' && b.l.every((x) => x.ferme_le), b.l);
b.ajoute({ youtube_id: 'v1', fermer_avant: dans(-1) }); let essais = 0;
let r = await balai(b, async () => { essais++; throw new Error('panne'); });
ok('YouTube en panne : 3 essais, la ligne reste à refermer', essais === 3 && /échec/.test(r.v1) && b.l.some((x) => !x.ferme_le), [essais, r]);
r = await balai(b); ok('au passage suivant elle est refermée', r.v1 === 'fermée' && b.l.every((x) => x.ferme_le), r);
let clic = false; b.ajoute({ youtube_id: 'v1', fermer_avant: dans(45), confirme_le: dans(0) });
r = await fermer(b, 'v1', async (s, id, v) => { await visibilite(s, id, v); if (!clic) { clic = true; b.ajoute({ youtube_id: 'v1', fermer_avant: dans(45) }); } });
ok('clic pendant la fermeture : rouverte pour lui', /rouverte/.test(r) && YT.v1.privacyStatus === 'unlisted', r);
let err = ''; try { await visibilite(b, 'inconnue', 'unlisted'); } catch (e) { err = e.message; } ok('vidéo absente de YouTube : erreur claire', /absente/.test(err), err);

// ---------- 2. Fenêtre du membre ----------
const { chromium } = createRequire(process.env.NP + '/')('playwright');
const html = readFileSync('index.html', 'utf8'); const i0 = html.indexOf('<div id="replayDayModal"');
const fin = html.indexOf('<!-- Add Account Modal -->'); const modales = html.slice(i0, fin);
const page0 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>.hidden{display:none!important}*{box-sizing:border-box}body{margin:0;background:#111;font-family:sans-serif}</style><style>${readFileSync('assets/replays.css', 'utf8')}</style></head><body><div id="replays"></div>${modales}</body></html>`;
const nav = await chromium.launch(); mkdirSync('/tmp/banc-replay', { recursive: true });
const jour = (mois) => { const d = new Date(); d.setMonth(d.getMonth() - mois); return d.toISOString().slice(0, 10); };
const VIEUX = jour(5), RECENT = jour(1);
async function scene({ largeur = 1366, date = VIEUX, yid = 'abcdefghijk', vue = null, api = 200, vimeoCasse = false, erreurYt = null } = {}) {
  const p = await nav.newPage({ viewport: { width: largeur, height: 800 } }); const appels = []; const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  await p.route('**/*', async (rt) => {
    const u = rt.request().url();
    if (u === 'http://banc.test/') return rt.fulfill({ contentType: 'text/html', body: page0 });
    if (u.endsWith('/api/user/replay-youtube')) { const c = JSON.parse(rt.request().postData()); appels.push({ ...c, auth: rt.request().headers().authorization }); await new Promise((x) => setTimeout(x, 150)); return rt.fulfill({ status: api, contentType: 'application/json', body: JSON.stringify(api === 200 ? (c.action === 'ouvrir' ? { youtube_id: yid, ouverture: 7 } : { etat: 'fermée' }) : { error: 'non' }) }); }
    if (u.includes('iframe_api')) return rt.fulfill({ contentType: 'text/javascript', body: `window.YT={Player:class{constructor(el,o){window.__yt={o,t:o.playerVars.start,etat:-1,detruit:false};const f=document.createElement('iframe');el.replaceWith(f);this.f=f;setTimeout(()=>{o.events.onReady({});${erreurYt ? `o.events.onError({data:${erreurYt}})` : `window.__yt.etat=1;o.events.onStateChange({data:1});setInterval(()=>{if(window.__yt.etat===1)window.__yt.t++},1000)`}},100)}getIframe(){return this.f}getPlayerState(){return window.__yt.etat}getCurrentTime(){return window.__yt.t}getDuration(){return 3900}seekTo(s){window.__yt.t=s}playVideo(){window.__yt.etat=1}destroy(){window.__yt.detruit=true;this.f.remove()}}};setTimeout(()=>window.onYouTubeIframeAPIReady(),30)` });
    if (u.includes('/assets/replay-seance.jpg')) return rt.fulfill({ contentType: 'image/jpeg', body: readFileSync('assets/replay-seance.jpg') });
    return rt.abort();
  });
  await p.goto('http://banc.test/');
  await p.evaluate(({ date, yid, vue, vimeoCasse }) => {
    window.__up = []; window.currentUser = { name: 'Élève Démo', email: 'demo@banc.test' };
    const replay = { id: 198, title: '20/07/2026 - 15h - 2SL - Avec Emmanuel', description: '00:00 Le plan\n10:00 Le premier trade', duration_seconds: 3900, vimeo_video_id: '1', vimeo_hash: 'h', thumbnail_url: 'https://i.vimeocdn.com/partie.jpg', replay_date: date, youtube_id: yid };
    const q = (t) => { const o = { select: () => o, eq: () => o, in: () => o, gte: () => o, lte: () => o, order: () => o, maybeSingle: async () => ({ data: vue }), upsert: async (v) => { window.__up.push(v); return {}; }, then: (f) => Promise.resolve({ data: t === 'replays' ? [replay] : [], error: null }).then(f) }; return o; };
    window.supabaseClient = { from: q, auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }), getSession: async () => ({ data: { session: { access_token: 'jeton-banc' } } }) } };
    window.Vimeo = { Player: class { constructor(f) { window.__vimeo = { src: f.src, t: 0 }; } ready() { return vimeoCasse ? Promise.reject(new Error('x')) : Promise.resolve(); } on() {} async setCurrentTime(s) { window.__vimeo.t = s; } async play() {} async getCurrentTime() { return window.__vimeo.t; } async getDuration() { return 3900; } destroy() {} } };
  }, { date, yid, vue, vimeoCasse });
  await p.addScriptTag({ content: readFileSync('assets/lecteur-youtube.js', 'utf8') });
  await p.addScriptTag({ content: readFileSync('supabase-replays-student.js', 'utf8') });
  await p.evaluate((d) => window.openReplayDayModal(d), date); await p.waitForSelector('.rp-lecteur');
  return { p, appels, erreurs };
}
const cliquer = (p) => p.click('.rp-lecteur');

let s = await scene(); await s.p.waitForTimeout(300);
ok('image de la séance si celle de Vimeo a disparu', await s.p.evaluate(() => { const i = document.querySelector('.rp-lecteur img'); return i.src.endsWith('/assets/replay-seance.jpg') && i.naturalWidth > 0; }));
await cliquer(s.p); await s.p.waitForTimeout(60); await s.p.screenshot({ path: '/tmp/banc-replay/attente-1366.png' });
ok('« Ouverture du replay » pendant l’attente', await s.p.evaluate(() => /Ouverture du replay/.test(document.getElementById('replayPlayerIframeSlot').textContent)));
await s.p.waitForTimeout(900);
ok('vieux replay : lu depuis YouTube, pas Vimeo', await s.p.evaluate(() => window.__yt?.o.videoId === 'abcdefghijk' && !window.__vimeo));
ok('le jeton du membre est envoyé', s.appels[0]?.auth === 'Bearer jeton-banc' && s.appels[0].replay_id === 198, s.appels);
ok('lecteur sans suggestions, démarrage au début', await s.p.evaluate(() => window.__yt.o.playerVars.rel === 0 && window.__yt.o.playerVars.start === 0 && window.__yt.o.playerVars.autoplay === 1));
ok('pas encore refermée avant 5 s de lecture', s.appels.length === 1, s.appels);
await s.p.waitForTimeout(5200);
ok('refermée 5 s après le départ de la lecture', s.appels[1]?.action === 'fermer' && s.appels[1].ouverture === 7, s.appels);
ok('le nom du membre reste sur la vidéo', await s.p.evaluate(() => /Élève Démo/.test(document.getElementById('replayPlayerWatermark').textContent)));
await s.p.click('[data-rp-aller="600"]'); await s.p.waitForTimeout(200);
ok('un sujet touché envoie la vidéo au bon moment', await s.p.evaluate(() => window.__yt.t >= 600 && window.__yt.t <= 602));
await s.p.evaluate(() => { window.__yt.t = 3600; }); await s.p.waitForTimeout(6000);
ok('« vu » à 90 %, comme avant', await s.p.evaluate(() => window.__up.some((x) => x.completed && x.replay_id === 198)), await s.p.evaluate(() => window.__up));
await s.p.evaluate(() => window.closeReplayPlayer()); await s.p.waitForTimeout(200);
ok('fermer arrête la vidéo et vide la fenêtre', await s.p.evaluate(() => window.__yt.detruit && !document.querySelector('#replayPlayerIframeSlot iframe') && document.getElementById('replayPlayerModal').classList.contains('hidden')));
ok('aucune erreur dans la page', s.erreurs.length === 0, s.erreurs); await s.p.close();

s = await scene({ vue: { progress_seconds: 1234, completed: false } }); await cliquer(s.p); await s.p.waitForTimeout(700);
ok('reprise là où le membre s’était arrêté', await s.p.evaluate(() => window.__yt.o.playerVars.start === 1234)); await s.p.close();

s = await scene({ vue: { progress_seconds: 1234, completed: false } }); await cliquer(s.p); await s.p.waitForTimeout(40); await s.p.evaluate(() => window.closeReplayPlayer()); await s.p.waitForTimeout(700);
ok('fenêtre fermée pendant l’ouverture : rien ne se lance et la vidéo est refermée', await s.p.evaluate(() => !window.__yt && !window.__vimeo) && (s.appels.length === 0 || s.appels.at(-1).action === 'fermer'), s.appels);
ok('la progression d’avant n’est pas effacée', await s.p.evaluate(() => !window.__up.some((x) => x.progress_seconds === 0))); await s.p.close();

s = await scene({ date: RECENT }); await cliquer(s.p); await s.p.waitForTimeout(500);
ok('replay récent : Vimeo comme avant, aucun appel à YouTube', await s.p.evaluate(() => window.__vimeo?.src.includes('player.vimeo.com/video/1') && !window.__yt) && s.appels.length === 0, s.appels); await s.p.close();
s = await scene({ yid: null }); await cliquer(s.p); await s.p.waitForTimeout(500);
ok('vieux replay sans vidéo YouTube : Vimeo', await s.p.evaluate(() => !!window.__vimeo) && s.appels.length === 0); await s.p.close();
s = await scene({ api: 502 }); await cliquer(s.p); await s.p.waitForTimeout(700);
ok('YouTube en panne : Vimeo prend le relais', await s.p.evaluate(() => !!window.__vimeo && !window.__yt)); await s.p.close();
for (const l of [390, 1366]) {
  s = await scene({ api: 502, vimeoCasse: true, largeur: l }); await cliquer(s.p); await s.p.waitForTimeout(700); await s.p.screenshot({ path: `/tmp/banc-replay/indisponible-${l}.png` });
  ok(`plus rien ne répond (${l} px) : message et bouton Réessayer`, await s.p.evaluate(() => /ne s'ouvre pas/.test(document.getElementById('replayPlayerIframeSlot').textContent) && !!document.querySelector('#replayPlayerIframeSlot button')));
  ok(`rien ne dépasse (${l} px)`, await s.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await s.p.close();
}
s = await scene({ erreurYt: 150 }); await cliquer(s.p); await s.p.waitForTimeout(800);
ok('YouTube refuse la lecture : message, pas de cadre noir', await s.p.evaluate(() => /ne s'ouvre pas/.test(document.getElementById('replayPlayerIframeSlot').textContent))); await s.p.close();
s = await scene({ largeur: 390 }); await cliquer(s.p); await s.p.waitForTimeout(60); await s.p.screenshot({ path: '/tmp/banc-replay/attente-390.png' }); await s.p.close();
await nav.close();
console.log(rates ? `\n${rates} raté(s)` : '\nTout est bon'); process.exit(rates ? 1 : 0);
