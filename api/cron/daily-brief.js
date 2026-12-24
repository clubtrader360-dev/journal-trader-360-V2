// ========================================
// API ROUTE : ENVOI QUOTIDIEN DU BRIEF MARCHÉ (#91 V2)
// Route : /api/cron/daily-brief
// Déclenché par GitHub Actions (Lun-Ven 6h Paris) : Claude Code CLI génère le brief
// marché en HTML puis POST ce HTML ici. L'endpoint le wrap dans le layout email
// "Bourse à l'Aube" (cohérent avec weekly-report) et l'envoie via Resend.
// Body JSON : { date, brief_html, only_user_id?, test_emails?: string[] }
//  - date : ISO AAAA-MM-JJ. L'endpoint en dérive LUI-MÊME la date longue française,
//    via api/_lib/date-fr.js. Le champ date_long_fr n'est plus lu : une date déjà
//    formatée en amont, c'était deux sources de vérité, et l'une des deux est
//    partie en anglais pendant des jours sans que rien ne le signale.
//  - test_emails présent  → envoi UNIQUEMENT à ces adresses (rodage)
//    (+ variant?: 'members'|'prospects', prefixe_sujet?: string, lus SEULEMENT dans ce mode)
//  - only_user_id présent → envoi UNIQUEMENT à cet élève éligible (test ciblé)
//  - sinon                → envoi à tous les élèves éligibles (production)
// ========================================

import { ajouterPivots } from '../_lib/pivots.js';
import { createClient } from '@supabase/supabase-js';
import { getBriefRecipients } from '../_lib/tableur-recipients.js';
import { syncList, createCampaign, envoyerUneFois, ensureList, PROSPECTS_LIST_NAME } from '../_lib/brevo-client.js';
import { formatDateLongFr, capitaliser } from '../_lib/date-fr.js';
import { notionDuJour } from '../_lib/culture-marche.js';
import { insererPartenaires } from '../_lib/partenaires.js';
import { rendreCourriel, ICONES_SITE, ICONES_ESSAI } from '../_lib/brief-v22.js';
import { controlerRedaction } from '../_lib/brief-garde.js';

/** Corps rendu par le code v22 (outils/brief-v22.mjs) : il porte ses rubriques fixes. */
export const estBriefV22 = (html) => /<div class="brief-marche">/.test(html) && /Sur les marchés hier/.test(html);
// Icônes des réseaux : PNG du site en production ; `icones: "essai"` dans la requête
// (aperçu de branche uniquement) reprend celles de la référence, avant leur mise en ligne.
let ICONES_DU_RUN = ICONES_SITE;

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://zgihbpgoorymomtsbxpz.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
// Sécurité de test : si DAILY_BRIEF_DRY_RUN = '1', on sélectionne mais on N'ENVOIE PAS.
const DRY_RUN = process.env.DAILY_BRIEF_DRY_RUN === '1';

export function createServiceClient() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
}

// ---- Prénom à partir du champ `name` (nom complet) ----
export function firstNameOf(name) {
  return name && name.trim() ? name.trim().split(/\s+/)[0] : null;
}

// ---- Élèves éligibles : role=student, status=active, email non vide, NON en vacation_mode.
//      Mêmes filtres que weekly-report (le brief marché est générique → tous les actifs).
//      Pas de filtre d'activité journal : le contenu ne dépend pas des trades de l'élève. ----
export async function fetchEligibleStudents(supabase) {
  const { data: users, error } = await supabase
    .from('users')
    .select('id, uuid, email, name, role, status')
    .eq('role', 'student')
    .eq('status', 'active')
    .not('email', 'is', null);
  if (error) throw error;

  const uuids = (users || []).map(u => u.uuid).filter(Boolean);
  let vacationIds = new Set();
  if (uuids.length) {
    const { data: prefs } = await supabase
      .from('user_preferences')
      .select('user_id, vacation_mode')
      .in('user_id', uuids);
    vacationIds = new Set((prefs || []).filter(p => p.vacation_mode === true).map(p => p.user_id));
  }
  return (users || []).filter(u => u.uuid && !vacationIds.has(u.uuid));
}

// ---- Sujet ----
// Tag de personnalisation Brevo (Brevo Template Language). Interprété par Brevo à
// l'envoi de la campagne, JAMAIS par nous. Le filtre `default` fournit le repli des
// contacts sans PRENOM. Réservé au chemin campagne : sur Resend, il s'afficherait tel quel.
export const BREVO_FIRSTNAME_TAG = '{{ contact.PRENOM|default:"Trader" }}';

// ---- Pré-remplissage des formulaires prospects ----
// Les valeurs viennent de tags Brevo, interprétés à l'envoi de la campagne. La variante
// prospects n'a PAS de repli Resend (cf sendProspectsCampaign) : elle passe toujours par
// une campagne, donc les tags sont toujours résolus. Pas de double gestion à prévoir
// comme pour le prénom en #85.
//
// |urlencode est INDISPENSABLE ici, et le danger n'est PAS celui qu'on croit : les
// accents (Émilie) et les apostrophes passent en UTF-8 brut, les parseurs d'URL les
// tolèrent. Le vrai piège est le '+' des emails — sans encodage, 'a+trading@gmail.com'
// se relit 'a trading@gmail.com', le '+' devenant une espace. Le formulaire se
// pré-remplirait alors avec une adresse FAUSSE, sans la moindre erreur visible.
// Le filtre existe bien en BTL — le moteur est Pongo2, réimplémentation de Django en Go,
// d'où aussi la syntaxe sans espaces autour de | et :.
//
// PAS de |default ici, à la différence de l'accroche : pré-remplir un formulaire avec
// "Trader" en guise de prénom injecterait une fausse donnée. Un tag vide laisse
// simplement le champ vide, ce qui est le comportement voulu.
/**
 * L'adresse du questionnaire de candidature.
 *
 * ── ⚠️ ELLE A CHANGÉ LE 8 OCTOBRE 2026, ET L'ANCIENNE ALLAIT MOURIR ─────────
 * Elle pointait vers https://www.trader360.fr/sondages/inscription/… , un sondage
 * LearnyBox. Cette adresse répond encore aujourd'hui pour une seule raison : le
 * domaine www.trader360.fr sert toujours l'ancien site. À la bascule vers le
 * nouveau, elle rendra 404. Le brief part chaque matin à 88 personnes : le lien
 * serait mort pour tout le monde le même jour.
 *
 * ⛔ UNE SEULE ADRESSE, CONSOMMÉE PAR LES DEUX CAMPAGNES. Elle était écrite deux
 * fois, ici et en dur dans le bouton de parrainage, sans que l'une alimente
 * l'autre. Deux adresses à tenir d'accord, c'est une qui dérive, et c'est
 * exactement ce qui s'était produit : seule celle-ci portait le nom d'une
 * constante, l'autre se recopiait.
 */
const URL_QUESTIONNAIRE = 'https://www.trader360.fr/candidater/';

/**
 * Construit le lien avec son suivi. ⚠️ `&amp;` et non `&` : ces chaînes partent
 * dans un attribut `href` HTML, où l'esperluette doit être échappée.
 *
 * ── ⛔ LE PRÉ-REMPLISSAGE A ÉTÉ RETIRÉ, ET C'EST DÉLIBÉRÉ ───────────────────
 * La campagne prospects ajoutait `email`, `prenom` et `nom`, renseignés par les
 * balises de fusion Brevo. C'était utile vers le sondage LearnyBox, qui les lisait.
 *
 * ⚠️ /candidater/ NE LES LIT PAS. Vérifié dans le dépôt du site : la page ne
 * préremplit aucun champ depuis l'adresse, et l'endpoint n'extrait que les cinq
 * paramètres `utm_*`. Les conserver aurait fait voyager un nom, un prénom et une
 * adresse électronique dans une URL, donc dans l'historique du navigateur, dans
 * les journaux et dans l'en-tête `Referer`, SANS AUCUNE CONTREPARTIE.
 *
 * ⛔ C'est le seul changement qui dépasse la lettre de la demande, et il est
 * assumé : repointer l'adresse en gardant le pré-remplissage aurait introduit une
 * fuite de données personnelles qui n'existe pas aujourd'hui.
 */
function lienCandidature(campagne, utmContent) {
  const utm = `utm_source=brief&amp;utm_medium=email&amp;utm_campaign=${campagne}`;
  return `${URL_QUESTIONNAIRE}?${utm}` + (utmContent ? `&amp;utm_content=${utmContent}` : '');
}

// ---- Campagne PROSPECTS — toujours secondaire, toujours isolée ----
// Ne lève JAMAIS : toute erreur est capturée et retournée dans le rapport. Les membres
// sont déjà servis quand cette fonction s'exécute ; rien de ce qui se passe ici ne doit
// remettre leur envoi en cause, ni déclencher le repli Resend qui leur est réservé.
// La liste prospects n'est JAMAIS synchronisée : elle est alimentée à la main.
async function sendProspectsCampaign({ date, subject, briefHtml, dateLongFr }) {
  try {
    const { listId, listName, created } = await ensureList(PROSPECTS_LIST_NAME);
    if (created) console.log(`[DAILY-BRIEF] 📋 Liste prospects "${listName}" créée (id ${listId})`);

    const name = `Brief T360 PROSPECTS — ${date}`;
    const campaign = await envoyerUneFois({ name, listId, creer: () => createCampaign({
      name,
      subject, // même sujet que les membres : c'est le même brief
      htmlContent: wrapBriefHtml({
        firstName: BREVO_FIRSTNAME_TAG,
        dateLongFr,
        briefHtml,
        variant: 'prospects',
      }),
      listId,
    }) });
    console.log(`[DAILY-BRIEF] 📣 Campagne PROSPECTS ${campaign.campaignId} ${campaign.dejaPartie ? 'déjà partie, aucun renvoi' : 'envoyée'} (liste ${listId})`);
    return { campaignId: campaign.campaignId, listId, listName, sent: true, dejaPartie: campaign.dejaPartie };
  } catch (e) {
    // Journalisé et remonté, jamais propagé : les membres ont déjà reçu le brief.
    console.error('[DAILY-BRIEF] ⚠️ Campagne PROSPECTS échouée (sans incidence sur les membres):', e);
    return { campaignId: null, sent: false, error: e.message };
  }
}

// ---- Retrait du commentaire d'audit ----
// Le prompt système fait générer un commentaire « AUDIT QUALITÉ » en fin de brief :
// sources croisées, candidats agenda retenus/rejetés, données n/d. C'est un outil de
// diagnostic INTERNE, il n'a rien à faire dans un mail envoyé à des élèves — et il
// pèse pour rien dans le poids du message.
// Il est retiré du HTML expédié mais CONSERVÉ : renvoyé dans la réponse de l'endpoint
// et journalisé, donc on ne perd aucun moyen de contrôle.
//
// Robustesse : si le commentaire est absent, malformé ou non fermé, la fonction rend le
// HTML INCHANGÉ. Le brief doit partir même quand le retrait échoue — un audit qui traîne
// dans le mail est un moindre mal comparé à un envoi annulé.
export function stripAuditComment(html) {
  if (!html || typeof html !== 'string') return { html, audit: null, removed: 0 };
  try {
    const re = /<!--\s*AUDIT[\s\S]*?-->/i;
    const m = html.match(re);
    if (!m) return { html, audit: null, removed: 0 };
    const out = html.replace(re, '').replace(/\n{3,}/g, '\n\n');
    // Garde-fou : si le retrait a mangé plus que le commentaire, on renonce.
    if (out.length < html.length - m[0].length - 50) return { html, audit: null, removed: 0 };
    return { html: out, audit: m[0], removed: Buffer.byteLength(m[0], 'utf8') };
  } catch (e) {
    console.warn('[DAILY-BRIEF] ⚠️ Retrait de l\'audit impossible, HTML laissé tel quel:', e.message);
    return { html, audit: null, removed: 0 };
  }
}

// ---- Garde permanente sur le poids du mail ----
// Gmail tronque les messages au-delà d'environ 102 Ko et affiche « afficher le message
// entier ». Le CTA et le bloc questionnaire étant en FIN de mail, ils seraient les
// premiers masqués. On alerte à 90 Ko pour garder de la marge : le brief va continuer
// de s'enrichir, mieux vaut être prévenu que le découvrir sur une capture d'écran.
const HTML_WARN_BYTES = 90 * 1024;
const GMAIL_CLIP_BYTES = 102 * 1024;
export function checkHtmlWeight(html, label) {
  const bytes = Buffer.byteLength(html || '', 'utf8');
  const pct = ((bytes / GMAIL_CLIP_BYTES) * 100).toFixed(1);
  if (bytes >= HTML_WARN_BYTES) {
    console.warn(`[DAILY-BRIEF] ⚠️ POIDS HTML ${label} : ${bytes} octets (${pct}% du seuil Gmail ~102 Ko) — `
      + `au-delà de 102 Ko, Gmail tronque le mail AVANT le CTA et le bloc questionnaire.`);
  } else {
    console.log(`[DAILY-BRIEF] 📏 Poids HTML ${label} : ${bytes} octets (${pct}% du seuil Gmail)`);
  }
  return bytes;
}

// ---- Filet anti tirets longs ----
// Les cadratins sont une signature d'IA et ne correspondent pas à l'usage français
// courant. Le prompt système les interdit ; ce filet rattrape ce qui passe malgré tout,
// et JOURNALISE le nombre de remplacements pour qu'on sache si la consigne tient.
//
// Ne touche QUE le texte, jamais le markup : le remplacement ne s'applique qu'aux
// segments situés entre '>' et '<'. Un cadratin présent dans un attribut, une URL ou
// une valeur de style est donc laissé intact.
// Le trait d'union ordinaire (U+002D) n'est JAMAIS visé : il est légitime dans
// « Nasdaq-100 », « au-dessus », « sur-performance ».
export { ajouterPivots };
export function stripLongDashes(html) {
  if (!html) return { html: html, count: 0 };
  let count = 0;
  const fix = (txt) => txt
    // Entités équivalentes : &mdash; / &ndash; afficheraient le même caractère.
    // Les espaces alentour sont absorbés, sinon on laisse une double espace.
    .replace(/\s*&[mn]dash;\s*/g, () => { count++; return ', '; })
    // INTERVALLE entre deux nombres (« 09:30–16:00 », « 7 650–7 700 ») : la virgule
    // serait un contresens, c'est une plage. « à » est la forme française correcte.
    .replace(/(\d)\s*[\u2014\u2013]\s*(\d)/g, (m, a, b) => { count++; return a + ' à ' + b; })
    // Cadratin en TÊTE de segment (usage de type liste) : retiré, plutôt que d'ouvrir
    // la phrase par une virgule orpheline.
    .replace(/^(\s*)[\u2014\u2013]\s*/, (m, sp) => { count++; return sp; })
    // Cas courant « mot — mot » : la virgule est la substitution la plus sûre en français.
    .replace(/\s*[\u2014\u2013]\s*/g, () => { count++; return ', '; });

  const out = html.replace(/>([^<]*)</g, (m, txt) => '>' + fix(txt) + '<');
  return { html: out, count };
}

// La date reste en MINUSCULES ici : elle suit « Brief marché », donc elle est au
// milieu du titre et non en tête. Une capitale y serait une capitale à l'anglaise.
// Sujet v22 (Manu, 26/11/2026) : « 📊 Brief marché · vendredi 27 novembre 2026 ».
export function emailSubject(dateLongFr) {
  return `📊 Brief marché · ${dateLongFr}`;
}

// ========================================================================
// DESIGN EMAIL — Bourse à l'Aube (light, table-based, compat clients mail).
// Même palette que weekly-report. Pas de radar (c'est un brief marché, pas un
// rapport individuel). Le brief_html (généré par Claude) est injecté tel quel.
// ========================================================================
const PALETTE = {
  bgPage: '#fdfaf3', bgCard: '#ffffff', bgInside: '#fdf8ed',
  gold: '#ac862b', goldBright: '#d4af37', goldFrame: '#d4af37',
  textPrimary: '#1a1208', textSecondary: '#5a5040', textMuted: '#7a6b50', navy: '#000B25',
  // Fond or doux du « mot de la communauté » : le cadre de partage l'adopte pour que
  // les deux encarts de fin forment une paire visuelle, au lieu d'un bloc de second rang.
  bgAccent: '#fdf3d6',
};

// ---- Wrap le brief HTML dans le layout email "Bourse à l'Aube" ----
// variant : 'members' (défaut) | 'prospects'. Le CORPS du brief est identique dans les
// deux cas — c'est tout l'intérêt : le prospect voit exactement ce que reçoit un membre.
// Seul le bloc final diffère (CTA journal + encart).
export function wrapBriefHtml({ firstName, dateLongFr, briefHtml, variant = 'members' }) {
  // ⚠️ BRIEF V22 : l'enveloppe entière est rendue par api/_lib/brief-v22.js, identique à
  // brief_reference_v22.html (test outils/test-brief-v22.mjs). Le gabarit ci-dessous ne
  // sert plus qu'aux corps d'avant la v22 (vérification d'archives anciennes).
  if (estBriefV22(briefHtml)) {
    return rendreCourriel({ firstName, dateLongFr, corpsHtml: briefHtml, variant, icones: ICONES_DU_RUN });
  }
  const isProspects = variant === 'prospects';
  const hi = firstName ? `Bonjour ${firstName},` : 'Bonjour,';
  const hairline = `<div style="height:1px; background:linear-gradient(to right, transparent, ${PALETTE.goldFrame} 50%, transparent); margin:24px 0;"></div>`;
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Brief marché — Trader 360</title></head>
<body style="margin:0; padding:0; background:${PALETTE.bgPage};">
<div style="background:${PALETTE.bgPage}; padding:40px 16px; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; color:${PALETTE.textPrimary};">
  <table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" style="max-width:600px; margin:0 auto; background:${PALETTE.bgCard}; border:1px solid ${PALETTE.goldFrame}; border-radius:14px;">
    <!-- Bandeau : ligne de tableau DÉDIÉE, sans padding, pour que l'image touche les
         bords de la carte et épouse ses coins arrondis. La placer dans le <td> à
         padding:32px l'aurait laissée flotter au milieu.
         line-height:0 sur le <td> : sans ça, certains clients ajoutent une bande sous
         l'image. display:block joue le même rôle côté Gmail.
         width en ATTRIBUT ET en style : Outlook ignore le CSS.
         alt renseigné : beaucoup de clients bloquent les images, l'alt est alors tout
         ce que le lecteur voit.
         Le nom de fichier est VERSIONNÉ volontairement (-v2, puis -v3). Réutiliser brief-header.jpg aurait
         Réutiliser un nom existant laisserait les clients mail servir l'ancienne image
         depuis leur cache chez les destinataires qui l'ont déjà reçue. Les versions
         précédentes restent en ligne : les briefs déjà envoyés pointent dessus, les
         retirer casserait l'affichage de tous les mails passés dans les boîtes.
         Aucune hauteur n'est fixée : le visuel est en 2,36:1, soit ~254 px de haut à
         600 px de large. Coder une hauteur le déformerait, et le ratio a déjà changé
         une fois. -->
    <tr><td style="padding:0; line-height:0; font-size:0;">
      <img src="https://journaltrader360.fr/assets/brief-header-v3.jpg" width="600" alt="Trader 360 · Brief marché"
           style="display:block; width:100%; max-width:600px; height:auto; border:0; border-radius:14px 14px 0 0;">
    </td></tr>
    <tr><td style="padding:32px;">

      <!-- Logo et <h1> retirés : le visuel porte DÉJÀ le logo et le mot « Brief marché ».
           Seule la date reste, elle n'est pas dans l'image. -->
      <div style="text-align:center; margin-bottom:24px;">
        <!-- Capitale initiale ICI et nulle part ailleurs : cette ligne est un bloc
             autonome sous le bandeau, elle ouvre donc une « phrase ». Dans le sujet
             et dans le pied de page la date est au milieu d'une formulation, elle y
             reste en minuscules. -->
        <p style="color:${PALETTE.textSecondary}; font-style:italic; margin:0; font-size:14px;">${capitaliser(dateLongFr)}</p>
      </div>

      <p style="color:${PALETTE.textPrimary}; font-size:15px; line-height:1.6; margin:0 0 8px;">${hi}</p>

      ${hairline}

      <div class="brief-body" style="color:${PALETTE.textPrimary}; font-size:14px; line-height:1.65;">
        ${insererPartenaires(briefHtml).html}
      </div>

      ${hairline}

      ${isProspects ? `
      <!-- Version PROSPECTS — bouton journal VERROUILLÉ.
           Volontairement un <div> et non un <a> : rien à cliquer, donc aucune page
           d'erreur ni redirection vers un login. Traitement atténué (fond crème,
           contour discret, gris chaud) pour se lire comme une porte fermée, pas
           comme un bouton cassé. -->
      <div style="text-align:center; margin-top:28px;">
        <div style="display:inline-block; background:${PALETTE.bgInside}; color:${PALETTE.textMuted}; border:1px solid rgba(212,175,55,0.35); padding:14px 32px; border-radius:10px; font-weight:600; letter-spacing:0.04em;">🔒 Ouvrir mon journal</div>
        <div style="margin-top:8px; color:${PALETTE.textMuted}; font-size:12px; font-style:italic;">Réservé aux membres Trader 360</div>
      </div>` : `
      <div style="text-align:center; margin-top:28px;">
        <a href="https://journaltrader360.fr" style="display:inline-block; background:${PALETTE.goldBright}; color:${PALETTE.navy}; padding:14px 32px; border-radius:10px; text-decoration:none; font-weight:600; letter-spacing:0.04em;">Ouvrir mon journal →</a>
      </div>`}

      <!-- Encart Ambassadeur — action SECONDAIRE, volontairement en retrait du CTA journal :
           fond or doux, texte réduit, bouton en contour et non plein. L'élève voit d'abord
           son journal, puis pense à recommander.
           Aucun tag de personnalisation ici : le bloc est rigoureusement identique sur le
           chemin campagne Brevo et sur le repli Resend. Les UTM tracent la provenance,
           pas le destinataire.
           Table plutôt que div : compatibilité Outlook, aucun flexbox. -->
      ${isProspects ? `
      <!-- Version PROSPECTS — encart d'INVITATION. Ce bouton est la SEULE action
           possible pour un prospect : il reçoit donc le poids visuel qu'avait
           "Ouvrir mon journal" chez les membres (goldBright plein, texte navy). -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:20px;">
        <tr><td style="background:${PALETTE.bgAccent}; border:1px solid ${PALETTE.navy}; border-radius:10px; padding:18px 20px; text-align:center;">
          <p style="margin:0 0 14px; color:${PALETTE.textSecondary}; font-size:13px; line-height:1.6;">
            Si tu veux en savoir plus, réponds au questionnaire de positionnement : tu accéderas ensuite à notre présentation et pourras prendre rendez-vous.
          </p>
          <!-- CTA UNIQUE. Le questionnaire mène déjà, en aval, à la présentation puis au
               lien Calendly : proposer la vidéo ici ouvrirait une seconde porte vers un
               tunnel qui n'en a qu'une, et court-circuiterait l'étape de qualification.
               Le texte annonce la suite du parcours, ce qui donne une raison de cliquer. -->
          <a href="${lienCandidature('prospects', 'questionnaire')}"
             style="display:inline-block; background:${PALETTE.goldBright}; color:${PALETTE.navy}; padding:14px 30px; border-radius:10px; text-decoration:none; font-weight:600; font-size:14px; letter-spacing:0.04em;">Répondre au questionnaire →</a>
        </td></tr>
      </table>` : `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:20px;">
        <tr><td style="background:${PALETTE.bgAccent}; border:1px solid ${PALETTE.navy}; border-radius:10px; padding:18px 20px; text-align:center;">
          <p style="margin:0 0 14px; color:${PALETTE.textSecondary}; font-size:13px; line-height:1.6;">
            Si tu connais quelqu'un d'intéressé, partage-lui le questionnaire. Il indiquera ton nom à la question « comment as-tu connu Trader 360 », et on saura que ça vient de toi.
          </p>
          <a href="${lienCandidature('ambassadeur')}"
             style="display:inline-block; background:${PALETTE.bgCard}; color:${PALETTE.gold}; border:1px solid ${PALETTE.goldBright}; padding:10px 22px; border-radius:8px; text-decoration:none; font-weight:600; font-size:13px; letter-spacing:0.03em;">Partager le questionnaire →</a>
        </td></tr>
      </table>`}

      <div style="text-align:center; margin-top:24px; padding-top:20px; border-top:1px solid rgba(212,175,55,0.30); color:${PALETTE.textMuted}; font-size:11px;">
        Trader 360 · brief du ${dateLongFr}<br>
        <em>Le trading comporte des risques de perte en capital. Ce brief est informatif et ne constitue pas un conseil en investissement (AMF).</em>
      </div>

    </td></tr>
  </table>
</div>
</body></html>`;
}

// ---- Envoi via Resend REST (HTML seul, plus de pièce jointe PDF) ----
export async function sendBriefEmail({ to, subject, html }) {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Trader 360 <noreply@mail.journaltrader360.fr>', to: [to], subject, html }),
    });
    const data = await response.json();
    if (!response.ok) return { success: false, error: data.message || 'Unknown error' };
    return { success: true, id: data.id };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ========================================
// HANDLER (POST, Bearer CRON_SECRET — déclenché par GitHub Actions)
// ========================================
export default async function handler(req, res) {
  console.log('[DAILY-BRIEF] ========== START ==========', DRY_RUN ? '(DRY_RUN)' : '');

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Auth : Bearer obligatoire en production ; relâché en preview (URL protégée par Vercel Auth).
  const isPreview = process.env.VERCEL_ENV !== 'production';
  const cronSecret = process.env.CRON_SECRET;
  if (!isPreview) {
    if (!cronSecret) return res.status(500).json({ error: 'Missing CRON_SECRET' });
    if (req.headers.authorization !== `Bearer ${cronSecret}`) return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!SUPABASE_SERVICE_KEY) return res.status(500).json({ error: 'Missing SUPABASE_SERVICE_ROLE_KEY' });

  // ⚠️ RAPPELS DES WEBINAIRES (25/10/2026). Mode à part, appelé tous les quarts d'heure
  // par .github/workflows/webinaires-rappels.yml. ⛔ Le Journal ne touche pas la base du
  // site : il appelle /api/tunnels avec la clé partagée BACKOFFICE_CLE, comme le
  // back-office. Tout le travail (fenêtres, réservations, mails) se fait côté site, dans
  // src/serveur/webinaires.ts. Ici, on transmet et on rend le rapport tel quel.
  if (req.body && req.body.rappels_webinaires === true) {
    const cle = process.env.BACKOFFICE_CLE;
    if (!cle) return res.status(500).json({ ok: false, mode: 'rappels_webinaires', error: 'BACKOFFICE_CLE absente du Journal' });
    const site = (process.env.SITE_URL || 'https://www.trader360.fr').replace(/\/$/, '');
    try {
      const r = await fetch(`${site}/api/tunnels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-backoffice-cle': cle },
        body: JSON.stringify({ action: 'rappels', par: 'cron webinaires' }),
      });
      const d = await r.json().catch(() => ({}));
      // ⛔ `r.ok` ET `d.ok` : un refus du site arrive en 4xx sans lever.
      if (!r.ok || !d.ok) return res.status(502).json({ ok: false, mode: 'rappels_webinaires', error: d.motif || `site ${r.status}` });
      const rap = d.resultat || {};
      console.log(`[RAPPELS-WEBINAIRES] ${rap.webinaires || 0} webinaire(s) dans la fenêtre, veille ${rap.veille || 0}, heure ${rap.heure || 0}, erreurs ${(rap.erreurs || []).length}, alertes ${(rap.alertes || []).length}`);
      // Des envois refusés : 502, pour que le run apparaisse en rouge dans GitHub Actions.
      return res.status((rap.erreurs || []).length ? 502 : 200).json({ ok: !(rap.erreurs || []).length, mode: 'rappels_webinaires', resultat: rap });
    } catch (e) {
      return res.status(502).json({ ok: false, mode: 'rappels_webinaires', error: e.message });
    }
  }

  // ⚠️ ALERTE « NIVEAU EN n/d » (Nadir, 25/10/2026) : « préviens-moi quand un niveau est
  // en ND, normalement ça ne devrait pas arriver ». Mode à part, appelé par le workflow
  // APRÈS l'envoi du brief : il ne touche ni aux destinataires ni à l'envoi. Un courriel
  // au coach, avec chaque valeur manquante et son motif en clair.
  if (req.body && req.body.alerte_marche) {
    const a = req.body.alerte_marche;
    const dest = process.env.ALERTE_BRIEF_DESTINATAIRE || 'clubtrader360@gmail.com';
    const motifs = (Array.isArray(a.motifs) ? a.motifs : []).map((m) => String(m).slice(0, 400)).slice(0, 20);
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">`
      + `<p><b>Brief du ${esc(a.date || '?')} : ${Number(a.nd) || motifs.length} valeur(s) de marché en n/d.</b></p>`
      + `<ul>${motifs.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`
      + (a.run ? `<p><a href="${esc(a.run)}">Voir le run</a></p>` : '') + `</div>`;
    const r = await sendBriefEmail({ to: dest, subject: `⚠️ Brief du ${a.date || '?'} : ${Number(a.nd) || motifs.length} valeur(s) en n/d`, html });
    console.log(`[DAILY-BRIEF] alerte n/d → ${dest} : ${r.success ? 'envoyée' : 'ÉCHEC ' + r.error}`);
    return res.status(r.success ? 200 : 502).json({ ok: r.success, mode: 'alerte_marche', error: r.error || null });
  }

  // #20 — dry run des destinataires tableur (validation avant envoi, aucun brief_html requis).
  if (req.body && req.body.dry_recipients === true) {
    try {
      const { recipients, stats } = await getBriefRecipients();
      console.log(`[DAILY-BRIEF] 📋 DRY recipients tableur: ${JSON.stringify(stats)}`);
      return res.status(200).json({ ok: true, mode: 'dry_recipients', stats, count: recipients.length, sample: recipients.slice(0, 8) });
    } catch (e) {
      return res.status(500).json({ ok: false, error: e.message });
    }
  }

  // ---- Synchro de la liste Brevo dédiée depuis le tableur ----
  // Modes greffés sur cet endpoint plutôt que sur une nouvelle route : on est à 10/12
  // fonctions serverless sur le plan Vercel, autant garder la marge.
  // Aucune incidence sur l'envoi : le brief part toujours via Resend. Ces deux modes
  // court-circuitent la génération et l'envoi, comme dry_recipients.
  const syncBrevoDry = req.body && req.body.dry_sync_brevo === true;
  const syncBrevoApply = req.body && req.body.sync_brevo === true;
  if (syncBrevoDry || syncBrevoApply) {
    const dryRun = syncBrevoDry;
    try {
      const { recipients, stats } = await getBriefRecipients();
      console.log(`[DAILY-BRIEF] 🔄 Sync Brevo (dryRun=${dryRun}) — tableur: ${JSON.stringify(stats)}`);
      const report = await syncList({ recipients, dryRun });
      console.log(`[DAILY-BRIEF] 🔄 Sync Brevo rapport: ${JSON.stringify(report)}`);
      return res.status(200).json({
        ok: true,
        mode: dryRun ? 'dry_sync_brevo' : 'sync_brevo',
        tableur_stats: stats,
        report,
      });
    } catch (e) {
      // Remontée explicite : une liste incomplète ou une synchro refusée doit se voir.
      console.error('[DAILY-BRIEF] ❌ Sync Brevo:', e);
      return res.status(500).json({ ok: false, mode: dryRun ? 'dry_sync_brevo' : 'sync_brevo', error: e.message });
    }
  }

  if (!RESEND_API_KEY && !DRY_RUN) return res.status(500).json({ error: 'Missing RESEND_API_KEY' });

  let { date, brief_html, only_user_id, test_emails } = req.body || {};
  ICONES_DU_RUN = req.body?.icones === 'essai' && process.env.VERCEL_ENV !== 'production' ? ICONES_ESSAI : ICONES_SITE;

  // ⛔ UN APERÇU DE BRANCHE N'ENVOIE QU'À DES ADRESSES DE TEST. Sans ce verrou, un appel
  // à l'aperçu sans `test_emails` partirait vers la liste des membres avec le code d'une
  // branche non fusionnée. Refus, avant toute lecture de la base.
  if (process.env.VERCEL_ENV !== 'production' && !(Array.isArray(test_emails) && test_emails.length)) {
    return res.status(403).json({ error: 'Aperçu de branche : envoi refusé sans test_emails' });
  }
  if (!date || !brief_html) {
    return res.status(400).json({ error: 'Champs requis : date (ISO AAAA-MM-JJ), brief_html' });
  }

  // Date longue française dérivée ICI, une fois, à partir de la seule date ISO.
  // Tous les emplacements qui l'affichent — sujet, ligne sous le bandeau, pied de
  // page, campagnes Brevo — lisent cette variable et aucune autre.
  let date_long_fr;
  try {
    date_long_fr = formatDateLongFr(date);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }

  // Défense finale anti-méta-commentaire (bug prod P1) : rejette AVANT tout appel Resend,
  // pour qu'un workflow buggé ne puisse jamais expédier un mail cassé aux élèves.
  // Motif tolérant : le wrapper peut porter un style inline (compat email).
  // Symétrique du garde du workflow (daily-brief.yml:104) — les deux DOIVENT rester alignés.
  // Historique : le run du 2026-08-21 a produit '<div class="brief-marche" style="font-family:Arial;…">',
  // brief valide rejeté par le motif littéral '<div class="brief-marche">' avec le '>' collé.
  if (!/<div[^>]*brief-marche/.test(brief_html)) {
    return res.status(400).json({ error: 'brief_html invalide : wrapper brief-marche absent' });
  }
  if (/^\s*(le brief|voici|j['´’]?ai|points cl|sauvegard|\/tmp\/)/i.test(brief_html)) {
    return res.status(400).json({ error: 'brief_html contient un méta-commentaire suspect' });
  }

  // Filet appliqué UNE fois, après validation : les deux variantes (membres et
  // prospects) partent du même brief_html, la correction vaut donc pour les deux.
  const _dash = stripLongDashes(brief_html);
  if (_dash.count > 0) {
    console.warn(`[DAILY-BRIEF] ✂️ ${_dash.count} tiret(s) long(s) remplacé(s) — la consigne du prompt système n'a pas tenu`);
  } else {
    console.log('[DAILY-BRIEF] ✂️ aucun tiret long à corriger');
  }
  brief_html = _dash.html;

  // Points pivots ES (29/10/2026) : relevés par le modèle sur Investing dans un commentaire
  // machine, CONTRÔLÉS ici (cohérence des sept niveaux, amplitude, règlement dans la barre),
  // et le commentaire est toujours retiré. ⚠️ La MÊME étape
  // est rejouée par le workflow pour l'archive du site (daily-brief.yml, reconstruction du
  // courriel) : les deux chemins doivent rester alignés.
  // BRIEF V22 : le corps est rendu et contrôlé par le code (outils/brief-v22.mjs). Ici,
  // DERNIER contrôle avant tout envoi, sur le courriel FINAL des deux variantes : aucun
  // « n/d », aucun jeton non remplacé, aucun deux-points ni tiret long (sujet compris).
  // Un échec rend 422 et rien ne part.
  const v22 = estBriefV22(brief_html);
  if (v22) {
    const motifsV22 = [...new Set(['members', 'prospects'].flatMap((variant) => controlerRedaction(
      wrapBriefHtml({ firstName: 'Trader', dateLongFr: date_long_fr, briefHtml: brief_html, variant }),
      { sujet: emailSubject(date_long_fr) })))];
    if (motifsV22.length) {
      console.error(`[DAILY-BRIEF] ⛔ Brief v22 refusé : ${motifsV22.join(' | ')}`);
      return res.status(422).json({ ok: false, error: 'brief v22 refusé par le contrôle final', motifs: motifsV22 });
    }
    console.log('[DAILY-BRIEF] ✅ Brief v22 : contrôle final passé (deux variantes, sujet compris)');
  }
  const _piv = v22 ? { html: brief_html, pivots: null, motif: 'v22 : pivots rendus par le code', motifCfd: 'v22' } : ajouterPivots(brief_html);
  brief_html = _piv.html;
  if (_piv.pivots) console.log(`[DAILY-BRIEF] 🎯 Pivots ES : P ${_piv.pivots.P} (barre déduite H ${_piv.pivots.haut} · B ${_piv.pivots.bas} · C ${_piv.pivots.cloture}, ${_piv.pivots.page || 'page non dite'})`);
  else console.warn(`[DAILY-BRIEF] ⚠️ Pivots ES NON ajoutés : ${_piv.motif}`);
  if (_piv.pivotsCfd) console.log(`[DAILY-BRIEF] 🎯 Pivots CFD : P ${_piv.pivotsCfd.P} (Cboe H ${_piv.pivotsCfd.haut} · B ${_piv.pivotsCfd.bas} · C ${_piv.pivotsCfd.cloture})`);
  else console.warn(`[DAILY-BRIEF] ⚠️ Pivots CFD NON ajoutés : ${_piv.motifCfd}`);

  // Codes partenaires (14/11/2026) : posés par wrapBriefHtml À LA PLACE de l'ancien
  // « mot de la communauté », juste avant la checklist. On trace ici où ils tombent :
  // « fin-du-corps » veut dire que la checklist n'a pas été trouvée dans le corps.
  console.log(`[DAILY-BRIEF] 🤝 Codes partenaires : ${insererPartenaires(brief_html).place}`);

  // Audit retiré du mail, conservé pour le diagnostic (réponse de l'endpoint + logs).
  // ---- Culture de marché : on trace, et on vérifie la concordance ----
  // La rotation est calculée par la MÊME fonction que celle qu'utilise le workflow pour
  // injecter la notion dans le prompt. La recalculer ici n'est pas une redondance : c'est
  // le seul moyen de constater que le HTML reçu porte bien le schéma du jour. Un modèle
  // qui reprend l'URL de la veille, ou qui l'invente, produit un brief où la définition
  // et l'image ne parlent pas de la même chose — et rien, dans le HTML, ne le signale.
  try {
    const notion = notionDuJour(date);
    if (!notion) {
      console.log('[DAILY-BRIEF] 📚 Culture : aucune notion disponible ce jour');
    } else if (brief_html.includes(notion.urlSchema)) {
      console.log(`[DAILY-BRIEF] 📚 Culture : ${notion.nom} (rotation ${notion.rang}, catalogue ${notion.rangCatalogue}) — schéma concordant`);
    } else if (/assets\/culture\//.test(brief_html)) {
      console.warn(`[DAILY-BRIEF] ⚠️ Culture : le brief porte un schéma qui n'est PAS celui du jour (attendu ${notion.urlSchema}). Texte et image risquent de ne pas parler de la même notion.`);
    } else {
      console.log(`[DAILY-BRIEF] 📚 Culture : ${notion.nom} attendue, section absente du brief (le modèle a passé son tour)`);
    }
  } catch (e) {
    // Un échec de rotation ne doit pas empêcher un brief de partir : c'est un contrôle,
    // pas une dépendance.
    console.warn('[DAILY-BRIEF] ⚠️ Contrôle culture impossible :', e.message);
  }

  const _audit = stripAuditComment(brief_html);
  const _briefBefore = Buffer.byteLength(brief_html, 'utf8');
  if (_audit.audit) {
    brief_html = _audit.html;
    console.log(`[DAILY-BRIEF] 🧾 Audit retiré du mail : ${_audit.removed} octets `
      + `(brief ${_briefBefore} → ${Buffer.byteLength(brief_html, 'utf8')} octets)`);
    console.log('[DAILY-BRIEF] 🧾 AUDIT QUALITÉ (conservé ici, hors du mail) :\n' + _audit.audit);
  } else {
    console.log('[DAILY-BRIEF] 🧾 Aucun commentaire d\'audit trouvé — HTML inchangé');
  }

  const onlyUserId = (only_user_id && String(only_user_id).trim()) || null;
  const t0 = Date.now();

  try {
    const supabase = createServiceClient();

    // Sélection des destinataires
    let recipients;
    if (Array.isArray(test_emails) && test_emails.length) {
      // Rodage : envoi ciblé à des adresses de test (source DB par email).
      const { data: u } = await supabase.from('users').select('uuid, email, name').in('email', test_emails);
      recipients = u || test_emails.map(e => ({ email: e, name: null }));
    } else if (onlyUserId) {
      // Test ciblé sur un élève : source DB (dispose de l'uuid pour le filtre).
      recipients = (await fetchEligibleStudents(supabase)).filter(u => u.uuid === onlyUserId);
      if (!recipients.length) {
        return res.status(404).json({ error: `User ${onlyUserId} non trouvé dans les éligibles (student actif, non en pause)`, date });
      }
    } else {
      // PRODUCTION (#20) : source de vérité = tableur Manu (col T prioritaire, fallback U).
      const { recipients: fromTableur, stats } = await getBriefRecipients();
      console.log(`[DAILY-BRIEF] 📋 tableur: rows=${stats.rows} inactifs=${stats.inactifs} no_email=${stats.no_valid_email} dup=${stats.duplicates} → kept=${stats.kept}`);
      recipients = fromTableur;
    }
    console.log(`[DAILY-BRIEF] 👥 ${recipients.length} destinataire(s)`);

    // ENVOI DE TEST SEULEMENT (test_emails) : `variant` choisit la version reçue
    // (members | prospects) et `prefixe_sujet` marque l'objet, ex. « [TEST polices] ».
    // Ignorés en production et avec only_user_id : la campagne Brevo n'en dépend pas.
    const estTest = Array.isArray(test_emails) && test_emails.length > 0;
    const varianteTest = estTest && req.body?.variant === 'prospects' ? 'prospects' : 'members';
    const prefixeTest = estTest && typeof req.body?.prefixe_sujet === 'string'
      ? req.body.prefixe_sujet.replace(/[\r\n]/g, ' ').trim().slice(0, 40) : '';
    const subject = (prefixeTest ? `${prefixeTest} ` : '') + emailSubject(date_long_fr);

    // ================================================================
    // ENVOI VIA CAMPAGNE BREVO — production uniquement
    // ================================================================
    // Restreint au mode production À DESSEIN : une campagne s'adresse à la LISTE
    // entière (listId 17). L'utiliser avec test_emails ou only_user_id enverrait le
    // brief aux 76 destinataires au lieu de la seule adresse ciblée — exactement
    // l'inverse d'un test. Ces deux modes, et DRY_RUN, restent sur Resend.
    const isProduction = !(Array.isArray(test_emails) && test_emails.length) && !onlyUserId;
    let fallbackReason = null;
    let campaignId = null;

    if (isProduction && !DRY_RUN) {
      try {
        // 1. La liste doit refléter le tableur AU MOMENT de l'envoi, pas la veille.
        const syncReport = await syncList({ recipients, dryRun: false });
        console.log(`[DAILY-BRIEF] 🔄 Sync avant envoi: ${JSON.stringify(syncReport)}`);

        // 2. Création, SAUF si Brevo a déjà une campagne du jour vers cette liste (24/12/2026,
        //    doublon après un faux échec). Tant que campaignId est null, repli Resend autorisé.
        // 3. Envoi, avec relecture de l'état si Brevo répond une erreur.
        const nomMembres = `Brief T360 — ${date}`;
        const campaign = await envoyerUneFois({ name: nomMembres, listId: syncReport.listId, surCampagne: (id) => { campaignId = id; }, creer: () => createCampaign({
          name: nomMembres,
          subject,
          // Personnalisation déléguée à Brevo : une campagne envoie UN html unique, le
          // prénom ne peut donc pas être injecté côté serveur comme sur Resend.
          // Le filtre `default` couvre les lignes du tableur sans prénom → "Bonjour Trader,".
          // Syntaxe SANS espaces autour de | et : — Brevo documente {{ contact.ATTR|filter }},
          // son langage dérive de Django, dont le parseur rejette les espaces.
          // Ce tag n'existe QUE sur ce chemin : sur le repli Resend il s'afficherait
          // littéralement, faute d'interpréteur.
          htmlContent: (() => {
            const _h = wrapBriefHtml({
              firstName: BREVO_FIRSTNAME_TAG,
              dateLongFr: date_long_fr,
              briefHtml: brief_html,
            });
            checkHtmlWeight(_h, 'campagne membres');
            return _h;
          })(),
          listId: syncReport.listId,
        }) });
        console.log(`[DAILY-BRIEF] ✅ Campagne ${campaignId} ("${campaign.name}") ${campaign.dejaPartie ? 'déjà partie, aucun renvoi' : 'envoyée'} (liste ${syncReport.listId})`);

        // 4. PROSPECTS — seulement une fois les membres servis. Isolé dans son propre
        //    try/catch : un échec ici est journalisé et remonté, mais n'interrompt rien
        //    et ne déclenche AUCUN repli. Le repli Resend reste réservé aux membres.
        const prospects = await sendProspectsCampaign({ date, subject, briefHtml: brief_html, dateLongFr: date_long_fr });

        console.log('[DAILY-BRIEF] ========== DONE ==========');
        return res.status(200).json({
          ok: true, date, mode: 'brevo', dry_run: false,
          audit: _audit.audit || null,
          members: { mode: 'brevo', campaignId, listId: syncReport.listId, recipients: syncReport.after, dejaPartie: campaign.dejaPartie },
          prospects,
          campaignId, listId: syncReport.listId,
          recipients: syncReport.after,
          fallbackReason: null,
          sync: syncReport,
          duration_ms: Date.now() - t0,
        });
      } catch (e) {
        // RÈGLE STRICTE : le repli n'est permis QUE si la campagne n'existe pas.
        // Une campagne créée puis doublée par Resend enverrait DEUX briefs aux 76
        // destinataires. Un échec après création (sendNow KO, timeout) se solde donc
        // par une erreur explicite : l'envoi se déclenche à la main depuis Brevo.
        if (campaignId) {
          console.error(`[DAILY-BRIEF] ❌ Campagne ${campaignId} créée mais NON envoyée:`, e);
          return res.status(500).json({
            ok: false, date, mode: 'brevo', campaignId,
            error: `Campagne ${campaignId} CRÉÉE mais envoi échoué : ${e.message}. ` +
                   `AUCUN repli Resend (risque de double envoi). Déclencher l'envoi à la main ` +
                   `depuis l'interface Brevo, campagne ${campaignId}.`,
            duration_ms: Date.now() - t0,
          });
        }
        // Contrôle anti-doublon illisible : on ignore si le brief est déjà parti, donc aucun
        // repli Resend. Le run échoue, l'alerte part, le lancement de secours réessaie.
        if (e.sansRepli) {
          console.error('[DAILY-BRIEF] ❌ Contrôle anti-doublon impossible, rien envoyé:', e);
          return res.status(500).json({
            ok: false, date, mode: 'brevo', campaignId: null,
            error: `Contrôle anti-doublon impossible, rien envoyé : ${e.message}`,
            duration_ms: Date.now() - t0,
          });
        }
        // Aucun destinataire exploitable → rien à envoyer, par Brevo comme par Resend.
        if (!recipients.length) {
          console.error('[DAILY-BRIEF] ❌ 0 destinataire, envoi refusé:', e);
          return res.status(500).json({
            ok: false, date, mode: 'brevo', campaignId: null,
            error: `Envoi refusé : 0 destinataire (${e.message}). Aucune campagne créée, aucun repli.`,
            duration_ms: Date.now() - t0,
          });
        }
        // Campagne non créée + destinataires valides → repli Resend, sans risque de doublon.
        fallbackReason = e.message;
        console.warn(`[DAILY-BRIEF] ⚠️ Campagne non créée → repli Resend. Raison: ${e.message}`);
      }
    }

    const results = [];
    let sent = 0, failed = 0;
    for (const u of recipients) {
      if (DRY_RUN) { results.push({ email: u.email, status: 'dry_run' }); continue; }
      const html = wrapBriefHtml({ firstName: firstNameOf(u.name), dateLongFr: date_long_fr, briefHtml: brief_html, variant: varianteTest });
      if (results.length === 0) checkHtmlWeight(html, 'envoi Resend');
      const r = await sendBriefEmail({ to: u.email, subject, html });
      if (r.success) { sent++; results.push({ email: u.email, status: 'sent', id: r.id }); }
      else { failed++; results.push({ email: u.email, status: 'error', error: r.error }); }
      await new Promise(r => setTimeout(r, 120)); // throttle anti rate-limit
    }

    console.log(`[DAILY-BRIEF] ${date} sent to ${sent} students (${failed} failed)`);
    console.log('[DAILY-BRIEF] ========== DONE ==========');
    return res.status(200).json({
      ok: true,
      date,
      mode: fallbackReason
        ? 'resend_fallback'
        : ((Array.isArray(test_emails) && test_emails.length) ? 'test_emails' : (onlyUserId ? 'test_user' : 'production')),
      dry_run: DRY_RUN,
      campaignId: null,
      audit: _audit.audit || null,
      // Repli / modes de test : aucune campagne, ni membres ni prospects.
      members: { mode: fallbackReason ? 'resend_fallback' : 'resend', campaignId: null, recipients: recipients.length, fallbackReason },
      prospects: { campaignId: null, sent: false, skipped: fallbackReason ? 'repli Resend réservé aux membres' : 'mode de test — aucune campagne' },
      fallbackReason,
      destinataires: recipients.length,
      recipients: recipients.length,
      sent,
      failed,
      variant: varianteTest,
      subject,
      results,
      duration_ms: Date.now() - t0,
    });
  } catch (e) {
    console.error('[DAILY-BRIEF] ❌', e);
    return res.status(500).json({ ok: false, error: e.message });
  }
}
