// 16/12 (Manu) : vue élève d un compte coach. ?vue=eleve l active, ?vue=coach la retire (mémorisé avant la connexion).
try {
  const vueQ = new URLSearchParams(location.search).get('vue');
  if (vueQ === 'eleve') localStorage.setItem('t360.vueEleve', '1');
  else if (vueQ === 'coach') localStorage.removeItem('t360.vueEleve');
} catch (e) { /* rien */ }
// ========================================
// SUPABASE AUTH - VERSION IIFE (ISOLÉE)
// ========================================

(() => {
    console.log('[LOAD] Chargement supabase-auth.js...');

    // Récupérer le client depuis window.supabaseClient (pas window.supabase)
    const supabase = window.supabaseClient; // Référence locale, pas redéclaration
    
    if (!supabase) {
        console.error('[ERROR] ERREUR : window.supabaseClient manquant (config non chargée ?)');
        throw new Error('supabaseClient manquant');
    }

    console.log('[OK] Client Supabase récupéré depuis window.supabaseClient');

    // ========================================
    // UN SEUL ESPACE À L'ÉCRAN (30/11/2026)
    // ========================================
    // ⛔ Jamais `el.style.display = ...` sur les cinq conteneurs de premier niveau.
    // Une écriture simple PERD contre une règle `!important` (téléphone : l'interface
    // coach restait sous l'écran de connexion), et une écriture simple « flex » EFFACE
    // le masquage `important` posé par supabase-acces.js (un espace réapparaissait sous
    // l'autre). Même écriture que `montrer()` de supabase-acces.js.
    const ESPACES_ECRAN = ['authScreen', 'choixEspace', 'coachApp', 'mainApp', 'formationApp'];
    const poser = (el, valeur) => { if (el) el.style.setProperty('display', valeur, 'important'); };
    /** Affiche `id` et masque les quatre autres. `mode` : flex (défaut) ou block. */
    function afficherSeul(id, mode) {
        ESPACES_ECRAN.forEach((autre) => {
            if (autre !== id) poser(document.getElementById(autre), 'none');
        });
        poser(document.getElementById(id), mode || 'flex');
    }
    /** Vrai si supabase-acces.js a déjà orienté vers la formation ou l'écran de choix. */
    function dejaOriente() {
        return ['formationApp', 'choixEspace'].some((id) => {
            const el = document.getElementById(id);
            return el && getComputedStyle(el).display !== 'none';
        });
    }

    // ========================================
    // FONCTION : LOGIN ÉLÈVE
    // ========================================
    async function login() {
        const loginEmail = document.getElementById('loginEmail').value.trim();
        const loginPassword = document.getElementById('loginPassword').value;

        if (!loginEmail || !loginPassword) {
            alert('Veuillez remplir tous les champs');
            return;
        }

        try {
            console.log('[EMAIL] Tentative de connexion élève:', loginEmail);

            const { data, error } = await supabase.auth.signInWithPassword({
                email: loginEmail,
                password: loginPassword
            });

            if (error) {
                console.error('[ERROR] Erreur auth:', error.message);
                // Compte bloqué (impayé, 22/12) : dire la vraie raison, pas « mot de passe incorrect ».
                if (error.code === 'user_banned' || /banned/i.test(error.message || '')) {
                    alert('Tes accès sont suspendus. Si un paiement est en retard, règle-le avec le lien reçu par e-mail : tout revient automatiquement. Une question ? contact@trader360.fr');
                    return;
                }
                alert('Email ou mot de passe incorrect');
                return;
            }

            console.log('[OK] Authentification réussie');
            console.log('[USER] UUID utilisateur:', data.user.id);

            // Store the Auth UUID globally (source of truth)
            window.currentUserAuthId = data.user.id;

            const { data: userData, error: userError } = await supabase
                .from('users')
                .select('*')
                .eq('uuid', data.user.id)
                .single();

            if (userError) {
                console.error('[ERROR] Erreur récupération user:', userError);
                alert('Erreur lors de la récupération des données utilisateur');
                await supabase.auth.signOut({ scope: 'local' });
                return;
            }

            // Vérifier le statut de l'utilisateur
            if (userData.status === 'revoked') {
                console.warn('[WARN] Compte révoqué');
                alert('Votre compte a été désactivé. Contactez un administrateur.');
                await supabase.auth.signOut({ scope: 'local' });
                return;
            }

            if (userData.status === 'pending') {
                console.warn('[WARN] Compte en attente de validation');
                alert('Votre compte est en attente de validation par un coach. Vous recevrez une notification une fois approuvé.');
                await supabase.auth.signOut({ scope: 'local' });
                return;
            }

            window.currentUser = userData;
            window.currentUserUuid = userData && userData.uuid ? userData.uuid : window.currentUserAuthId;

            // ⛔ 04/12/2026 : UN SEUL BOUTON DE CONNEXION POUR TOUT LE MONDE (03/12). Un coach passe donc
            // par ici, et cette fonction ne savait faire que l'élève : elle affichait le journal et
            // posait `visibility:hidden` sur #coachApp. Au clic sur « Espace coach », l'espace était
            // bien mis en `display:flex`… mais restait invisible : page blanche, sans aucune erreur.
            // Un coach arrive maintenant dans SON interface, exactement comme restoreSession().
            // 16/12 19h48 (Manu) : en vue élève, le coach qui se connecte par le formulaire commun ne doit pas
            // tomber dans l espace coach. On recharge : la restauration de session ouvre l appli comme un élève.
            try { if (['coach', 'admin'].includes(userData.role) && localStorage.getItem('t360.vueEleve') === '1') { location.reload(); return; } } catch (e) { /* rien */ }
            if (['coach', 'admin'].includes(userData.role)) {
                console.log('[OK] Connexion coach par le formulaire commun:', userData.email);
                const coachAppC = document.getElementById('coachApp');
                const mainAppC = document.getElementById('mainApp');
                afficherSeul('coachApp');
                if (coachAppC) { coachAppC.style.visibility = 'visible'; coachAppC.style.opacity = '1'; }
                if (mainAppC) { mainAppC.style.visibility = 'visible'; mainAppC.style.opacity = '1'; }
                try {
                    const routedFromUrl = typeof window.routeFromHash === 'function' && window.routeFromHash();
                    if (!routedFromUrl && typeof window.showCoachSection === 'function') await window.showCoachSection('coachDashboard');
                } catch (e) { console.warn('[AUTH] showCoachSection a échoué:', e); }
                try { if (typeof loadCoachRegistrationsFromSupabase === 'function') await loadCoachRegistrationsFromSupabase(); }
                catch (e) { console.warn('[AUTH] loadCoachRegistrations a échoué:', e); }
                return;
            }
            console.log('[OK] Connexion élève réussie:', userData.email);
            // #19 — vérifier l'acceptation légale (modal bloquant si périmée / jamais acceptée).
            setTimeout(() => window.maybePromptLegalConsent && window.maybePromptLegalConsent(), 500);

            // Affichage de l'interface (version simple sans showMainApp)
            const authScreen = document.getElementById('authScreen');
            const mainApp = document.getElementById('mainApp');
            const coachApp = document.getElementById('coachApp');
            const userInfo = document.getElementById('userInfo');
            
            // ✅ Un seul espace : le journal, sauf si supabase-acces.js a déjà
            // orienté vers la formation ou l'écran de choix (on ne l'écrase pas).
            if (coachApp) {
                coachApp.style.visibility = 'hidden';
                coachApp.style.opacity = '0';
            }
            if (!dejaOriente()) afficherSeul('mainApp');
            else { poser(authScreen, 'none'); poser(coachApp, 'none'); }

            if (mainApp) {
                mainApp.style.visibility = 'visible';
                mainApp.style.opacity = '1';

                // Appliquer la route depuis l'URL si présente (refresh / lien direct),
                // sinon laisser la section par défaut (dashboard).
                if (typeof window.routeFromHash === 'function') {
                    window.routeFromHash();
                }
            }
            
            // Afficher le nom (ou email si pas de nom) sous le logo
            if (userInfo) {
                // Le prénom seul (Nadir, 22/10) : premier mot du nom, sinon l'adresse.
                const displayName = String(window.currentUser.name || '').trim().split(/\s+/)[0] || window.currentUser.email;
                userInfo.textContent = displayName;
                console.log('[OK] Nom affiché:', displayName);
            }
            
            // ✅ CHARGER ET AFFICHER LES DONNÉES AUTOMATIQUEMENT APRÈS LA CONNEXION
            console.log('[AUTH] 🔄 Chargement automatique des données après connexion...');
            
            // Attendre un peu que l'UI soit prête, puis rafraîchir tout
            setTimeout(async () => {
                if (typeof window.refreshAllModules === 'function') {
                    console.log('[AUTH] ✅ Appel refreshAllModules()...');
                    await window.refreshAllModules();
                    console.log('[AUTH] ✅ Données chargées et affichées automatiquement');
                } else {
                    console.warn('[AUTH] ⚠️ refreshAllModules non disponible, chargement manuel...');

                    // Fallback : charger manuellement
                    if (typeof window.loadAccounts === 'function') {
                        console.log('[OK] Appel window.loadAccounts()');
                        await window.loadAccounts();
                    }

                    if (typeof window.loadTrades === 'function') {
                        console.log('[OK] Appel window.loadTrades()');
                        await window.loadTrades();
                    }

                    if (typeof window.loadJournalEntries === 'function') {
                        console.log('[OK] Appel window.loadJournalEntries()');
                        await window.loadJournalEntries();
                    }
                }

                // Autosync Tradovate (fire-and-forget). Si l'élève n'a pas
                // de connexion Tradovate, le backend renvoie 200 avec
                // synced={} — pas d'effet de bord.
                if (typeof window.tradovateAutosync === 'function') {
                    console.log('[AUTH] 🔄 Déclenchement autosync Tradovate...');
                    window.tradovateAutosync();
                }
            }, 500); // Attendre 500ms que l'UI soit prête

        } catch (err) {
            console.error('[ERROR] Erreur inattendue login:', err);
            alert('Erreur lors de la connexion');
        }
    }

    // ========================================
    // FONCTION : LOGIN COACH
    // ========================================
    async function coachLogin() {
        const coachEmail = document.getElementById('coachEmail').value.trim();
        const coachPassword = document.getElementById('coachCode').value;

        if (!coachEmail || !coachPassword) {
            const errorElement = document.getElementById('coachError');
            if (errorElement) {
                errorElement.textContent = 'Veuillez remplir tous les champs';
                errorElement.classList.remove('hidden');
            }
            return;
        }

        try {
            console.log('[COACH] Tentative de connexion coach:', coachEmail);

            const { data, error } = await supabase.auth.signInWithPassword({
                email: coachEmail,
                password: coachPassword
            });

            if (error) {
                console.error('[ERROR] Erreur auth coach:', error.message);
                const errorElement = document.getElementById('coachError');
                if (errorElement) {
                    errorElement.textContent = 'Email ou mot de passe incorrect';
                    errorElement.classList.remove('hidden');
                }
                return;
            }

            console.log('[OK] Authentification coach réussie');
            console.log('[USER] UUID coach:', data.user.id);

            const { data: coachData, error: coachError } = await supabase
                .from('users')
                .select('*')
                .eq('uuid', data.user.id)
                .eq('role', 'coach')
                .single();

            if (coachError || !coachData) {
                console.error('[ERROR] Utilisateur non coach ou erreur:', coachError);
                const errorElement = document.getElementById('coachError');
                if (errorElement) {
                    errorElement.textContent = 'Cet utilisateur n\'est pas un coach';
                    errorElement.classList.remove('hidden');
                }
                await supabase.auth.signOut({ scope: 'local' });
                return;
            }

            window.currentUser = coachData;
            console.log('[OK] Connexion coach réussie:', coachData.email);
            // 16/12 (Manu) : en vue élève, on recharge pour ouvrir l appli comme un élève (voir la restauration de session).
            try { if (localStorage.getItem('t360.vueEleve') === '1') { location.reload(); return; } } catch (e) { /* rien */ }
            // #19 — le coach est aussi soumis aux conditions (sur son propre compte).
            setTimeout(() => window.maybePromptLegalConsent && window.maybePromptLegalConsent(), 500);

            const authScreen = document.getElementById('authScreen');
            const mainApp = document.getElementById('mainApp');
            const coachApp = document.getElementById('coachApp');
            
            console.log('[DEBUG] Elements trouvés:', {
                authScreen: authScreen ? 'OUI' : 'NON',
                mainApp: mainApp ? 'OUI' : 'NON',
                coachApp: coachApp ? 'OUI' : 'NON'
            });
            
            // ✅ NETTOYAGE COMPLET : Réinitialiser l'état de coachApp
            if (coachApp) {
                // Forcer la visibilité et réinitialiser le style
                coachApp.style.visibility = 'visible';
                coachApp.style.opacity = '1';
                
                // Réinitialiser toutes les sections
                const sections = coachApp.querySelectorAll('.section');
                sections.forEach(section => {
                    section.classList.add('hidden');
                });
                
                console.log('[COACH] ✅ Nettoyage de coachApp effectué');
            }
            
            if (mainApp) mainApp.style.visibility = 'hidden';
            afficherSeul('coachApp');  // L'interface COACH, et rien d'autre

            console.log('[DEBUG] showCoachSection existe?', typeof showCoachSection);
            console.log('[DEBUG] loadCoachDashboard existe?', typeof window.loadCoachDashboard);
            
            // Appliquer la route depuis l'URL si présente, sinon dashboard par défaut
            const routedFromUrl = typeof window.routeFromHash === 'function' && window.routeFromHash();
            if (!routedFromUrl) {
                if (typeof showCoachSection === 'function') {
                    console.log('[DEBUG] Appel de showCoachSection(coachDashboard)...');
                    await showCoachSection('coachDashboard');
                } else {
                    console.error('[ERROR] showCoachSection n\'existe pas !');
                }
            }

            if (typeof loadCoachRegistrationsFromSupabase === 'function') {
                await loadCoachRegistrationsFromSupabase();
            }
            // ⚠️ NE PAS appeler refreshAllModules() pour le Coach !
            // refreshAllModules() est uniquement pour les élèves

        } catch (err) {
            console.error('[ERROR] Erreur inattendue coach login:', err);
            const errorElement = document.getElementById('coachError');
            if (errorElement) {
                errorElement.textContent = 'Erreur lors de la connexion coach';
                errorElement.classList.remove('hidden');
            }
        }
    }

    // ========================================
    // FONCTION : LOGOUT
    // ========================================
    async function logout() {
        console.log('[LOGOUT] Déconnexion...');

        // 1. signOut local-only — kill la session client + storage sans appel réseau.
        //    Le scope 'global' par défaut attend le serveur ; s'il échoue, autoRefreshToken
        //    peut réécrire le jeton dans le storage juste après notre purge manuelle.
        try {
            const { error } = await supabase.auth.signOut({ scope: 'local' });
            if (error) console.warn('[LOGOUT] signOut error (on continue):', error);
        } catch (e) {
            console.warn('[LOGOUT] signOut a throw (on continue):', e);
        }

        // 2. Purge MANUELLE — couvre les cas où le custom adapter n'a pas nettoyé.
        try {
            [sessionStorage, localStorage].forEach(store => {
                Object.keys(store).forEach(k => {
                    if (/^sb-.*-auth-token/.test(k) || k === 'supabase.auth.token') {
                        store.removeItem(k);
                    }
                });
            });
        } catch (_) {}

        // 3. Reset état JS
        window.currentUser = null;
        window.currentUserAuthId = null;
        window.currentUserUuid = null;

        // 4. Reset URL — sinon routeFromHash() rebascule sur la dernière section.
        try { history.replaceState(null, '', '/'); } catch (_) {}

        // 5. Reload propre
        location.reload();
    }

    // ========================================
    // FONCTIONS UI
    // ========================================
    function showLoginForm() {
        const loginForm = document.getElementById('loginForm');
        const coachLoginForm = document.getElementById('coachLoginForm');
        
        if (loginForm) loginForm.style.display = 'block';
        if (coachLoginForm) coachLoginForm.style.display = 'none';
        
        console.log(' Formulaire login affiché');
    }

    function showCoachLogin() {
        const loginForm = document.getElementById('loginForm');
        const coachLoginForm = document.getElementById('coachLoginForm');
        
        if (loginForm) loginForm.style.display = 'none';
        if (coachLoginForm) coachLoginForm.style.display = 'block';
        
        console.log(' Formulaire coach login affiché');
    }

    // ========================================
    // FONCTION : RESTAURER LA SESSION AU CHARGEMENT
    // (la BDD reste la source de vérité — chaque requête est validée
    //  par RLS côté Supabase via le JWT que la lib gère pour nous)
    // ========================================
    async function restoreSession() {
        const authScreen = document.getElementById('authScreen');
        const mainApp = document.getElementById('mainApp');
        const coachApp = document.getElementById('coachApp');
        const userInfo = document.getElementById('userInfo');

        // 🛟 Garantie absolue : si on plante n'importe où, on remet la home en place.
        const ensureHomeVisibleOnFailure = () => {
            afficherSeul('authScreen');
        };

        try {
            const { data: { session }, error } = await supabase.auth.getSession();
            if (error) {
                console.warn('[AUTH] getSession error:', error.message);
                ensureHomeVisibleOnFailure();
                return false;
            }
            if (!session || !session.user) {
                console.log('[AUTH] Aucune session active');
                ensureHomeVisibleOnFailure();
                return false;
            }

            // Source de vérité : BDD. Validation profil + statut AVANT tout changement d'UI.
            const { data: userData, error: userError } = await supabase
                .from('users').select('*').eq('uuid', session.user.id).single();

            if (userError || !userData) {
                console.warn('[AUTH] Profil introuvable / token invalide → signOut');
                try { await supabase.auth.signOut({ scope: 'local' }); } catch (_) {}
                ensureHomeVisibleOnFailure();
                return false;
            }
            if (userData.status === 'revoked' || userData.status === 'pending') {
                console.warn('[AUTH] Statut bloquant:', userData.status);
                try { await supabase.auth.signOut({ scope: 'local' }); } catch (_) {}
                ensureHomeVisibleOnFailure();
                return false;
            }

            // À partir d'ici, la session est validée par la BDD. On hydrate l'état.
            // authId reste TOUJOURS celui du compte loggé (le JWT ne change pas).
            window.currentUserAuthId = session.user.id;

            // ── COACH VIEW (#80) : override central. Si un state coach-view est actif ET
            //    que le compte loggé est bien un coach/admin, on hydrate currentUser avec la
            //    ligne de l'ÉLÈVE consulté → toutes les requêtes .eq('user_id', currentUser.uuid)
            //    pointent l'élève. Lecture seule garantie par la garde du client Supabase + CSS.
            let effectiveUser = userData;
            let coachViewing = false;
            if (window.CoachView && window.CoachView.isActive()) {
                // Le statut est déjà validé plus haut (revoked/pending → signOut) : on se fie au rôle.
                const isCoachAccount = ['coach', 'admin'].includes(userData.role);
                if (!isCoachAccount) {
                    console.warn('[COACH-VIEW] state présent mais compte non-coach → purge.');
                    window.CoachView.exit();
                    return false;
                }
                const viewedUuid = window.CoachView.getViewedUuid();
                const { data: studentRow, error: sErr } = await supabase
                    .from('users').select('*').eq('uuid', viewedUuid).single();
                if (sErr || !studentRow) {
                    console.warn('[COACH-VIEW] élève introuvable → purge.', viewedUuid);
                    window.CoachView.exit();
                    return false;
                }
                effectiveUser = studentRow;
                coachViewing = true;
                console.log('[COACH-VIEW] ✅ vue lecture seule du journal de', studentRow.email);
            }

            // 16/12 19h44 (Manu) : « vue élève » d un compte coach (?vue=eleve, mémorisée) : toute l appli
            // s affiche comme pour un élève, sur le compte du coach. Ne donne aucun droit (la RLS reste celle du coach).
            const vueEleve = (() => { try { return localStorage.getItem('t360.vueEleve') === '1'; } catch (e) { return false; } })();
            if (vueEleve && !coachViewing && ['coach', 'admin'].includes(userData.role)) {
                effectiveUser = { ...userData, role: 'student' };
                coachViewing = false;
                window.T360VueEleve = true;
            }
            window.currentUser = effectiveUser;
            window.currentUserUuid = effectiveUser.uuid || session.user.id;
            // #19 — check légal (la fonction s'auto-skippe en coach-view via CoachView.isActive()).
            setTimeout(() => window.maybePromptLegalConsent && window.maybePromptLegalConsent(), 600);

            // En coach-view on force le rendu de la vue ÉLÈVE, quel que soit le rôle réel.
            const renderRole = (coachViewing || window.T360VueEleve) ? 'student' : userData.role;

            // Étape critique : on bascule l'UI. On encapsule pour pouvoir rollback.
            try {
                if (renderRole === 'coach') {
                    afficherSeul('coachApp');
                    if (coachApp) {
                        coachApp.style.visibility = 'visible';
                        coachApp.style.opacity = '1';
                    }
                    // Best-effort : si le routing échoue, ce n'est pas bloquant.
                    try {
                        const routedFromUrl = typeof window.routeFromHash === 'function' && window.routeFromHash();
                        if (!routedFromUrl && typeof showCoachSection === 'function') {
                            await showCoachSection('coachDashboard');
                        }
                    } catch (e) { console.warn('[AUTH] showCoachSection a échoué:', e); }
                    try {
                        if (typeof loadCoachRegistrationsFromSupabase === 'function') {
                            await loadCoachRegistrationsFromSupabase();
                        }
                    } catch (e) { console.warn('[AUTH] loadCoachRegistrations a échoué:', e); }
                } else {
                    // ⚠️ Le journal, sauf si l'orientation a déjà eu lieu (formation, choix).
                    if (!dejaOriente()) afficherSeul('mainApp');
                    else { poser(authScreen, 'none'); poser(coachApp, 'none'); }
                    if (mainApp) {
                        mainApp.style.visibility = 'visible';
                        mainApp.style.opacity = '1';
                    }
                    if (userInfo) userInfo.textContent = String(effectiveUser.name || '').trim().split(/\s+/)[0] || effectiveUser.email;
                    // Coach-view : bandeau lecture seule + grisage des écritures.
                    if (coachViewing && window.CoachView) {
                        try { window.CoachView.activateUI(); } catch (_) {}
                    }
                    try { if (typeof window.routeFromHash === 'function') window.routeFromHash(); }
                    catch (e) { console.warn('[AUTH] routeFromHash a échoué:', e); }
                    setTimeout(() => {
                        if (typeof window.refreshAllModules === 'function') {
                            window.refreshAllModules().catch(e => console.warn('[AUTH] refreshAllModules:', e));
                        }
                    }, 300);
                }
            } catch (uiErr) {
                console.error('[AUTH] Échec basculement UI → rollback vers home:', uiErr);
                ensureHomeVisibleOnFailure();
                return false;
            }

            console.log('[AUTH] ✅ Session restaurée pour:', userData.email, '(role:', userData.role + ')');
            return true;
        } catch (err) {
            console.error('[AUTH] Erreur restoreSession:', err);
            ensureHomeVisibleOnFailure();
            return false;
        }
    }

    // ========================================
    // ÉCOUTER LES CHANGEMENTS DE SESSION
    // (gère le refresh auto du token, signOut multi-onglets, etc.)
    // ========================================
    supabase.auth.onAuthStateChange((event, session) => {
        console.log('[AUTH] État:', event, session ? '(session active)' : '(pas de session)');
        if (event === 'SIGNED_OUT') {
            window.currentUser = null;
            window.currentUserAuthId = null;
            window.currentUserUuid = null;
            // Filet de sécurité — purge même en cas de signOut depuis un autre onglet.
            try {
                [sessionStorage, localStorage].forEach(store => {
                    Object.keys(store).forEach(k => {
                        if (/^sb-.*-auth-token/.test(k)) store.removeItem(k);
                    });
                });
            } catch (_) {}
        }
        // ⚠️ UN SEUL POINT D'ACCROCHE pour les deux droits, et il est ici. Les
        // quatre endroits qui dévoilent `#mainApp` plus haut auraient dû être
        // touchés un par un, et l'un d'eux aurait fini par être oublié sans que
        // rien ne le signale. `onAuthStateChange` passe à chaque ouverture de
        // session, quel que soit le chemin emprunté.
        if (session && window.Acces && typeof window.Acces.orienter === 'function') {
            window.Acces.orienter().catch((e) => console.error('[ACCES] orientation :', e));
        }
        // SIGNED_IN, TOKEN_REFRESHED : rien à faire, la lib gère le token automatiquement
    });

    // ========================================
    // EXPORT DES FONCTIONS
    // ========================================
    window.login = login;
    window.coachLogin = coachLogin;
    window.logout = logout;
    window.showLoginForm = showLoginForm;
    window.showCoachLogin = showCoachLogin;
    window.restoreSession = restoreSession;

    console.log('[OK] supabase-auth.js chargé - Fonctions exportées:',
        'login, coachLogin, logout, restoreSession, show*');
})();
