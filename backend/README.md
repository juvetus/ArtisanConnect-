<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Tutoriels vidéo

Publier d'abord la vidéo sur YouTube, puis ajouter son lien dans `/admin/formation`
avec un compte administrateur. Les vidéos restent en brouillon tant que la case de
publication n'est pas cochée. La page `/formation` est publique ; modifier ou retirer
une entrée ici ne modifie pas la vidéo YouTube. Celle-ci doit autoriser son intégration
pour être lue dans la plateforme. Le lecteur YouTube est chargé seulement au clic.

La migration `TrainingVideos1764400000000` crée la table correspondante. Lorsque
`DB_SYNCHRONIZE=false`, les migrations enregistrées s'exécutent au démarrage du backend.
Aucune vidéo n'est ajoutée automatiquement.

## Veille des opportunités

La collecte ignore les nouveaux avis sans échéance exploitable et les avis expirés.
SangoBids ne fournit actuellement pas d'échéance au connecteur : ses avis ne sont donc
pas importés. Les anciens brouillons sans échéance sont conservés dans « Autres avis »,
hors de la file et de l'analyse automatique ; ils restent consultables et archivables.
Une échéance future trouvée par un connecteur reste à vérifier sur la source avant publication.

## Import des entreprises CCIMA

Dans « Prospects entreprises », un administrateur peut confirmer l'autorisation
d'extraction et de réutilisation, puis importer la base CCIMA. Les fiches sont en
attente, non vérifiées et sans métier ; un métier doit être qualifié avant validation
et rapprochement. L'import ne crée aucun compte et n'envoie aucun message. Les
coordonnées ne constituent pas un consentement au démarchage.

Les contacts importés sont signalés pour réexamen manuel après 12 mois, sans
suppression automatique. L'administrateur peut les effacer ; l'action et son auteur
sont conservés sans les coordonnées et un réimport ne les rétablit pas. Les numéros
CCIMA déjà importés ne sont pas écrasés ; un changement de nom est compté comme
conflit. Une renumérotation peut néanmoins créer des doublons : contrôler les noms
et la source, ainsi que l'exactitude et l'encodage des informations.

La migration `CcimaCompanyImport1764500000000` est nécessaire avant l'import. Son
annulation est refusée si plusieurs fiches partagent une source, afin de ne pas perdre
de données.

## Sources de prospection artisans

Dans « Candidatures artisans », la section « Sources de prospection » permet à un
administrateur d'importer séparément les profils SIGEMIB et les villages artisanaux
MINPMEESA après confirmation de l'autorisation. Les villages et leurs coordinateurs
sont des partenaires potentiels, pas des candidatures d'artisans. Les fiches restent
distinctes des candidatures volontaires : l'import ne crée aucun compte ni message
et ne prouve aucun accord de contact.

Les fiches et coordonnées sont non vérifiées et signalées pour réexamen après 12 mois.
Les coordonnées peuvent être effacées manuellement sans être restaurées au réimport ;
le nom du profil artisan et la référence source restent conservés. Le numéro de source
identifie chaque fiche : les changements de nom sont signalés sans écrasement et les
doublons restent à examiner manuellement. La migration
`ArtisanSourceLeads1764600000000` est requise et refuse l'annulation tant que des
fiches existent.

### Réception et suivi WhatsApp

La file « Réponses WhatsApp » de « Candidatures artisans » est réservée aux
administrateurs. Elle classe certains messages courts à titre indicatif et propose,
pour un intérêt possible, un texte modifiable. L'identité et l'autorisation doivent
être vérifiées : un numéro correspondant ne prouve pas l'identité. L'association
est manuelle et possible seulement avec une fiche dont le numéro correspond encore.
Les autres messages restent à examiner ; ils ne permettent pas d'envoi depuis cette
file. Aucun compte, candidature ou consentement n'est créé automatiquement.

Chaque réponse exige une validation individuelle et n'est envoyée qu'en réponse à
un message entrant de moins de 24 heures. Les refus reconnus bloquent les réponses
au même expéditeur tant que le refus est conservé. La détection utilise une liste
limitée d'expressions exactes : examiner tous les messages, notamment les refus
formulés autrement. Un refus reçu simultanément à un envoi peut ne pas être pris en
compte à temps. Aucun mécanisme de réactivation après consentement n'est disponible.
Un résultat « accepté » indique uniquement que Meta a accepté l'envoi, pas sa
livraison. En cas de résultat incertain ou d'interruption, vérifier Meta avant toute
intervention ; aucune nouvelle tentative n'est automatique. Les statuts de livraison
de ces réponses ne sont pas reliés à la file.

Pour mettre en service, appliquer la migration `ProspectingWhatsAppMessages1764700000000`,
configurer côté backend `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_APP_SECRET` et `WHATSAPP_VERIFY_TOKEN`, puis associer dans Meta le webhook
HTTPS existant `/opportunities/whatsapp/webhook` au champ `messages`, avec le même
jeton de vérification. Vérifier la configuration et les droits Meta dans
l'environnement concerné avant de définir `PROSPECTING_WHATSAPP_ENABLED=true`.
La réception est désactivée par défaut : tant qu'elle est désactivée, les messages
entrants ne sont pas conservés ni récupérés rétroactivement. Les statuts existants
des alertes d'opportunités continuent d'utiliser ce webhook. Un `FRONTEND_URL`
HTTPS valide est nécessaire pour proposer un lien d'inscription artisan.

Lorsque la réception est activée, **tous les messages entrants** du numéro API
configuré sont conservés dans cette file, même hors prospection, car le numéro est
partagé. Les autres numéros professionnels sont ignorés. Les messages non textuels
sont signalés mais leurs médias ne sont pas téléchargés. Les textes, identifiants,
réponses et décisions sont purgés quotidiennement de la base après 365 jours ;
une indisponibilité du backend peut retarder la purge et la politique de sauvegarde
doit être traitée séparément. Les messages envoyés
manuellement hors de cette file ne sont pas suivis. Une conversation WhatsApp
personnelle n'alimente pas automatiquement le webhook Cloud API ; la connexion et
les autorisations réelles restent à vérifier.

Les tests d'intégration `prospecting-whatsapp.service.spec.ts` sont opt-in avec
`PROSPECTING_WHATSAPP_INTEGRATION=true` et exigent un PostgreSQL local isolé nommé
`prospecting_test` ; ils créent puis suppriment leur propre schéma temporaire.
Aucun test local n'envoie de message réel.

### Conseiller local de l'administration

Dans « Autonomie des agents », le conseiller répond aux questions proposées avec des
règles locales, des extraits et des critères cités. Ce n'est pas une IA conversationnelle
et il n'envoie aucune donnée à OpenAI. Il ne modifie pas les fiches et ne contacte
personne. Les résultats sont bornés et peuvent être incomplets ; les rapprochements
par métier, l'intérêt déduit d'un message, l'identité et les autorisations sont à
vérifier. Les sources non vérifiées et villages ne sont pas des candidatures.
Les questions inconnues sont refusées au lieu d'inventer une réponse.

La lecture ponctuelle des e-mails nécessite une boîte Gmail ou Google Workspace et le
libellé exact `ArtisanConnect/Prospection`. La boîte peut être partagée : seuls les
messages portant ce libellé sont demandés et chaque message est revérifié avant
affichage. L'API Google impose toutefois une autorisation technique en lecture seule
sur **toute la boîte**, et la liste des libellés est également consultée. Elle ne
permet pas de limiter les droits OAuth au libellé : limiter l'accès aux administrateurs
de confiance et revoir cette portée avant activation. N'inclure dans ce libellé que
des échanges autorisés. Les extraits ne prouvent pas qu'un e-mail est une réponse ni
qu'il exprime un accord. Les messages ne sont ni stockés ni envoyés par le conseiller.

Créer côté Google un client OAuth et un jeton de rafraîchissement pour la portée
`https://www.googleapis.com/auth/gmail.readonly` uniquement. Configurer l'adresse
exacte de la boîte autorisée dans `PROSPECTING_GMAIL_MAILBOX`, ainsi que les variables
backend `PROSPECTING_GMAIL_CLIENT_ID`, `PROSPECTING_GMAIL_CLIENT_SECRET` et
`PROSPECTING_GMAIL_REFRESH_TOKEN`, puis activer `PROSPECTING_GMAIL_ENABLED=true`.
La lecture est refusée si le jeton correspond à une autre boîte.
La lecture est désactivée par défaut ; ne jamais ajouter ces secrets au code ou à Git.
Le jeton est utilisé uniquement pour la lecture demandée par un administrateur.
Les e-mails transactionnels restent envoyés par Brevo : vérifier que leur adresse de
réponse arrive bien dans la boîte Gmail et que les échanges concernés sont placés
dans le libellé. Les autres fournisseurs de messagerie ne sont pas encore connectés.
Cette intégration n'a pas été vérifiée sur une boîte réelle.
Les tests PostgreSQL du conseiller `admin-advisor.integration.spec.ts` sont opt-in avec
`ADMIN_ADVISOR_INTEGRATION=true` et exigent une base locale isolée `advisor_test`.

## E-mails transactionnels

Tous les e-mails du service partage (confirmation, reinitialisation, notifications et pieces
jointes) utilisent Brevo HTTPS lorsque `BREVO_EMAIL_API_KEY` est renseignee. La cle est dediee
aux e-mails : `BREVO_API_KEY`, utilisee par les SMS, n'est pas modifiee.

- Conserver `SMTP_ENABLED=true` pour autoriser les envois, quel que soit le transport.
  `false` suspend les deux transports.
- Definir `SMTP_FROM` avec un expediteur valide dans Brevo, sous la forme
  `ArtisanConnect <adresse@domaine.tld>` ou `adresse@domaine.tld`.
- Avec la cle email, les connexions utilisent `https://api.brevo.com/v3/smtp/email`
  (delai maximal de 15 secondes). Aucun parametre de connexion SMTP n'est necessaire.
  Les restrictions d'IP du compte Brevo restent applicables aux appels API.
- Sans la cle email, le transport SMTP conserve son fonctionnement et ses variables
  `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER` et `SMTP_PASSWORD`.
  Railway Hobby bloque le SMTP sortant ; utiliser HTTPS sur ce forfait.
- Un refus HTTP, une expiration ou une reponse sans `messageId` est signale dans les
  journaux et retourne un echec. Il n'y a ni repli SMTP ni nouvelle tentative automatique
  apres un echec HTTPS, pour eviter les doubles envois. Un `messageId` confirme
  l'acceptation par Brevo, pas la reception finale : verifier les evenements Brevo et la boite.

Configurer la cle uniquement dans les variables du backend de l'environnement concerne,
jamais dans le frontend, les journaux ou Git, puis redeployer. Ne pas modifier les cles SMS.
Les alertes d'opportunites restent soumises a `OPPORTUNITY_EMAIL_ENABLED` et au consentement.

## Invitations d'artisans

L'administration peut envoyer une invitation depuis le suivi des demandes clients. Le candidat
crée son propre compte artisan avec le lien à usage unique, puis doit vérifier son adresse email.
Le lien expire après sept jours. Les invitations sont limitées aux contacts saisis par
l'administration ou aux candidatures transmises volontairement depuis un appel à artisans.

Les connecteurs Meta et Google recherchent uniquement les groupes accessibles au compte ou au
domaine autorisé ; ils ne recherchent pas les membres et n'extraient aucune coordonnée personnelle.
Après validation d'un groupe, l'administration peut insérer un appel à artisans dans le message.
Le lien associe la candidature au groupe et ne devient actif qu'après confirmation de l'envoi.
L'artisan intéressé transmet lui-même son nom, son email, son métier et sa région via
`/artisan-interest`, avec accord de contact email. L'accord WhatsApp est facultatif et séparé.
Les candidatures sont consultables dans `/admin/artisan-prospects` ; l'invitation email/WhatsApp
n'est envoyée qu'après validation individuelle par un administrateur.

L'email est obligatoire. WhatsApp n'est utilisé que si le candidat a explicitement consenti et
si `ARTISAN_INVITATION_WHATSAPP_ENABLED=true`; ce paramètre reste `false` par défaut, séparément
des alertes d'opportunités.

## Demandes volontaires d'entreprises

Depuis un groupe approuvé, l'administration peut préparer un appel aux entreprises. Le lien
`/company-interest` devient utilisable après confirmation d'envoi de l'appel au groupe.
L'entreprise déclare son activité, ses métiers et son accord distinct pour chaque canal de
contact choisi. Elle reçoit un lien privé permettant de retirer tous ses accords ; l'admin peut
aussi les retirer sur demande. Une déclaration ne vérifie ni l'identité ni la possession du contact.

L'administration voit les correspondances avec les avis publiés et non expirés. Un message
générique, sans détail d'avis ni promesse d'éligibilité, n'est envoyé qu'après validation
individuelle. Un seul essai est autorisé par demande, avis et canal : vérifier le fournisseur
avant toute intervention manuelle si le résultat est inconnu. Les messages ne constituent pas
un accord commercial ni une autorisation d'accès aux détails.

Les canaux `COMPANY_INTEREST_EMAIL_ENABLED` et `COMPANY_INTEREST_WHATSAPP_ENABLED` restent
désactivés par défaut. L'email exige aussi `SMTP_ENABLED=true`. WhatsApp exige un modèle
`COMPANY_INTEREST_WHATSAPP_TEMPLATE` approuvé pour cette finalité et trois paramètres (nom,
message, lien), ainsi que la configuration WhatsApp existante. Vérifier les autorisations,
consentements, restrictions fournisseur et règles de conservation avant activation.
Ce parcours ne découvre pas automatiquement les entreprises et ne vérifie pas leur existence
légale ; aucune source externe de découverte d'entreprises n'est encore active.
Les demandes ne créent pas de fiche prospect et ne sont pas reliées automatiquement aux
accords commerciaux. Un groupe déjà marqué envoyé ne permet pas de préparer un second appel
depuis cette interface.

Avant publication, définir les durées de conservation et la procédure de suppression, et
vérifier les protections contre les soumissions abusives sur le formulaire public. Vérifier également le
modèle WhatsApp, les droits et la délivrabilité ; aucun envoi réel n'est couvert par les tests
locaux. Les tests d'intégration `company-interest.integration.spec.ts` s'exécutent uniquement
avec `COMPANY_INTEREST_INTEGRATION=true` et un PostgreSQL local de test ; ils créent puis
suppriment leur propre schéma temporaire.

Le formulaire public limite les soumissions et retraits à 20 tentatives par fenêtre de
15 minutes et par adresse IP vue par Express, de manière partagée entre instances PostgreSQL.
Configurer `COMPANY_INTEREST_RATE_LIMIT_SECRET` avec un secret aléatoire d'au moins
32 caractères ; sinon ces opérations échouent de manière fermée. Les adresses ne sont pas
stockées en clair : une empreinte HMAC temporaire est purgée après expiration.
Les en-têtes `X-Forwarded-For` ne sont pas fiables par défaut. Derrière un proxy, toutes les
requêtes peuvent partager la limite : configurer une infrastructure de proxy de confiance
appropriée et vérifier l'adresse effectivement observée avant publication. Ce contrôle ne
remplace pas une protection réseau distribuée.

Les demandes retirées affichent une date de réexamen proposée à 21 jours. Les preuves de
consentement et d'envoi restent conservées : aucune suppression ni anonymisation automatique
n'est activée tant que la règle, les preuves nécessaires et leur durée ne sont pas validées
juridiquement. Les demandes actives ne sont pas concernées par ce délai proposé.

Le contrôle admin Topograph est désactivé par défaut (`TOPOGRAPH_ENABLED=false`). Il exige
un compte, une clé `TOPOGRAPH_API_KEY` et des droits d'utilisation ; une recherche transmet
le nom du prospect à Topograph. Recherche et demande de fiche peuvent être facturées et exigent une confirmation.
La couverture Cameroun est en bêta et repose sur le fichier fiscal DGI, pas sur une vérification
directe du RCCM ou des pouvoirs du représentant. Les résultats temporaires doivent être comparés
à la fiche par l'admin et ne changent jamais automatiquement son statut. Ils ne sont pas
enregistrés comme preuve. Sans fournisseur de découverte autorisé, aucune recherche autonome
de nouvelles entreprises n'est activée.

## Automatisation des agents

`AGENT_AUTOMATION_MODE` vaut `shadow` par défaut. Dans ce mode, la qualification et les
recommandations sont journalisées sans distribution automatique ni relance programmée. Après
validation en staging, `auto` active les notifications internes pour les demandes personnelles
complètes dont les meilleurs artisans atteignent un score de pertinence d'au moins 70/100
(correspondance métier et ville requises). Les demandes B2B et les cas sans correspondance forte
restent à traiter par l'administration.

En mode `auto`, une tâche horaire peut relancer au plus deux fois, avec au moins 24 heures
d'intervalle, les artisans ciblés qui n'ont pas répondu à une demande personnelle. Les relances
sont des notifications dans la plateforme, pas des emails ou messages WhatsApp. Les invitations
de recrutement, publications externes, contrats, commissions, paiements et litiges restent soumis
à une action humaine.

Les exécutions non sensibles sont consignées sans enregistrer le contenu des demandes. Le tableau
`/admin/agents` affiche sur 30 jours le taux d'actions terminées automatiquement rapporté aux
exécutions enregistrées ; ce taux mesure l'autonomie, pas la qualité. Vérifier également les
corrections admin, réponses des artisans et incidents avant d'élargir l'automatisation.

Depuis une fiche dans « Sources de prospection » ou « Prospects entreprises », l'administrateur
peut demander une analyse de prospection. Elle utilise localement les mots-clés de qualification
sur l'activité enregistrée et affiche les indices des métiers possibles ; les entreprises sont
limitées aux métiers de la veille. Les villages ne sont jamais classés comme artisans. L'analyse
signale les noms identiques pour les fiches du même type et réutilise la recherche de doublons
des entreprises ; ce sont des indices, pas des rapprochements certains. La source et les métiers
doivent être vérifiés manuellement, notamment avant de corriger ou valider une entreprise.

Un brouillon de message adapté au type de fiche peut être modifié dans le navigateur, mais il
n'est ni enregistré ni envoyé et ne constitue pas une invitation. Aucun consentement n'est
créé ; la licéité du canal et de la finalité ainsi que le consentement lorsqu'il est requis
doivent être vérifiés avant tout contact. Aucune fiche, candidature ou compte n'est modifié par
l'analyse, y compris en mode `auto`. Les statistiques de prospection enregistrent seulement le
type de fiche et le nombre de suggestions et de doublons, sans coordonnées ni contenu du message.

Pour une fiche source artisan ou village avec un téléphone, l'administrateur peut saisir un
seul numéro, confirmer qu'il a vérifié l'autorisation de contact, puis ouvrir le brouillon dans
WhatsApp. Le numéro publié n'est pas vérifié et la présence de WhatsApp n'est pas garantie.
L'envoi doit être confirmé dans WhatsApp ; la plateforme ne conserve ni la confirmation ni une
preuve d'envoi. Le brouillon et le numéro sont transmis à WhatsApp lors de l'ouverture du lien.
Les tests ciblés de ce lien se lancent avec `npm test` dans `frontend` sous Node 24.

## Filtres geographiques de l'espace institution

L'espace `/institution` filtre les statistiques d'artisans, les dossiers comptabilises, la liste
des artisans et le rapport CSV par `city`, `district` et `neighborhood`. Les ressources et
programmes restent ceux de l'institution, independamment de la zone des artisans.
Les routes protegees `/institutions/dashboard`, `/institutions/artisans` et
`/institutions/report.csv` acceptent ces trois parametres ; `/institutions/geography` fournit
les localisations declarees pour les listes de choix. La comparaison est exacte, sans distinction
de casse ni d'accents francais. Tous les criteres doivent correspondre a une meme boutique ;
un artisan ayant plusieurs boutiques est compte une seule fois.

La migration `ShopDistrict1761400000000` ajoute un arrondissement nullable aux boutiques.
L'artisan peut le renseigner a la creation ou depuis `/profile`. Aucun rattachement quartier /
arrondissement n'est devine. Sans filtre, les artisans sans boutique ou sans arrondissement
restent comptes ; une zone precise exclut ceux dont la localisation correspondante est inconnue.
Les donnees de demonstration sont exclues hors mode demo.
La migration `UserGeography1761500000000` conserve egalement ville, arrondissement et quartier
dans le profil. L'inscription artisan propose les sept arrondissements de Yaounde et une liste
non exhaustive de quartiers, sans association automatique quartier / arrondissement.
Les suggestions restent modifiables librement et sont partagees avec le profil et la creation
de boutique ; celle-ci reprend les valeurs du compte. Changer de ville dans le formulaire efface
les selections dependantes. Les statistiques utilisent le profil structure uniquement pour
un artisan sans boutique, sans analyser l'ancien champ libre `location`.
Tests PostgreSQL locaux sur schema isole : `INSTITUTION_INTEGRATION=true npm test -- src/modules/institutions/institutions.geography.spec.ts`
(utiliser les variables DB locales ; aucune base distante n'est acceptee).

## Veille des appels d'offres et opportunites artisanales

- Administration : `/admin/opportunities` (admin/editeur : collecte, saisie manuelle, analyse, publication, archivage ; viewer : lecture).
- Artisans : `/opportunities`, preferences d'alerte, consultation des avis et groupements.
- Migration : `OpportunityWatch1761300000000`, apres `ArtisanFormalizationProfile1761200000000`. Elle est enregistree dans le module de base de donnees.

### Sources et fonctionnement du pilote

Les collecteurs lisent uniquement les metadonnees publiques (titre, organisme, localisation, reference,
echeance et lien officiel). Ils ne copient ni les dossiers ni les documents payants :

- ARMP : `https://armp.cm/`, dix premieres pages maximum par passage. Seuls les types AO, DC et AMI
  sont retenus ; les attributions, communiques et additifs ne deviennent pas de nouveaux appels.
  Les lectures GET disposent d'une seule nouvelle tentative apres un depassement du delai de
  25 secondes, avec une pause d'une seconde et un avertissement journalise. Les erreurs finales
  indiquent l'URL concernee ; les erreurs HTTP, de structure et les POST ne sont pas reessayes.
- UNGM : recherche publique des avis actifs concernant le Cameroun (pays 2327), dix pages de quinze avis maximum.
  La session publique et son jeton de formulaire sont utilises normalement, sans compte ni contournement.
- SangoBids : une page HTML publique `https://sangobids.com/appels-offres/du-jour`, 200 liens maximum.
  Les intitules sont derives des URL publiques (parfois tronques), sans copier les resumes IA,
  les analyses, les documents ni appeler les API privees. Les liens d'additifs, decisions, communiques
  et annulations identifies sont exclus. L'echeance reste inconnue : l'administrateur doit verifier
  l'intitule exact, le dossier officiel et l'heure limite avant publication.
  L'organisme est obligatoire ; la mention de date de publication est facultative sur la page publique.
- L'annuaire admin comporte 29 entrees, regroupees en marches publics, agregateurs, Nations Unies,
  sept mairies du Mfoundi et dix grandes entreprises. Les statuts distinguent collecte automatique,
  consultation manuelle, blocage technique, couverture via une autre source et connecteur a developper.
- COLEPS : priorite 1, portail public verifie, mais negociation TLS refusee par Node ;
  **aucun collecteur active et aucun affaiblissement TLS**. Katika renvoie HTTP 429 et le PNUD
  francophone HTTP 403 lors des verifications du 29 octobre 2026 ; ces restrictions ne sont pas contournees.
- MINMAP et ENEO restent en consultation manuelle ; les calendriers UNICEF ne sont pas des avis ouverts.
  Les avis des agences ONU publies sur UNGM et concernant le Cameroun sont deja couverts par ce collecteur.
  Les mairies sont suivies via ARMP et consultation COLEPS, sans collecte des sites municipaux.
  Pour les entreprises, seuls les sites effectivement verifies sont lies ; les pages achats inconnues
  ne sont pas inventees. Les liens institutionnels ne signifient pas qu'un connecteur existe.

Cette couverture est volontairement bornee, non exhaustive. Les sources peuvent changer leur HTML,
leurs conditions d'utilisation ou limiter les requetes : les erreurs HTTP et de structure sont
consignees dans les journaux de collecte. Ne pas contourner les restrictions d'acces.
La deduplication repose sur la source et l'identifiant de l'avis : un avis repris par SangoBids
peut donc deja exister via ARMP ou UNGM. L'administration doit rechercher ces doublons avant publication.
Les corrections ou annulations
ulterieures doivent etre controlees sur le site officiel et peuvent etre archivees par l'administration.

Definir `OPPORTUNITY_WATCH_ENABLED=true` pour programmer la collecte a **06:00, Africa/Douala**.
Une collecte manuelle est placee dans une file PostgreSQL et prise en charge sous une minute par le
backend ; elle ne bloque pas une requete HTTP pendant les acces aux sources. Une seule collecte est
executee a la fois, y compris avec plusieurs instances. Les travaux interrompus sont signales ; une
nouvelle collecte est possible apres vingt minutes. Le backend doit rester actif pour executer les taches.

Avec cette option activee, l'analyse IA traite cinq brouillons en attente toutes les dix minutes.
Elle utilise `AI_API_KEY`, `AI_BASE_URL` et `AI_MODEL`, uniquement avec les metadonnees publiques.
Sans configuration IA, l'analyse est marquee en echec, jamais remplacee par une fausse analyse.
L'admin peut relancer une analyse ou renseigner manuellement resume et metiers.
Une date limite manquante ou douteuse doit etre verifiee avant publication. Les heures ARMP et les
formulaires admin sont interpretes dans le fuseau du Cameroun ; les decalages GMT d'UNGM sont conserves.

Chaque avis est importe en **brouillon**. L'admin/editeur verifie la source, le resume, l'organisme,
la localisation, les metiers et une echeance future avant publication. L'IA ne determine ni une
eligibilite juridique ni une qualification effective au marche. Aucun depot d'offre automatique.

### Alertes, consentement et suivi

Les destinataires doivent etre des artisans actifs non-demo, avec RCCM + NIU + carte professionnelle
declares, ou un dossier de formalisation approuve. Ils choisissent leurs metiers dans les preferences
et s'abonnent explicitement. Les metiers d'alerte utilisent les identifiants du catalogue existant.
L'e-mail et WhatsApp disposent chacun d'un consentement distinct ; WhatsApp est desactive par defaut.
Le desabonnement reste possible meme si l'artisan ne remplit plus les conditions de formalisation.

Les alertes des avis publies non expires sont preparees et traitees toutes les dix minutes
(cent livraisons par passage pour le pilote). Le ciblage et le consentement sont verifies avant envoi.
La contrainte unique `(opportunityId, userId, channel)` evite de diffuser plusieurs fois le meme avis
sur le meme canal. Les notifications internes sont inserees transactionnellement avec leur statut.

- E-mail : configuration SMTP existante, `FRONTEND_URL` et adresse utilisateur verifiee.
  Definir `OPPORTUNITY_EMAIL_ENABLED=true` apres verification de l'envoi SMTP depuis l'hebergement.
  Le canal reste suspendu par defaut sans affecter les autres e-mails de la plateforme.
- WhatsApp : configuration Meta et modele de notification existants, numero renseigne et consentement utilisateur.
  Le canal reste suspendu par defaut : definir `OPPORTUNITY_WHATSAPP_ENABLED=true` uniquement
  apres approbation et verification du modele Meta. Cette option ne modifie pas les autres notifications WhatsApp.
- SMS et push mobile : **non inclus** dans ce pilote.

Les etats `pending`, `sending`, `sent`, `failed`, `skipped` sont visibles en administration.
`sent` signifie accepte par le canal, pas lu ni garanti livre. Un canal non configure est un echec
explicite. Un envoi interrompu est marque en echec au passage suivant apres quinze minutes.
Il n'y a pas de relance automatique d'un echec externe : un fournisseur peut avoir accepte un envoi
avant une coupure reseau. Verifier son journal avant toute intervention pour eviter les doublons.
Les preferences et l'historique ne sont pas transmis aux fournisseurs IA.

### Groupements

Un artisan eligible cree un groupement de 2 a 20 personnes (5 par defaut), lui compris.
Les autres artisans demandent a rejoindre volontairement ; seul le createur accepte ou refuse.
Les acceptations sont serialisees par verrou de ligne pour ne jamais depasser la capacite.
Les demandes en attente ne sont visibles que par leur auteur et le createur.
Les membres acceptes peuvent contacter le coordinateur via la messagerie existante.
Un membre peut retirer sa demande ou quitter le groupement ; le createur peut fermer les adhesions.
Des notifications **internes uniquement** signalent les demandes et decisions.
Il s'agit d'une mise en relation, pas de la constitution juridique d'un groupement ni d'une garantie
d'eligibilite, de disponibilite ou de succes de la candidature.

### Validation ciblee

```powershell
# Parseurs et regles (sans reseau ni base)
npm run test -- src/modules/opportunities/opportunity-sources.spec.ts

# Test reel des sources publiques (requiert un acces Internet)
$env:OPPORTUNITY_LIVE_SOURCES='true'
npm run test -- src/modules/opportunities/opportunity-sources.spec.ts

# Workflow PostgreSQL isole : uniquement une base locale, schema temporaire cree puis supprime
$env:OPPORTUNITY_INTEGRATION='true'
node --env-file=.env node_modules\vitest\vitest.mjs run src/modules/opportunities/opportunities.integration.spec.ts src/modules/opportunities/opportunity-commissions.integration.spec.ts
```

Le test PostgreSQL ne modifie pas les tables applicatives existantes. Il couvre la migration,
l'acces, la file de collecte, la deduplication, la validation humaine, l'IA invalide,
le ciblage, le consentement, les echecs de canaux, les acceptations concurrentes d'un groupement
et le cycle de vie des commissions dans un schema temporaire cree puis supprime.

L'annulation de la validation d'un contrat annule sa commission non payee, qui ne peut plus
etre corrigee ni payee. Si la commission est deja payee, l'annulation du contrat est bloquee :
sa regularisation doit etre traitee separement.

## Deployment

### Première initialisation d’un staging Render

Le dépôt ne contient pas encore de migration initiale qui crée toutes les tables. Une base PostgreSQL Render neuve doit donc être amorcée une seule fois :

1. Dans le service API staging, définir temporairement `DB_SYNCHRONIZE=true`.
2. Déployer et attendre que l’API démarre correctement; TypeORM crée le schéma et n’exécute pas les migrations pendant cette étape.
3. Remettre immédiatement `DB_SYNCHRONIZE=false`.
4. Redéployer l’API. Les migrations, dont `PilotFunnelProvenance1760400000000`, s’exécutent alors dans l’ordre.
5. Vérifier dans les logs `migrations` et dans l’endpoint admin `/analytics/funnel` que la base staging répond.

Ne jamais utiliser cette procédure sur une base de production existante. Après l’amorçage, `DB_SYNCHRONIZE` doit rester à `false`.

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observer](https://observer.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
### Parcours carte IWOMIPAY (sandbox)

ArtisanConnect collecte les coordonnees de facturation et le telephone de contact
requis par IWOMIPAY, puis redirige vers la `redirectUrl` du fournisseur. Le numero
de carte, la date d'expiration et le cryptogramme ne sont jamais collectes par
ArtisanConnect. Utiliser uniquement les donnees de test fournies par IWOMIPAY.
La ville pre-remplie provient du champ structure `User.city`, pas du texte libre
historique `location`. Un retour navigateur ne confirme pas le paiement :
le statut doit etre verifie aupres du fournisseur.
