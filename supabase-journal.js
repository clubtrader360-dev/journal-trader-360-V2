/**
 * =================================================================
 * JOURNAL TRADER 360 - JOURNAL MODULE
 * Version: FINALE PRO - IIFE isolée
 * Convention: TOUJOURS utiliser user_id = currentUser.uuid
 * =================================================================
 */

(() => {
    console.log('[REGISTER] Chargement supabase-journal.js...');
    
    // Récupérer le client Supabase depuis window.supabaseClient (créé par config.js)
    const supabase = window.supabaseClient || window.supabase;
    
    if (!supabase) {
        console.error('[ERROR] window.supabaseClient manquant (config non chargée ?)');
        throw new Error('supabaseClient manquant');
    }

    // ===== FONCTION AJOUT/MODIFICATION NOTE =====
    async function addNote() {
        console.log('[JOURNAL] addNote() - START');
        
        // Vérification utilisateur
        if (!window.currentUser || !window.currentUser.uuid) {
            console.error('[JOURNAL] ❌ Utilisateur non connecté');
            alert('❌ Vous devez être connecté pour ajouter une note.');
            return { data: null, error: 'User not logged in' };
        }
        
        // Vérifier si on est en mode édition
        const modal = document.getElementById('addNoteModal');
        const editingIdRaw = modal?.dataset.editingId;
        const editingId = editingIdRaw ? parseInt(editingIdRaw, 10) : null;
        const isEditing = editingId && !isNaN(editingId);
        
        console.log('[JOURNAL] Mode:', isEditing ? 'ÉDITION' : 'AJOUT', 'ID (brut):', editingIdRaw, 'ID (converti):', editingId);
        
        // Récupération des données du formulaire
        const noteDate = document.getElementById('noteDate')?.value;
        const noteText = document.getElementById('noteText')?.value;
        const emotionBefore = document.getElementById('emotionBefore')?.value;
        const emotionAfter = document.getElementById('emotionAfter')?.value;
        const sessionRating = document.getElementById('sessionRating')?.value;
        const imageFile = document.getElementById('noteImage')?.files[0];
        const imageFile2 = document.getElementById('noteImage2')?.files[0];
        const noTradeToday = document.getElementById('noTradeToday')?.checked || false;
        
        // ✅ NOUVEAUX CHAMPS : Points positifs & Erreurs
        const selectedPositives = Array.from(
            document.querySelectorAll('.positive-checkbox:checked')
        ).map(cb => cb.value);
        
        const selectedErrors = Array.from(
            document.querySelectorAll('.error-checkbox:checked')
        ).map(cb => cb.value);
        // Anciens choix qui ne sont plus proposés : gardés en modification (ils étaient perdus à l'enregistrement).
        if (isEditing) { selectedPositives.push(...(modal._anciensPlus || [])); selectedErrors.push(...(modal._anciensMoins || [])); }
        
        // Validation
        if (!noteDate || !noteText) {
            console.error('[JOURNAL] ❌ Champs obligatoires manquants');
            alert('Il manque la date ou le récit de ta séance.');
            return { data: null, error: 'Missing required fields' };
        }
        
        console.log('[JOURNAL] Données collectées:', { 
            noteDate, 
            noteText, 
            emotionBefore, 
            emotionAfter, 
            sessionRating, 
            hasImage: !!imageFile, 
            hasImage2: !!imageFile2, 
            noTradeToday,
            positivePoints: selectedPositives.length,
            errors: selectedErrors.length
        });
        
        // Upload de l'image si présente
        let imageUrl = null;
        let imageUrl2 = null;
        
        // ✅ Si on est en mode édition, charger l'ancienne image
        if (isEditing) {
            console.log('[JOURNAL] 🔍 Mode édition - Chargement de l\'ancienne image...');
            try {
                const { data: oldEntry, error: loadError } = await supabase
                    .from('journal_entries')
                    .select('image_url, image_url_2')
                    .eq('id', editingId)
                    .eq('user_id', window.currentUser.uuid)
                    .single();
                
                if (!loadError && oldEntry) {
                    imageUrl = oldEntry.image_url;
                    // ✅ image_url_2 peut ne pas exister si la colonne n'est pas encore créée
                    imageUrl2 = oldEntry.image_url_2 || null;
                    console.log('[JOURNAL] ✅ Anciennes images chargées:', imageUrl, imageUrl2);
                } else {
                    // ⚠️ Si l'erreur est liée à image_url_2 manquante, on l'ignore
                    if (loadError && loadError.message && loadError.message.includes('image_url_2')) {
                        console.warn('[JOURNAL] ⚠️ Colonne image_url_2 non disponible (ignorée)');
                        // Réessayer sans image_url_2
                        const { data: oldEntry2, error: loadError2 } = await supabase
                            .from('journal_entries')
                            .select('image_url')
                            .eq('id', editingId)
                            .eq('user_id', window.currentUser.uuid)
                            .single();
                        
                        if (!loadError2 && oldEntry2) {
                            imageUrl = oldEntry2.image_url;
                            console.log('[JOURNAL] ✅ Ancienne image chargée (sans image_url_2):', imageUrl);
                        }
                    } else {
                        console.warn('[JOURNAL] ⚠️ Impossible de charger l\'ancienne image:', loadError);
                    }
                }
            } catch (err) {
                console.error('[JOURNAL] ❌ Exception chargement ancienne image:', err);
            }
        }
        
        // Image retirée dans le formulaire : elle est retirée de la séance (23/12/2026)
        const retiree = (n) => { const i = document.getElementById(n); return !!(i && i.dataset.retiree); };
        if (isEditing && retiree('noteImage')) imageUrl = null;
        const image2Retiree = isEditing && retiree('noteImage2');
        if (image2Retiree) imageUrl2 = null;

        // ✅ Si une nouvelle image est uploadée, elle remplace l'ancienne
        if (imageFile) {
            console.log('[JOURNAL] 📤 Upload de l\'image:', imageFile.name);
            
            try {
                // Créer un nom de fichier unique
                const fileExt = imageFile.name.split('.').pop();
                const fileName = `${window.currentUser.uuid}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
                
                console.log('[JOURNAL] Nom du fichier:', fileName);
                
                // Upload vers Supabase Storage
                const { data: uploadData, error: uploadError } = await supabase.storage
                    .from('journal-images') // Nom du bucket (à créer dans Supabase)
                    .upload(fileName, imageFile, {
                        cacheControl: '3600',
                        upsert: false
                    });
                
                if (uploadError) {
                    console.error('[JOURNAL] ❌ Erreur upload image:', uploadError);
                    alert('⚠️ Erreur lors de l\'upload de l\'image. La note sera enregistrée sans image.');
                } else {
                    console.log('[JOURNAL] ✅ Image uploadée:', uploadData);
                    
                    // Construire l'URL publique manuellement à partir de l'URL du client
                    const supabaseUrl = supabase.supabaseUrl || 'https://zgihbpgoorymomtsbxpz.supabase.co';
                    imageUrl = `${supabaseUrl}/storage/v1/object/public/journal-images/${fileName}`;
                    
                    console.log('[JOURNAL] 🔗 URL publique (manuelle):', imageUrl);
                }
            } catch (uploadErr) {
                console.error('[JOURNAL] ❌ Exception upload:', uploadErr);
                alert('⚠️ Erreur lors de l\'upload de l\'image. La note sera enregistrée sans image.');
            }
        }
        
        // ✅ Upload de la 2ème image si présente
        if (imageFile2) {
            console.log('[JOURNAL] 📤 Upload de la 2ème image:', imageFile2.name);
            
            try {
                // Créer un nom de fichier unique
                const fileExt2 = imageFile2.name.split('.').pop();
                const fileName2 = `${window.currentUser.uuid}/${Date.now()}_${Math.random().toString(36).substring(7)}_2.${fileExt2}`;
                
                console.log('[JOURNAL] Nom du fichier 2:', fileName2);
                
                // Upload vers Supabase Storage
                const { data: uploadData2, error: uploadError2 } = await supabase.storage
                    .from('journal-images') // Nom du bucket (à créer dans Supabase)
                    .upload(fileName2, imageFile2, {
                        cacheControl: '3600',
                        upsert: false
                    });
                
                if (uploadError2) {
                    console.error('[JOURNAL] ❌ Erreur upload image 2:', uploadError2);
                    alert('⚠️ Erreur lors de l\'upload de la 2ème image. La note sera enregistrée sans cette image.');
                } else {
                    console.log('[JOURNAL] ✅ Image 2 uploadée:', uploadData2);
                    
                    // Construire l'URL publique manuellement à partir de l'URL du client
                    const supabaseUrl = supabase.supabaseUrl || 'https://zgihbpgoorymomtsbxpz.supabase.co';
                    imageUrl2 = `${supabaseUrl}/storage/v1/object/public/journal-images/${fileName2}`;
                    
                    console.log('[JOURNAL] 🔗 URL publique 2 (manuelle):', imageUrl2);
                }
            } catch (uploadErr2) {
                console.error('[JOURNAL] ❌ Exception upload 2:', uploadErr2);
                alert('⚠️ Erreur lors de l\'upload de la 2ème image. La note sera enregistrée sans cette image.');
            }
        }
        
        // Construction du payload
        const noteData = {
            user_id: window.currentUser.uuid,
            entry_date: noteDate,
            content: noteText.trim(),
            emotion_before: emotionBefore || null,
            emotion_after: emotionAfter || null,
            session_rating: sessionRating ? parseInt(sessionRating) : null,
            image_url: imageUrl,
            no_trade: noTradeToday,
            session_start: document.getElementById('noteDebut')?.value || null,
            session_end: document.getElementById('noteFin')?.value || null,
            positive_points: selectedPositives,  // ✅ NOUVEAU
            errors_committed: selectedErrors     // ✅ NOUVEAU
        };
        
        // ✅ Ajouter image_url_2 UNIQUEMENT si elle existe (pour compatibilité)
        if (imageUrl2 || image2Retiree) {
            noteData.image_url_2 = imageUrl2;
        }
        
        console.log('[JOURNAL] Payload final:', noteData);
        
        try {
            let data, error;
            
            if (isEditing) {
                // MODE ÉDITION : Update
                console.log('[JOURNAL] 🔄 Mise à jour de l\'entrée ID:', editingId);
                
                const result = await supabase
                    .from('journal_entries')
                    .update(noteData)
                    .eq('id', editingId)
                    .eq('user_id', window.currentUser.uuid)
                    .select('*')
                    .single();
                
                data = result.data;
                error = result.error;
                
                if (!error) {
                    alert('Séance modifiée.');
                }
            } else {
                // MODE AJOUT : Insert
                console.log('[JOURNAL] ➕ Ajout d\'une nouvelle entrée');
                
                const result = await supabase
                    .from('journal_entries')
                    .insert([noteData])
                    .select('*')
                    .single();
                
                data = result.data;
                error = result.error;
                
                if (!error) {
                    alert('Séance enregistrée.');
                }
            }
            
            if (error) {
                console.error('[JOURNAL] ❌ Erreur:', error);
                alert(`❌ Erreur : ${error.message}`);
                return { data: null, error };
            }
            
            console.log('[JOURNAL] ✅ Opération réussie:', data);
            await enregistrerChecklistCochee(noteDate);

            // #48 : rafraîchir les alertes d'erreurs redondantes (l'élève vient peut-être de cocher une erreur)
            if (typeof window.loadRedundantErrors === 'function') window.loadRedundantErrors();

            // Fermer la modale et réinitialiser
            if (modal) {
                modal.style.display = 'none';
                delete modal.dataset.editingId; // Nettoyer le mode édition
            }
            
            const form = document.getElementById('noteForm');
            if (form) {
                form.reset();
            }
            
            // ✅ NOUVEAU : Réinitialiser les checkboxes points positifs & erreurs
            document.querySelectorAll('.positive-checkbox').forEach(cb => cb.checked = false);
            document.querySelectorAll('.error-checkbox').forEach(cb => cb.checked = false);
            if (window.updatePositiveCount) window.updatePositiveCount();
            if (window.updateErrorsCount) window.updateErrorsCount();
            console.log('[JOURNAL] ✅ Checkboxes réinitialisées');
            
            // Réinitialiser l'aperçu de l'image
            const imagePreview = document.getElementById('imagePreview');
            if (imagePreview) {
                imagePreview.classList.add('hidden');
            }
            
            const imagePreview2 = document.getElementById('imagePreview2');
            if (imagePreview2) {
                imagePreview2.classList.add('hidden');
            }
            
            // Réinitialiser les étoiles
            document.querySelectorAll('.star-rating').forEach(star => {
                star.style.opacity = '0.3';
                star.style.color = '#ccc';
            });
            
            // Réinitialiser le texte du bouton
            const submitBtn = modal?.querySelector('.trader-btn');
            if (submitBtn) {
                submitBtn.textContent = 'Enregistrer la séance';
            }
            
            // Rafraîchir l'affichage
            await loadJournalEntries();
            
            // ✅ Rafraîchir le calendrier pour afficher les jours "no trade"
            if (window.updateCalendar) {
                window.updateCalendar();
            }
            
            return { data, error: null };
        } catch (err) {
            console.error('[JOURNAL] ❌ Exception addNote:', err);
            alert(`❌ Erreur critique : ${err.message}`);
            return { data: null, error: err };
        }
    }
    
    // ===== FONCTION AJOUT ENTRÉE JOURNAL (ANCIENNE - RÉTRO-COMPATIBILITÉ) =====
    async function addJournalEntry() {
        console.log('[JOURNAL] addJournalEntry() - DEPRECATED - Utiliser addNote()');
        return await addNote();
    }

    // ===== FONCTION CHARGEMENT ENTRÉES JOURNAL =====
    async function loadJournalEntries() {
        console.log('[JOURNAL] loadJournalEntries() - START');
        
        if (!window.currentUser || !window.currentUser.uuid) {
            console.warn('[JOURNAL] ⚠️ Utilisateur non connecté. Aucune entrée à charger.');
            return { data: [], error: null };
        }

        console.log('[JOURNAL] Chargement des entrées pour UUID:', window.currentUser.uuid);

        try {
            const { data, error } = await supabase
                .from('journal_entries')
                .select('*')
                .eq('user_id', window.currentUser.uuid)
                .order('entry_date', { ascending: false });

            if (error) {
                console.error('[JOURNAL] ❌ Erreur chargement:', error);
                return { data: [], error };
            }

            console.log(`[JOURNAL] ✅ ${data.length} entrée(s) chargée(s)`);
            
            // ✅ Stocker dans window.journalEntries pour le calendrier
            window.journalEntries = data;
            // « Scalper plus » coché ou décoché : les points à surveiller se recalculent (23/12, Manu)
            try { if (typeof window.updateWarnings === 'function' && document.getElementById('warningsBanner')) window.updateWarnings(); } catch (e) { console.warn('[JOURNAL] points à surveiller', e); }
            
            await chargerChecklists();
            if (window.majTenueJournal) window.majTenueJournal(true);
            window.majTradesFormulaire(); // un import ou une modification vient de passer, fenêtre ouverte
            // Afficher les entrées dans le DOM (le jour choisi dans le calendrier reste affiché)
            displayJournalEntries(data);
            if (window.selectedJournalDate) window.afficherSeancesDuJour(window.selectedJournalDate);
            
            return { data, error: null };
        } catch (err) {
            console.error('[JOURNAL] ❌ Exception loadJournalEntries:', err);
            return { data: [], error: err };
        }
    }

    // ===== FONCTION AFFICHAGE ENTRÉES JOURNAL =====
    function displayJournalEntries(entries) {
        const container = document.getElementById('journalEntries');
        
        if (!container) {
            console.warn('[JOURNAL] ⚠️ Container #journalEntries introuvable');
            return;
        }

        blocPositions();
        if (!entries || entries.length === 0) {
            container.innerHTML = '<p class="text-gray-500 text-center py-8">Aucune séance pour l\'instant. Ajoute la première.</p>';
            return;
        }

        container.innerHTML = entries.map(carteSeance).join('');
        brancherSeances(container);

        // Mettre à jour les statistiques
        updateJournalStats(entries);
    }
    
    // Nouvelle séance : la date du jour (heure de Paris) d'office, ou le jour cliqué dans le calendrier (Manu, 23/12, 12h52)
    window.ajouterSeance = function (date) {
        window.showAddNoteModal();
        document.getElementById('noteDate').value = date || aujourdhui();
        window.majChecklistFormulaire();
    };

    // ===== HEURES DE SÉANCE (Manu, 23/12, 12h33) : une séance dure 2 h, la fin se remplit seule et reste modifiable =====
    const plusDeuxHeures = (h) => { const [a, b] = h.split(':').map(Number); return String((a + 2) % 24).padStart(2, '0') + ':' + String(b).padStart(2, '0'); };
    function poserHeures(debut, fin) {
        const d = document.getElementById('noteDebut'), f = document.getElementById('noteFin'); if (!d || !f) return;
        d.value = (debut || '').slice(0, 5); f.value = (fin || '').slice(0, 5);
        f.dataset.choisie = f.value && d.value && f.value !== plusDeuxHeures(d.value) ? '1' : '';
    }
    const heureCourte = (h) => { const [a, b] = h.split(':'); return Number(a) + 'h' + (b === '00' ? '' : b); };
    const creneau = (e) => e.session_start ? (e.session_end ? `${heureCourte(e.session_start)} à ${heureCourte(e.session_end)}` : heureCourte(e.session_start)) : '';
    window.creneauSeance = creneau;

    // ===== RENDU D'UNE SÉANCE (23/12/2026, Manu 11h48) =====
    const E = (v) => window.escapeHtml(v == null ? '' : v);
    const jourFR = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, String(d).slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }));
    // Le gras tapé **comme ça** s'affiche en gras. Le texte est échappé AVANT.
    const texteRiche = (t) => E(String(t || '').trim()).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    const etoilesNote = (n) => n ? `<span class="jq-et" role="img" aria-label="${n} sur 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>` : '';
    const argent = (v) => (v >= 0 ? '+' : '-') + Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
    const tradesDuJour = (d) => (Array.isArray(window.trades) ? window.trades : []).filter(t => String(t.date || '').slice(0, 10) === d).sort((a, b) => String(a.entryTime).localeCompare(String(b.entryTime)));

    // ===== CHECKLIST DU JOUR, DÉTECTÉE (23/12/2026, Manu 12h12) : lue dans checklist_validations.
    // 15h59 (Manu) : dans le formulaire, un bloc rouge se coche et passe au vert. L'écriture part avec la séance, marquée `declaree`. =====
    const CHECKLIST_DEPUIS = '2026-06-29'; // premier jour enregistré : avant, on ne sait pas, donc on ne dit rien
    let checklists = null; // null = pas lu : on n'affiche jamais « non faite » sur une panne
    async function chargerChecklists() {
        try {
            const { data, error } = await supabase.from('checklist_validations').select('validation_date, items_checked, total_items, validated_at, details').eq('user_id', window.currentUser.uuid);
            if (error || !Array.isArray(data)) return;
            checklists = new Map(data.map(l => [l.validation_date, l]));
            window.T360Checklists = data; // Tenue du journal (carte et Trader 360 Score)
        } catch (err) { console.warn('[JOURNAL] checklist non lue :', err); }
    }
    const heureParis = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
    const aujourdhui = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
    function etatChecklist(date) {
        if (!checklists || !date || date < CHECKLIST_DEPUIS || date > aujourdhui()) return null;
        const l = checklists.get(date);
        // Sans heure saisie, un trade porte 00:00 : on ne compare pas avec lui.
        const premier = tradesDuJour(date).map(t => t.entryTime).filter(h => h && h !== '00:00').sort()[0] || '';
        if (!l) return date === aujourdhui() && !premier ? { c: 'attente', t: 'Checklist pas encore faite' } : { c: 'non', t: 'Checklist non faite' };
        const h = l.validated_at ? heureParis(l.validated_at) : '';
        const a = h ? ' à ' + h.replace(':', 'h') : '';
        if (l.items_checked < l.total_items) return { c: 'attente', t: `Checklist incomplète, ${l.items_checked} sur ${l.total_items}` };
        if (l.details && l.details.declaree) return { c: 'oui', t: 'Checklist validée' }; // cochée dans la séance : l'heure ne dit rien
        if (h && premier && h > premier) return { c: 'attente', t: `Checklist faite après le premier trade${a}` };
        return { c: 'oui', t: (premier ? 'Checklist faite avant la séance' : 'Checklist faite') + a };
    }
    const ligneChecklist = (date) => { const k = etatChecklist(date); return k ? `<p class="jq-ck jq-ck--${k.c}"><i class="fas ${k.c === 'oui' ? 'fa-circle-check' : k.c === 'non' ? 'fa-circle-xmark' : 'fa-clock'}" aria-hidden="true"></i>${E(k.t)}</p>` : ''; };
    window.etatChecklistDuJour = etatChecklist;
    // Le bloc du formulaire, selon la date choisie. `ckCochee` = la date cochée, pas encore enregistrée.
    let ckCochee = '';
    window.majChecklistFormulaire = function () {
        const z = document.getElementById('jqChecklist'); if (!z) return;
        const date = document.getElementById('noteDate').value, k = etatChecklist(date), l = checklists && checklists.get(date);
        if (date !== ckCochee) ckCochee = '';
        if (!k) { z.innerHTML = ''; return; }
        const faite = l && l.items_checked >= l.total_items;
        z.innerHTML = `<label class="jq-tuile jq-tuile--rouge"><input type="checkbox" id="jqCkOk"${faite || ckCochee ? ' checked' : ''}${l ? ' disabled' : ''}><i aria-hidden="true"></i><span>${E(faite || ckCochee ? 'Checklist validée' : k.t)}</span></label>`;
        const c = document.getElementById('jqCkOk');
        c.addEventListener('change', () => { ckCochee = c.checked ? date : ''; c.parentElement.querySelector('span').textContent = c.checked ? 'Checklist validée' : k.t; });
    };
    // Les trades de la date du formulaire, sous le texte de la séance (Manu, 23/12, 19h58). Un clic ouvre la fiche.
    window.majTradesFormulaire = function () {
        const z = document.getElementById('jqTrades'), pf = document.getElementById('jqPlateformes'); if (!z) return;
        const date = document.getElementById('noteDate').value, sans = !!(document.getElementById('noTradeToday') || {}).checked;
        if (pf) pf.hidden = sans;
        // « Pas de trade » coché : le bouton de dictée demande pourquoi (Manu, 23/12, 20h12). S'il écoute déjà, son texte change à la fin.
        const di = document.getElementById('jqDicter');
        if (di) { di.dataset.repos = sans ? 'Explique pourquoi no trade' : 'Dicter ma séance'; if (di.dataset.etat !== 'ecoute') di.querySelector('span').textContent = di.dataset.repos; }
        z.hidden = sans || !date; if (z.hidden) return;
        const l = tradesDuJour(date), total = l.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
        z.innerHTML = `<label>${l.length > 1 ? 'Tes ' + l.length + ' trades du jour' : l.length ? 'Ton trade du jour' : 'Tes trades du jour'}${l.length ? `<span class="jq-n ${total >= 0 ? 'jq-plus' : 'jq-moins'}">${argent(total)}</span>` : ''}</label>`
            + (l.length ? `<div class="jq-trades">${listeTrades(l)}</div><p class="jq-astuce">Touche un trade pour le modifier. Il change aussi dans ton journal des trades.</p>` : '<p class="jq-astuce">Aucun trade à cette date dans ton journal des trades.</p>');
    };
    async function enregistrerChecklistCochee(date) {
        if (!ckCochee || ckCochee !== date) return;
        ckCochee = '';
        const ids = ((window.ChecklistSeance && window.ChecklistSeance.points) || []).map(p => p[0]), n = ids.length || 9;
        const { error } = await supabase.from('checklist_validations').insert({ user_id: window.currentUser.uuid, validation_date: date, items_checked: n, total_items: n, completion_rate: 100, details: { v: 2, avant: ids, valide_a: new Date().toISOString(), declaree: true } });
        if (error && error.code !== '23505') { console.warn('[JOURNAL] checklist non enregistrée :', error.message); alert('Ta séance est enregistrée, mais pas ta checklist. Modifie la séance pour la cocher à nouveau.'); return; }
        if (date === aujourdhui() && window.updateChecklistKPIs) window.updateChecklistKPIs();
    }

    // ===== FENÊTRE DU JOUR (clic dans le calendrier, Manu 12h12) =====
    const pastilles = (l, c, titre) => (l && l.length) ? `<div class="jq-j__b"><h5>${titre}</h5><div class="jq-cs">${l.map(x => `<span class="jq-pa jq-pa--${c}">${E(x)}</span>`).join('')}</div></div>` : '';
    const listeTrades = (trades, max) => window.FichePosition ? window.FichePosition.lignes(trades, max) : '';
    window.ouvrirJour = async function (date, trades, pnl) {
        let d = document.getElementById('jqJour');
        if (!d) {
            d = document.createElement('dialog'); d.id = 'jqJour'; d.setAttribute('aria-labelledby', 'jqJourTitre'); document.body.appendChild(d);
            d.addEventListener('click', (ev) => {
                if (ev.target === d || ev.target.closest('[data-j=fermer]')) { d.close(); return; }
                const im = ev.target.closest('img'); if (im) { d.close(); if (window.viewImageZoom) window.viewImageZoom(im.src); return; }
                const b = ev.target.closest('[data-j]'); if (!b) return;
                d.close();
                const jour = d.dataset.jour;
                if (b.dataset.j === 'claude') { const e = (window.journalEntries || []).find(x => String(x.id) === b.dataset.id); if (e) window.SeanceClaude.envoyer(e, tradesDuJour(jour)); return; }
                window.showSection('dailyjournal');
                window.selectedJournalDate = jour;
                window.afficherSeancesDuJour(jour);
                if (b.dataset.j === 'ajouter') window.ajouterSeance(jour);
                else window.scrollTo({ top: 0 });
            });
        }
        d.dataset.jour = date;
        const dessiner = () => {
            const l = (window.journalEntries || []).filter(e => e.entry_date === date).sort((a, b) => String(a.session_start || '').localeCompare(String(b.session_start || '')));
            const claude = window.SeanceClaude && window.SeanceClaude.autorise();
            d.innerHTML = `<div class="jq-j__h"><h3 id="jqJourTitre">${E(jourFR(date))}</h3><button type="button" data-j="fermer" aria-label="Fermer">×</button></div>
                <div class="jq-j__c">${ligneChecklist(date)}
                ${trades.length ? `<p class="jq-j__p jq-n ${pnl >= 0 ? 'jq-plus' : 'jq-moins'}">${argent(pnl)}</p>` : '<p class="jq-j__v">Aucun trade ce jour-là.</p>'}
                ${l.map(e => { const emo = [e.emotion_before, e.emotion_after].filter(Boolean).map(E).join(' → '); const im = [e.image_url, e.image_url_2].filter(Boolean);
                    return `<div class="jq-j__s">${claude ? `<button type="button" class="jq-claude" data-j="claude" data-id="${E(e.id)}" aria-label="Envoyer cette séance à Claude" title="Envoyer à Claude pour compléter les trades">${window.SeanceClaude.icone}</button>` : ''}
                    <div class="jq-s__m">${creneau(e) ? `<span class="jq-cr jq-n">${creneau(e)}</span>` : ''}${etoilesNote(e.session_rating)}${emo ? `<span>${emo}</span>` : ''}${e.no_trade ? '<span class="jq-pas">Pas de trade</span>' : ''}</div>
                    <p class="jq-t">${texteRiche(e.content)}</p>${im.length ? `<div class="jq-im">${im.map((u, i) => `<img src="${E(u)}" alt="Image ${i + 1} de la séance">`).join('')}</div>` : ''}
                    ${pastilles(e.positive_points, 'plus', 'Bien fait')}${pastilles(e.errors_committed, 'moins', 'Erreurs')}</div>`; }).join('') || '<p class="jq-j__v">Séance pas encore racontée.</p>'}
                ${trades.length ? `<div class="jq-tr jq-j__t"><h5>${trades.length} position${trades.length > 1 ? 's' : ''}</h5>${listeTrades(trades)}</div>` : ''}</div>
                <div class="jq-j__f"><button type="button" class="trader-btn" data-j="${l.length ? 'voir' : 'ajouter'}">${l.length ? 'Voir dans le journal quotidien' : 'Ajouter la séance'}</button></div>`;
        };
        trades = [...trades].sort((a, b) => String(a.entryTime).localeCompare(String(b.entryTime)));
        d._refaire = () => { const ids = new Set(trades.map(t => String(t.id))); trades = tradesDuJour(date).filter(t => ids.has(String(t.id))); dessiner(); };
        dessiner(); if (!d.open) d.showModal(); d.querySelector('.jq-j__c').scrollTop = 0;
        // Séances ou checklist pas encore lues (calendrier ouvert en premier) : on lit puis on complète.
        if (!checklists || !window.journalEntries) { await loadJournalEntries(); if (d.open && d.dataset.jour === date) dessiner(); }
    };

    function carteSeance(e) {
        const id = E(e.id);
        const trades = tradesDuJour(e.entry_date);
        const total = trades.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
        const emo = [e.emotion_before, e.emotion_after].filter(Boolean).map(E).join(' → ');
        const images = [e.image_url, e.image_url_2].filter(Boolean);
        const claude = window.SeanceClaude && window.SeanceClaude.autorise();
        return `<article class="jq-s" data-seance="${id}">
            <div class="jq-s__h">
                <div><h4 class="jq-s__d">${E(jourFR(e.entry_date))}</h4>
                    <div class="jq-s__m">${creneau(e) ? `<span class="jq-cr jq-n">${creneau(e)}</span>` : ''}${etoilesNote(e.session_rating)}${emo ? `<span>${emo}</span>` : ''}${e.no_trade ? '<span class="jq-pas">Pas de trade</span>' : ''}</div></div>
                <div class="jq-s__a">
                    <button type="button" data-jq="modifier" aria-label="Modifier cette séance" title="Modifier"><i class="fas fa-pen" aria-hidden="true"></i></button>
                    <button type="button" data-jq="supprimer" aria-label="Supprimer cette séance" title="Supprimer"><i class="fas fa-trash" aria-hidden="true"></i></button>
                    ${claude ? `<button type="button" class="jq-claude" data-jq="claude" aria-label="Envoyer cette séance à Claude" title="Envoyer à Claude pour compléter les trades">${window.SeanceClaude.icone}</button>` : ''}
                </div>
            </div>
            ${ligneChecklist(e.entry_date)}
            <p class="jq-t jq-t--court">${texteRiche(e.content)}</p>
            <button type="button" class="jq-lire" data-jq="lire" hidden>Lire la suite</button>
            ${images.length ? `<div class="jq-im">${images.map((u, i) => `<img src="${E(u)}" alt="Image ${i + 1} de la séance" loading="lazy" data-jq="image">`).join('')}</div>` : ''}
            ${trades.length ? `<details class="jq-tr" open><summary><span>${trades.length} position${trades.length > 1 ? 's' : ''}</span><b class="jq-n ${total >= 0 ? 'jq-plus' : 'jq-moins'}">${argent(total)}</b></summary>${listeTrades(trades, 6)}</details>` : ''}
        </article>`;
    }

    // Un seul écouteur par conteneur, quel que soit le nombre de séances.
    function brancherSeances(zone) {
        mesurerTextes(zone);
        zone.querySelectorAll('.jq-im img').forEach(im => im.addEventListener('error', () => im.remove()));
        if (zone.dataset.jqBranche) return;
        zone.dataset.jqBranche = '1';
        zone.addEventListener('click', (ev) => {
            const b = ev.target.closest('[data-jq]'); if (!b) return;
            const carte = b.closest('[data-seance]'); const id = carte.dataset.seance;
            if (b.dataset.jq === 'modifier') editJournalEntry(id);
            else if (b.dataset.jq === 'supprimer') deleteJournalEntry(id);
            else if (b.dataset.jq === 'image') window.viewImageZoom && window.viewImageZoom(b.src);
            else if (b.dataset.jq === 'lire') { const court = carte.querySelector('.jq-t').classList.toggle('jq-t--court'); b.textContent = court ? 'Lire la suite' : 'Réduire'; }
            else if (b.dataset.jq === 'claude') { const e = (window.journalEntries || []).find(x => String(x.id) === id); if (e) window.SeanceClaude.envoyer(e, tradesDuJour(e.entry_date)); }
        });
    }
    // « Lire la suite » seulement si le texte est vraiment coupé. Section masquée = hauteur nulle : remesuré à l'ouverture.
    function mesurerTextes(zone) {
        zone.querySelectorAll('.jq-t--court').forEach(t => { const b = t.parentElement.querySelector('.jq-lire'); if (b && t.clientHeight) b.hidden = t.scrollHeight <= t.clientHeight + 2; });
    }

    // Colonne de droite (site) : positions du jour choisi, sinon du dernier jour tradé.
    function blocPositions() {
        const z = document.getElementById('jqPositions'); if (!z) return;
        const dates = (Array.isArray(window.trades) ? window.trades : []).map(t => String(t.date || '').slice(0, 10)).filter(Boolean).sort();
        const jour = window.selectedJournalDate || dates[dates.length - 1];
        const l = jour ? tradesDuJour(jour) : [];
        const total = l.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
        z.innerHTML = jour ? `<h3 class="text-lg font-semibold">Positions</h3><p class="jq-pj"><span>${E(jourFR(jour))}</span>${l.length ? `<b class="jq-n ${total >= 0 ? 'jq-plus' : 'jq-moins'}">${argent(total)}</b>` : ''}</p>${l.length ? listeTrades(l, 10) : '<p class="jq-j__v">Aucune position ce jour-là.</p>'}` : '<h3 class="text-lg font-semibold">Positions</h3><p class="jq-j__v">Tes positions importées apparaîtront ici.</p>';
    }
    // Après une modification de position : tout ce qui l'affiche est redessiné.
    window.rafraichirSeances = function () {
        if (window.selectedJournalDate) window.afficherSeancesDuJour(window.selectedJournalDate); else if (window.journalEntries) displayJournalEntries(window.journalEntries);
        const d = document.getElementById('jqJour'); if (d && d.open && d._refaire) d._refaire();
    };

    // Clic sur un jour du calendrier
    window.afficherSeancesDuJour = function (date) {
        const zone = document.getElementById('journalEntries'); if (!zone) return;
        const l = (window.journalEntries || []).filter(e => e.entry_date === date);
        zone.innerHTML = `<div class="jq-filtre"><span>${E(jourFR(date))}</span><div class="jq-s__a"><button type="button" onclick="navigateJournalDate(-1)" aria-label="Jour précédent"><i class="fas fa-chevron-left"></i></button><button type="button" onclick="navigateJournalDate(1)" aria-label="Jour suivant"><i class="fas fa-chevron-right"></i></button><button type="button" style="width:auto;padding:0 12px" onclick="clearJournalFilter()">Tout voir</button></div></div>`
            + (l.length ? l.map(carteSeance).join('') : '<p class="text-gray-500 text-center py-8">Aucune séance notée ce jour-là.</p>');
        brancherSeances(zone); blocPositions();
    };

    document.addEventListener('DOMContentLoaded', () => {
        const zone = document.getElementById('journalEntries');
        const hd = document.getElementById('noteDebut'), hf = document.getElementById('noteFin');
        if (hd && hf) {
            hd.addEventListener('input', () => { if (hd.value && !hf.dataset.choisie) hf.value = plusDeuxHeures(hd.value); if (!hd.value && !hf.dataset.choisie) hf.value = ''; });
            hf.addEventListener('input', () => { hf.dataset.choisie = hf.value ? '1' : ''; }); // fin choisie par le membre : on n'y touche plus
            document.getElementById('noteForm').addEventListener('reset', () => { hf.dataset.choisie = ''; setTimeout(window.majTradesFormulaire); });
        }
        const nd = document.getElementById('noteDate'); if (nd) nd.addEventListener('change', () => { window.majChecklistFormulaire(); window.majTradesFormulaire(); });
        const nt = document.getElementById('noTradeToday'); if (nt) nt.addEventListener('change', window.majTradesFormulaire);
        // Émotions : une pastille par choix, un toucher suffit, un second toucher retire (Manu, 23/12, 12h26).
        // La liste d'origine reste la source : tout le code la lit et l'écrit comme avant.
        const emotions = ['emotionBefore', 'emotionAfter'].map(id => document.getElementById(id)).filter(Boolean);
        const majEmotions = () => emotions.forEach(sel => sel.parentElement.querySelectorAll('[data-emo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.emo === sel.value))));
        emotions.forEach(sel => {
            const g = document.createElement('div'); g.className = 'jq-cs'; g.setAttribute('role', 'group');
            const titre = sel.parentElement.querySelector('label'); if (titre) g.setAttribute('aria-label', titre.textContent.trim());
            [...sel.options].filter(o => o.value).forEach(o => { const b = document.createElement('button'); b.type = 'button'; b.className = 'jq-emo'; b.dataset.emo = o.value; b.textContent = o.textContent.trim(); g.appendChild(b); });
            g.addEventListener('click', (ev) => { const b = ev.target.closest('[data-emo]'); if (!b) return; sel.value = sel.value === b.dataset.emo ? '' : b.dataset.emo; majEmotions(); });
            sel.after(g);
        });
        const astuce = document.getElementById('jqAstuce'); const astuceDepart = astuce ? astuce.textContent : '';
        const am = document.getElementById('addNoteModal');
        if (am) { let vu = false; new MutationObserver(() => { const o = am.style.display === 'block'; if (o && !vu) { am.querySelector('.modal-content').scrollTop = 0; majEmotions(); if (astuce) astuce.textContent = astuceDepart; ckCochee = ''; window.majChecklistFormulaire(); window.majTradesFormulaire(); if (window.currentUser) chargerChecklists().then(window.majChecklistFormulaire); } vu = o; }).observe(am, { attributes: true, attributeFilter: ['style'] }); }
        for (const i of document.querySelectorAll('.jq-i')) {
            const aide = document.getElementById(i.getAttribute('aria-controls')); if (!aide) continue;
            const poser = (o) => { aide.hidden = !o; i.setAttribute('aria-expanded', String(o)); };
            i.addEventListener('click', (e) => { e.stopPropagation(); poser(aide.hidden); });
            document.addEventListener('click', () => poser(false));
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape') poser(false); });
        }
        if (zone && window.ResizeObserver) { let l = 0; new ResizeObserver(() => { const n = zone.clientWidth; if (n && n !== l) { l = n; mesurerTextes(zone); } }).observe(zone); }
    });

    // ===== FONCTION MISE À JOUR STATISTIQUES =====
    function updateJournalStats(entries) {
        const totalEntries = document.getElementById('totalEntries');
        const weeklyEntries = document.getElementById('weeklyEntries');
        const entriesWithImages = document.getElementById('entriesWithImages');
        
        if (totalEntries) {
            totalEntries.textContent = entries.length;
        }
        
        if (weeklyEntries) {
            const oneWeekAgo = new Date();
            oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
            const weeklyCount = entries.filter(e => new Date(e.entry_date) >= oneWeekAgo).length;
            weeklyEntries.textContent = weeklyCount;
        }
        
        if (entriesWithImages) {
            const imagesCount = entries.filter(e => e.image_url).length;
            entriesWithImages.textContent = imagesCount;
        }
    }
    
    // ===== FONCTION SUPPRESSION ENTRÉE =====
    async function deleteJournalEntry(entryId) {
        console.log('[JOURNAL] deleteJournalEntry() - START');
        console.log('[JOURNAL] entryId reçu (brut):', entryId, 'Type:', typeof entryId);
        
        // CORRECTION : Convertir l'ID en integer
        const id = parseInt(entryId, 10);
        console.log('[JOURNAL] entryId converti:', id, 'Type:', typeof id);
        
        if (!window.currentUser || !window.currentUser.uuid) {
            console.error('[JOURNAL] ❌ Utilisateur non connecté');
            return { data: null, error: 'User not logged in' };
        }
        
        if (!confirm('Supprimer cette séance ? Tes trades ne sont pas touchés.')) {
            return { data: null, error: 'Cancelled by user' };
        }
        
        try {
            const { error } = await supabase
                .from('journal_entries')
                .delete()
                .eq('id', id)
                .eq('user_id', window.currentUser.uuid);
            
            if (error) {
                console.error('[JOURNAL] ❌ Erreur suppression:', error);
                alert(`❌ Erreur : ${error.message}`);
                return { data: null, error };
            }
            
            console.log('[JOURNAL] ✅ Note supprimée');
            alert('Séance supprimée.');
            
            // Rafraîchir l'affichage
            await loadJournalEntries();
            
            // ✅ Rafraîchir le calendrier pour afficher les jours "no trade"
            if (window.updateCalendar) {
                window.updateCalendar();
            }
            
            return { data: true, error: null };
        } catch (err) {
            console.error('[JOURNAL] ❌ Exception deleteJournalEntry:', err);
            alert(`❌ Erreur : ${err.message}`);
            return { data: null, error: err };
        }
    }
    
    // ===== FONCTION VISUALISATION ENTRÉE =====
    async function viewJournalEntry(entryId) {
        console.log('[JOURNAL] viewJournalEntry() - START');
        console.log('[JOURNAL] entryId reçu (brut):', entryId, 'Type:', typeof entryId);
        
        // CORRECTION : Convertir l'ID en integer
        const id = parseInt(entryId, 10);
        console.log('[JOURNAL] entryId converti:', id, 'Type:', typeof id);
        
        if (!window.currentUser || !window.currentUser.uuid) {
            console.error('[JOURNAL] ❌ Utilisateur non connecté');
            alert('❌ Vous devez être connecté');
            return;
        }
        
        console.log('[JOURNAL] User UUID:', window.currentUser.uuid);
        
        try {
            // Récupérer l'entrée depuis Supabase
            console.log('[JOURNAL] Requête Supabase avec id:', id);
            
            const { data, error } = await supabase
                .from('journal_entries')
                .select('*')
                .eq('id', id)
                .eq('user_id', window.currentUser.uuid)
                .single();
            
            console.log('[JOURNAL] Résultat Supabase - data:', data, 'error:', error);
            
            if (error) {
                console.error('[JOURNAL] ❌ Erreur Supabase:', error);
                alert(`❌ Erreur : ${error.message}`);
                return;
            }
            
            if (!data) {
                console.error('[JOURNAL] ❌ Aucune donnée retournée');
                alert('❌ Note non trouvée');
                return;
            }
            
            console.log('[JOURNAL] ✅ Entrée récupérée:', data);
            
            // Afficher dans la modale visuelle
            const modal = document.getElementById('viewNoteModal');
            const titleElement = document.getElementById('viewNoteTitle');
            const contentElement = document.getElementById('viewNoteContent');
            
            if (!modal || !contentElement) {
                console.error('[JOURNAL] ❌ Modale viewNoteModal introuvable');
                // Fallback : afficher dans un alert
                const stars = '⭐'.repeat(data.session_rating || 0);
                const emotions = [];
                if (data.emotion_before) emotions.push(`Avant: ${data.emotion_before}`);
                if (data.emotion_after) emotions.push(`Après: ${data.emotion_after}`);
                
                const message = `
📅 Date: ${data.entry_date}
${stars ? `⭐ Notation: ${stars}\n` : ''}
${emotions.length > 0 ? `😊 Émotions: ${emotions.join(' | ')}\n` : ''}

📝 Contenu:
${data.content}
                `.trim();
                
                alert(message);
                return;
            }
            
            // Construire le HTML de la modale
            const rating = data.session_rating || 0;
            const stars = rating > 0 ? '⭐'.repeat(rating) : '';
            
            console.log('[JOURNAL] 🌟 Rating:', rating, 'Stars:', stars);
            
            let emotionsHtml = '';
            
            if (data.emotion_before || data.emotion_after) {
                emotionsHtml = `
                    <div class="bg-blue-50 p-4 rounded-lg">
                        <h3 class="font-semibold text-blue-900 mb-2">😊 Émotions</h3>
                        <div class="text-sm text-blue-800">
                            ${data.emotion_before ? `<span><strong>Avant:</strong> ${window.escapeHtml(data.emotion_before)}</span>` : ''}
                            ${data.emotion_before && data.emotion_after ? ' <span class="mx-2">→</span> ' : ''}
                            ${data.emotion_after ? `<span><strong>Après:</strong> ${window.escapeHtml(data.emotion_after)}</span>` : ''}
                        </div>
                    </div>
                `;
            }

            let imageHtml = '';
            if (data.image_url) {
                console.log('[JOURNAL] 📸 Image URL:', data.image_url);
                imageHtml = `
                    <div class="bg-gray-50 p-4 rounded-lg">
                        <h3 class="font-semibold text-gray-800 mb-2">📸 Image</h3>
                        <img src="${window.escapeHtml(data.image_url)}" alt="Image de la note" class="max-w-full h-auto rounded-lg border shadow-sm cursor-pointer hover:opacity-90 transition" onclick="viewImageZoom(this.src)" title="Cliquer pour agrandir">
                    </div>
                `;
            } else {
                console.log('[JOURNAL] ℹ️ Aucune image pour cette note');
            }

            let imageHtml2 = '';
            if (data.image_url_2) {
                console.log('[JOURNAL] 📸 Image 2 URL:', data.image_url_2);
                imageHtml2 = `
                    <div class="bg-gray-50 p-4 rounded-lg">
                        <h3 class="font-semibold text-gray-800 mb-2">📸 Image 2</h3>
                        <img src="${window.escapeHtml(data.image_url_2)}" alt="Image 2 de la note" class="max-w-full h-auto rounded-lg border shadow-sm cursor-pointer hover:opacity-90 transition" onclick="viewImageZoom(this.src)" title="Cliquer pour agrandir">
                    </div>
                `;
            }
            
            // Construction du HTML avec section d'évaluation visible même si rating = 0
            let ratingHtml = '';
            if (rating > 0) {
                ratingHtml = `<div class="text-2xl mt-1" title="Évaluation de la session">${stars}</div>`;
            } else {
                ratingHtml = `<div class="text-sm text-gray-500 mt-1">Aucune évaluation</div>`;
            }
            
            contentElement.innerHTML = `
                <div class="bg-gray-50 p-4 rounded-lg">
                    <div class="flex justify-between items-start mb-3">
                        <div>
                            <h3 class="text-lg font-semibold text-gray-800">📅 ${window.escapeHtml(data.entry_date)}</h3>
                            ${ratingHtml}
                        </div>
                    </div>
                </div>

                ${emotionsHtml}

                <div class="bg-white p-4 rounded-lg border">
                    <h3 class="font-semibold text-gray-800 mb-2">📝 Contenu</h3>
                    <p class="text-gray-700 whitespace-pre-wrap">${window.escapeHtml(data.content)}</p>
                </div>

                ${imageHtml}
                ${imageHtml2}
            `;
            
            // Mettre à jour le titre
            if (titleElement) {
                titleElement.textContent = `📝 Note du ${data.entry_date}`;
            }
            
            // Ouvrir la modale
            modal.style.display = 'block';
            
        } catch (err) {
            console.error('[JOURNAL] ❌ Exception viewJournalEntry:', err);
            alert(`❌ Erreur : ${err.message}`);
        }
    }
    
    // ===== FONCTION ÉDITION ENTRÉE =====
    async function editJournalEntry(entryId) {
        console.log('[JOURNAL] editJournalEntry() - START');
        console.log('[JOURNAL] entryId reçu (brut):', entryId, 'Type:', typeof entryId);
        
        // CORRECTION : Convertir l'ID en integer
        const id = parseInt(entryId, 10);
        console.log('[JOURNAL] entryId converti:', id, 'Type:', typeof id);
        
        if (!window.currentUser || !window.currentUser.uuid) {
            console.error('[JOURNAL] ❌ Utilisateur non connecté');
            alert('❌ Vous devez être connecté');
            return;
        }
        
        console.log('[JOURNAL] User UUID:', window.currentUser.uuid);
        
        try {
            // Récupérer l'entrée depuis Supabase
            console.log('[JOURNAL] Requête Supabase avec id:', id);
            
            const { data, error } = await supabase
                .from('journal_entries')
                .select('*')
                .eq('id', id)
                .eq('user_id', window.currentUser.uuid)
                .single();
            
            console.log('[JOURNAL] Résultat Supabase - data:', data, 'error:', error);
            
            if (error) {
                console.error('[JOURNAL] ❌ Erreur Supabase:', error);
                alert(`❌ Erreur : ${error.message}`);
                return;
            }
            
            if (!data) {
                console.error('[JOURNAL] ❌ Aucune donnée retournée');
                alert('❌ Note non trouvée');
                return;
            }
            
            console.log('[JOURNAL] ✅ Entrée récupérée pour édition:', data);
            
            // Pré-remplir le formulaire
            document.getElementById('noteDate').value = data.entry_date;
            document.getElementById('noteText').value = data.content;
            poserHeures(data.session_start, data.session_end);
            document.getElementById('emotionBefore').value = data.emotion_before || '';
            document.getElementById('emotionAfter').value = data.emotion_after || '';
            document.getElementById('sessionRating').value = data.session_rating || 0;
            
            // ✅ Pré-remplir la checkbox "Pas de trade"
            const noTradeCheckbox = document.getElementById('noTradeToday');
            if (noTradeCheckbox) {
                noTradeCheckbox.checked = data.no_trade || false;
            }
            
            // ✅ NOUVEAU : Restaurer les points positifs
            document.querySelectorAll('.positive-checkbox').forEach(cb => cb.checked = false);
            if (data.positive_points && Array.isArray(data.positive_points)) {
                data.positive_points.forEach(value => {
                    const checkbox = Array.from(document.querySelectorAll('.positive-checkbox')).find(cb => cb.value === value);
                    if (checkbox) checkbox.checked = true;
                });
                updatePositiveCount();
                console.log('[JOURNAL] ✅ Points positifs restaurés:', data.positive_points.length);
            }
            
            // ✅ NOUVEAU : Restaurer les erreurs
            document.querySelectorAll('.error-checkbox').forEach(cb => cb.checked = false);
            if (data.errors_committed && Array.isArray(data.errors_committed)) {
                data.errors_committed.forEach(value => {
                    const checkbox = Array.from(document.querySelectorAll('.error-checkbox')).find(cb => cb.value === value);
                    if (checkbox) checkbox.checked = true;
                });
                updateErrorsCount();
                console.log('[JOURNAL] ✅ Erreurs restaurées:', data.errors_committed.length);
            }
            
            // Mettre à jour les étoiles visuellement
            const rating = data.session_rating || 0;
            document.querySelectorAll('.star-rating').forEach((s, index) => {
                if (index < rating) {
                    s.style.opacity = '1';
                    s.style.color = '#FFD700';
                } else {
                    s.style.opacity = '0.3';
                    s.style.color = '#ccc';
                }
            });
            
            // ✅ Afficher l'image existante si présente
            if (data.image_url) {
                console.log('[JOURNAL] 🖼️ Image existante détectée:', data.image_url);
                const previewImg = document.getElementById('previewImg');
                const imagePreview = document.getElementById('imagePreview');
                
                if (previewImg && imagePreview) {
                    previewImg.src = data.image_url;
                    imagePreview.classList.remove('hidden');
                    console.log('[JOURNAL] ✅ Image affichée dans le modal');
                } else {
                    console.warn('[JOURNAL] ⚠️ Éléments preview introuvables');
                }
            } else {
                console.log('[JOURNAL] ℹ️ Pas d\'image pour cette note');
                // Masquer la preview si pas d'image
                const imagePreview = document.getElementById('imagePreview');
                if (imagePreview) {
                    imagePreview.classList.add('hidden');
                }
            }
            
            // Deuxième image + marqueurs « retirée » remis à zéro
            ['noteImage', 'noteImage2'].forEach(n => { const i = document.getElementById(n); if (i) { i.value = ''; delete i.dataset.retiree; } });
            const vue2 = document.getElementById('imagePreview2');
            if (vue2) { if (data.image_url_2) document.getElementById('previewImg2').src = data.image_url_2; vue2.classList.toggle('hidden', !data.image_url_2); }

            // Ouvrir la modale en mode édition
            const modal = document.getElementById('addNoteModal');
            if (modal) {
                const connus = new Set([...document.querySelectorAll('.positive-checkbox, .error-checkbox')].map(c => c.value));
                modal._anciensPlus = (data.positive_points || []).filter(v => !connus.has(v));
                modal._anciensMoins = (data.errors_committed || []).filter(v => !connus.has(v));
                modal.dataset.editingId = id; // Stocker l'ID (converti) pour la sauvegarde
                modal.style.display = 'block';
            }
            
            // Changer le texte du bouton
            const submitBtn = modal.querySelector('.trader-btn');
            if (submitBtn) {
                submitBtn.textContent = 'Enregistrer la séance';
            }
            
        } catch (err) {
            console.error('[JOURNAL] ❌ Exception editJournalEntry:', err);
            alert(`❌ Erreur : ${err.message}`);
        }
    }

    // ===== EXPORT DES FONCTIONS =====
    window.addNote = addNote;
    window.addJournalEntry = addJournalEntry;
    window.loadJournalEntries = loadJournalEntries;
    // Checklist validée à l instant : la note de tenue suit, sans recharger la page (23/12)
    window.T360RelireChecklists = () => chargerChecklists().then(() => { if (window.majTenueJournal) window.majTenueJournal(true); });
    window.deleteJournalEntry = deleteJournalEntry;
    window.viewJournalEntry = viewJournalEntry;
    window.editJournalEntry = editJournalEntry;

    console.log('[JOURNAL] ✅ Module chargé. Fonctions exposées: addNote, loadJournalEntries, deleteJournalEntry, viewJournalEntry, editJournalEntry');

})();
