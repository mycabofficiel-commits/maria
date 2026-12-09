# Journal des déploiements

| Date (UTC) | Version | Commit (avant) | Message |
|---|---|---|---|
| 2026-09-03 18:37 | v1.2.21 | 5aeacc5 | i18n Phase 1a: selecteur de langue dans l'app (AppLayout) + navigation traduite + page Profil traduite (FR/EN/ES) |
| 2026-08-30 20:24 | v1.2.20 | bdef88f | securite #1: isolation des sites publies sur une origine dediee (env SITES_HOST) - /p/ redirige vers le sous-domaine, app/API restent sur le domaine principal ; le JS des sites publies ne peut plus exfiltrer via l'API (CORS). Retro-compatible si SITES_HOST non defini |
| 2026-08-30 19:17 | v1.2.19 | d6ac229 | check-up 2/2: entetes de securite (nosniff, Referrer-Policy, HSTS, X-Frame-Options) ; avertissement au boot si JWT_SECRET faible ; suppression code mort NewProjectConfig.tsx |
| 2026-08-30 18:58 | v1.2.18 | 18c3b70 | securite (check-up): (1) CRITIQUE faille /api/admin/init secret en dur supprimee -> exige le vrai JWT_SECRET, (2) rate-limit anti-abus sur send-otp et forgot-password, (3) try/catch sur login + message clair 'serveur en cours de reveil' au lieu de 'erreur reseau' |
| 2026-06-18 20:42 | v1.2.17 | b5000a9 | partage: duree d'acces configurable (1j/7j/30j/date precise/sans expiration) + l'acces collaborateur est revoque automatiquement a l'expiration (verifie a chaque acces, pas seulement a l'acceptation) + affichage de l'expiration dans la liste |
| 2026-06-18 08:59 | v1.2.16 | 6088bb5 | fix partage/collaborateurs: (1) lien connexion correct /login?next=, (2) retour vers l'invitation apres connexion/inscription, (3) acces projet en lecture autorise aux collaborateurs acceptes (pas seulement le proprietaire) - le partage fonctionne de bout en bout, toujours zero acces sans compte |
| 2026-06-18 08:18 | v1.2.15 | 8cff441 | UI editeur: la barre d'outils du panneau (Code/Versions/Deploy/Import/API/Reflechir/Supprimer/Partager) passe a la ligne au lieu d'etre coupee - tous les boutons sont desormais visibles |
| 2026-06-17 22:46 | v1.2.14 | a38162b | UI editeur: suppression du bouton 'Code' redondant en haut a droite (la reduction du code reste possible via le bouton dans l'en-tete du panneau code) |
| 2026-06-17 21:59 | v1.2.13 | a616754 | fix bouton WhatsApp: regle stricte lien wa.me (numero international chiffres uniquement, sans +/espaces, target _blank) dans generation ET edition chat - corrige les boutons WhatsApp casses sur tous les futurs projets |
| 2026-06-16 08:42 | v1.2.12 | fc8403f | backend mobile-ready: auth acceptee via Authorization: Bearer (en plus du cookie) + login renvoie le token JWT dans la reponse JSON - prerequis pour l'app mobile Expo |
| 2026-06-15 22:23 | v1.2.11 | 8b36cf6 | chat: refuse poliment de generer/creer/modifier images et logos (plus de fausse generation/image grise) et redirige vers import / editeur visuel ; autorise toujours la mise en page (redimensionner, centrer, ombre...) |
| 2026-06-15 21:49 | v1.2.10 | 8098ac3 | fix génération image: le prompt DALL-E était le plan structuré du raisonneur (images hors-sujet) -> on fabrique maintenant un vrai prompt visuel a partir de la demande utilisateur (craftImagePrompt via DeepSeek), fallback nettoye |
| 2026-06-15 21:19 | v1.2.9 | c3393c1 | feat: vraie generation d'image IA (OpenAI DALL-E 3) sur 'genere/cree une image', hebergee par Mar-ia via /img/:id ; rotation Unsplash amelioree sur 'remplace cette photo' ; fix validateur src (preserve /img/:id) |
| 2026-06-15 15:43 | v1.2.8 | 9c107f6 | feat: notation 👍/👎 sous chaque reponse de l'IA dans le chat - 👎 propose de corriger, feedback stocke en DB (colonnes feedback/feedbackReason via ensureSchema) |
| 2026-06-15 15:07 | v1.2.7 | cf10689 | fix chat: le raisonneur recevait un extrait de code coupe a 8000 chars (sans </html>) et croyait le site tronque - on passe maintenant jusqu'a 45000 chars et tout extrait est marque comme extrait, plus de faux 'code tronque, pas de suite' |
| 2026-06-15 14:54 | v1.2.6 | f7d2bfa | fix vision: chat ET debug utilisent les cles personnelles (BYOK) Anthropic/OpenAI/Qwen en fallback, pas seulement DeepSeek - les images sont enfin lues si une cle perso Claude/OpenAI existe |
| 2026-06-15 14:38 | v1.2.5 | 7b69efe | chat: phase raison inclut l'historique de conversation (fin de la perte de contexte) ; lecture d'image avec fallback OpenAI GPT-4o si pas de cle Claude + message clair si aucune cle vision |
| 2026-06-15 12:45 | v1.2.4 | 4feb848 | sites generes: annee courante auto + credit Mar-ia.net obligatoire (retirable via chat pour comptes payants) ; prompt renforce langues fonctionnelles + logos reseaux sociaux en SVG inline |
| 2026-06-15 12:12 | v1.2.3 | 5b55c08 | UI: footer annee dynamique + suppression mention Anthropic ; modal nouveau projet : sous-menus options replies par defaut (SEO ne masque plus les autres) |
| 2026-06-15 11:58 | v1.2.2 | f8cc93c | fix: lecture de package.json dans vite.config protegee par try/catch (ne crashe plus le serveur bundle au demarrage Render) |
| 2026-06-15 11:52 | v1.2.1 | 55e146d | fix: ouvre le port Render immediatement (0.0.0.0 + PORT exact) et migrations DB apres le listen pour ne plus echouer le scan de port |
| 2026-06-15 10:34 | v1.2.0 | 16a96d7 | Options de création (réseaux sociaux, SEO, FAQ, maps, vidéo…) portées dans le vrai modal Projects + version affichée sous le profil et dans le footer |
| 2026-06-15 10:07 | v1.1.2 | b6b2262 | Sous-menus supplementaires : Newsletter (service emailing Mailchimp/Brevo/ConvertKit/MailerLite), Temoignages (nombre d'avis), FAQ (questions personnalisees) |
| 2026-06-15 10:02 | v1.1.1 | b1003f1 | Sous-menus de configuration des options : reseaux sociaux (choix + liens), Google Maps (adresse), SEO (mots-cles/hashtags), nouvelle option Video YouTube (liens), WhatsApp (numero), contact (email de reception) |
| 2026-06-15 09:51 | v1.1.0 | 3039fa1 | Options a cocher a la creation de projet (footer, animations, SEO, reseaux sociaux, cookies RGPD, contact, WhatsApp, FAQ, temoignages, newsletter, Maps, pages legales, preloader) injectees dans le prompt de generation |
| 2026-06-15 09:31 | v1.0.1 | e693784 | Securisation DB/auth (IDOR, OTP en DB, FK/index, rate-limit + revocation session) + systeme de versionnage et sauvegarde des deploiements |
| 2026-09-03 19:04 | v1.2.22 | 7832101 | i18n Phase 1b: Dashboard + Billing traduits (FR/EN/ES) |
| 2026-09-03 19:11 | v1.2.23 | 3369cef | i18n Phase 1c: page Cles API (admin) traduite (FR/EN/ES) |
| 2026-09-03 19:39 | v1.2.24 | f3bf564 | i18n Phase 1d: page Projets traduite (modal creation, 15 options, sous-menus, liste, partages) FR/EN/ES - Phase 1 complete |
| 2026-09-04 07:33 | v1.2.25 | 8530781 | i18n Phase 2a: Onboarding, Register, AcceptInvite, Support, Documentation, Blog (FR/EN/ES) |
| 2026-09-04 07:38 | v1.2.26 | 9492b24 | i18n Phase 2b: Templates + ShareProject (FR/EN/ES) |
| 2026-09-04 08:01 | v1.2.27 | 449711f | i18n Phase 2c: ProjectEditor complet (editeur, chat, panneaux, VE, Expo, SEO, Storage) FR/EN/ES |
| 2026-09-04 08:10 | v1.2.28 | 7b66c45 | i18n Phase 2d: Admin + UltraDashboard (FR/EN/ES) - fin de la traduction du SaaS |
| 2026-11-12 22:41 | v1.2.29 | 398d0f1 | fix: complétion auto du code Expo tronqué (App.js) — génération + édition chat ; expo-linear-gradient 15.0.8 |
| 2026-11-12 23:26 | v1.2.30 | 2e9e6f3 | fix: apercu Expo in-editeur = rendu HTML (tient dans le cadre) au lieu de l'embed Snack qui n'affiche que le code en petit; Snack gardé pour QR/plein écran |
| 2026-11-12 23:38 | v1.2.31 | 245352a | fix: apercu Expo in-editeur = web-player Snack reel recadre sur le telephone (masque le code) au lieu de l'approximation HTML |
| 2026-11-12 23:46 | v1.2.32 | c22635b | feat: zoom +/- sur l'apercu natif Expo recadre (voir toute l'app) |
| 2026-11-12 23:52 | v1.2.33 | 706eb74 | fix: apercu Expo a hauteur fixe (telephone entier) + zoom defaut 66% pour voir toute l'app |
| 2026-11-13 00:02 | v1.2.34 | 117235d | fix: masque l'Editeur Visuel pour les projets Expo (RN != DOM HTML, non editable visuellement; edition via chat) |
| 2026-12-09 09:21 | v1.2.35 | 340da7a | fix: projects.language varchar(8)->64 — creation de projet multi-langues echouait (value too long) |
| 2026-12-09 09:49 | v1.2.36 | ef551c7 | feat: option Dashboard a la creation (genere un espace admin: comptes, stats, utilisateurs, graphiques - front-end/stockage local) |
