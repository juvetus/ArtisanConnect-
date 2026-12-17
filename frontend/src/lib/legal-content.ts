import type { Language } from '@/lib/i18n';

export type LegalDocumentId = 'legal-notice' | 'privacy' | 'terms' | 'refund';

export type LegalSection = {
  title: string;
  paragraphs: string[];
  items?: string[];
};

type LegalDocumentText = {
  title: string;
  intro: string;
  sections: LegalSection[];
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentId, Record<Language, LegalDocumentText>> = {
  refund: {
    fr: {
      title: 'Politique de remboursement',
      intro: 'Règles applicables aux demandes de remboursement et aux annulations sur ArtisanConnect.',
      sections: [
        {
          title: 'Quand demander un remboursement',
          paragraphs: [
            'Une demande peut être faite lorsqu’une commande est annulée avant la remise, lorsque le produit ou la prestation est indisponible, ou lorsque le produit est refusé comme non conforme lors de la vérification prévue au parcours.',
            'La demande doit être faite depuis la commande concernée ou auprès du support, avec le numéro de commande, le motif et les éléments justificatifs disponibles.',
          ],
        },
        {
          title: 'Cas non remboursables',
          paragraphs: [
            'Aucun remboursement automatique n’est dû après confirmation de la réception et versement du paiement à l’artisan.',
            'Une annulation après la réalisation du service, une modification de choix personnelle ou un changement d’avis sans défaut constaté ne donne pas automatiquement droit à un remboursement.',
          ],
        },
        {
          title: 'Examen de la demande',
          paragraphs: [
            'ArtisanConnect examine l’état de la commande, le paiement, les confirmations des parties et les échanges disponibles avant de décider.',
            'Une demande peut être approuvée, refusée ou demandée en complément d’informations. Une décision peut également être prise après examen d’un litige.',
          ],
        },
        {
          title: 'Retour du montant',
          paragraphs: [
            'Lorsqu’un remboursement est approuvé, le montant est retourné au moyen de paiement initial lorsque le prestataire le permet.',
            'Les délais dépendent du prestataire Mobile Money, de la banque ou du réseau concerné. Aucun transfert réel n’est effectué pour une transaction en mode test ou sandbox.',
          ],
        },
        {
          title: 'Frais et exceptions',
          paragraphs: [
            'Les frais engagés auprès d’un prestataire tiers peuvent être soumis aux règles de ce prestataire.',
            'Un remboursement peut être accordé par accord écrit entre les parties, par obligation légale ou après examen d’un litige.',
          ],
        },
      ],
    },
    en: {
      title: 'Refund policy',
      intro: 'Rules applying to refund requests and cancellations on ArtisanConnect.',
      sections: [
        {
          title: 'When to request a refund',
          paragraphs: [
            'A request may be made when an order is cancelled before handover, when a product or service is unavailable, or when a product is rejected as non-compliant during the workflow verification step.',
            'The request must be made from the relevant order or through support, with the order number, reason and any available evidence.',
          ],
        },
        {
          title: 'Cases not automatically refundable',
          paragraphs: [
            'No automatic refund is due after receipt has been confirmed and payment has been released to the artisan.',
            'A cancellation after completion, a personal change of choice or a change of mind without a confirmed defect does not automatically create a refund entitlement.',
          ],
        },
        {
          title: 'Request review',
          paragraphs: [
            'ArtisanConnect reviews the order status, payment, party confirmations and available communications before deciding.',
            'A request may be approved, rejected or require additional information. A decision may also follow dispute review.',
          ],
        },
        {
          title: 'Returning the amount',
          paragraphs: [
            'When approved, the amount is returned to the original payment method where supported by the provider.',
            'Timing depends on the Mobile Money provider, bank or network involved. No real transfer is made for a test or sandbox transaction.',
          ],
        },
        {
          title: 'Fees and exceptions',
          paragraphs: [
            'Fees charged by a third-party provider may be subject to that provider’s own rules.',
            'A refund may be granted by written agreement between the parties, legal obligation or after dispute review.',
          ],
        },
      ],
    },
  },
  'legal-notice': {
    fr: {
      title: 'Mentions légales',
      intro: 'Informations relatives à l’éditeur et à l’hébergement du service ArtisanConnect.',
      sections: [
        {
          title: 'Éditeur du service',
          paragraphs: ['Nom commercial déclaré : ArtisanConnect. Éditeur et entité exploitante : TEKOU DIGITAL SARL, société à responsabilité limitée unipersonnelle au capital de 100 000 F CFA, dont le siège est situé à Yaoundé, quartier Essos, Cameroun. RCCM : CM-NSI-02-2026-B13-00997, immatriculée le 14 octobre 2026. NIU : M102619031786S.', 'Gérant et responsable de publication : Juvet TAJO. Contact : contact@artisanconnect.africa · +237 651 064 803.'],
        },
        {
          title: 'Hébergement et prestataires techniques',
          paragraphs: ['Application et base de données : Railway (https://railway.com).', 'Stockage des médias : Cloudinary lorsqu’il est configuré. E-mails transactionnels : service SMTP Brevo lorsqu’il est activé. Les moyens de paiement et de livraison réellement disponibles sont précisés dans le parcours concerné.'],
        },
        {
          title: 'Propriété intellectuelle et contact',
          paragraphs: ['Les droits relatifs aux contenus, marques, photographies et éléments de la plateforme doivent être précisés par l’exploitant avant publication. Pour une question ou un signalement, utilisez le formulaire de contact d’ArtisanConnect.'],
        },
      ],
    },
    en: {
      title: 'Legal notice',
      intro: 'Information about the publisher and hosting of the ArtisanConnect service.',
      sections: [
        {
          title: 'Service operator',
          paragraphs: ['Registered trade name: ArtisanConnect. Publisher and operating entity: TEKOU DIGITAL SARL, a single-member limited liability company with share capital of XAF 100,000 and registered office in Essos, Yaounde, Cameroon. Trade and Personal Property Credit Register (RCCM): CM-NSI-02-2026-B13-00997, registered on October 14, 2026. Taxpayer Identification Number (NIU): M102619031786S.', 'Manager and publication director: Juvet TAJO. Contact: contact@artisanconnect.africa · +237 651 064 803.'],
        },
        {
          title: 'Hosting and technical providers',
          paragraphs: ['Application and database: Railway (https://railway.com).', 'Media storage: Cloudinary when configured. Transactional email: Brevo SMTP when enabled. Payment and delivery methods actually available are stated in the relevant workflow.'],
        },
        {
          title: 'Intellectual property and contact',
          paragraphs: ['Rights relating to content, trademarks, photographs and platform assets must be confirmed by the operator before publication. For questions or reports, use the ArtisanConnect contact form.'],
        },
      ],
    },
  },
  privacy: {
    fr: {
      title: 'Confidentialité et données personnelles',
      intro: 'Cette page décrit les traitements constatés dans le produit. Les finalités juridiques, durées de conservation, droits applicables et coordonnées du responsable restent à confirmer avant publication.',
      sections: [
        {
          title: 'Responsable du traitement',
          paragraphs: ['Responsable du traitement : TEKOU DIGITAL SARL, qui exploite ArtisanConnect, située au quartier Essos, Yaoundé, Cameroun. Pour toute question relative aux données personnelles ou pour exercer une demande : contact@artisanconnect.africa ou +237 651 064 803.'],
        },
        {
          title: 'Données traitées',
          paragraphs: ['Selon les fonctionnalités utilisées, ArtisanConnect peut traiter :'],
          items: ['Compte : nom, adresse e-mail, mot de passe stocké sous forme de hachage, téléphone, numéro WhatsApp, rôle, langue, ville et informations de profil.', 'Candidature artisan : nom, email, métier, région, numéro WhatsApp si fourni, consentements déclarés, date de candidature et groupe de recrutement source.', 'Demande entreprise volontaire : nom, activité, localisation, métiers, coordonnées des canaux choisis, accords déclarés et leur retrait, source de recrutement et état des messages.', 'Boutique et offres : nom, description, spécialité, localisation, disponibilité, prix, photos, vidéos, coordonnées de paiement mobile déclarées et justificatifs KYC transmis.', 'Échanges et demandes : messages, pièces jointes, demandes de devis, budget, échéance souhaitée et préférence de contact; le numéro de contact peut être transmis aux artisans sélectionnés selon le choix du client.', 'Commandes et paiements : articles, parties à la transaction, montants, méthode et état du paiement, livraison, suivi, annulation et demandes de remboursement.', 'Mesure d’usage : événements de recherche et de consultation, clics de contact, identifiant aléatoire de session conservé dans le stockage local du navigateur, identifiant de compte lorsqu’il est connecté, cible et ville si disponibles. Cet identifiant est pseudonyme et ne doit pas être présenté comme une anonymisation complète.'],
        },
        {
          title: 'Pourquoi ces données sont utilisées',
          paragraphs: ['Les traitements servent à créer et sécuriser les comptes, examiner les candidatures artisan avant envoi d’une invitation, afficher boutiques et offres, mettre en relation clients et artisans, gérer messages, commandes, paiements et livraisons, fournir le support, prévenir les abus et mesurer le fonctionnement du service. Les candidatures sont renseignées volontairement par les personnes intéressées ; les connecteurs de groupes ne collectent pas les coordonnées de leurs membres.', 'Le formulaire entreprise peut conserver temporairement une empreinte de l’adresse IP pour limiter les tentatives abusives. Si le contrôle des prospects est activé, le nom professionnel peut être transmis à Topograph sur demande administrative.', 'La base juridique applicable à chaque finalité (contrat, mesures précontractuelles, obligation légale, intérêt légitime ou consentement lorsque requis) doit être déterminée et validée par l’exploitant avec un conseil compétent avant publication.'],
        },
        {
          title: 'Destinataires et prestataires',
          paragraphs: ['Les informations nécessaires sont accessibles aux personnes concernées par une transaction ou une demande, ainsi qu’aux membres autorisés de l’équipe qui assurent validation, support, sécurité ou modération. Les pièces KYC ne sont pas destinées à être affichées publiquement; les documents privés peuvent être servis par lien temporaire signé.', 'Les prestataires techniques actuellement identifiés dans la configuration sont Railway (hébergement/base de données), Cloudinary (médias lorsqu’activé) et Brevo via SMTP (e-mails lorsqu’activé). Les opérateurs Mobile Money ou transporteurs ne reçoivent des données que pour les fonctions effectivement activées. Les contrats, sous-traitants, régions de traitement et éventuels transferts hors du pays doivent être confirmés avant mise en production.'],
        },
        {
          title: 'Durées de conservation',
          paragraphs: ['Les durées précises ne sont pas définies dans le produit. À valider et publier par catégorie : comptes, candidatures artisan, justificatifs KYC, messages et pièces jointes, données de commande/comptabilité, journaux de sécurité, événements analytiques et sauvegardes. Indiquer également les critères de suppression ou d’archivage et les exceptions légales applicables.'],
        },
        {
          title: 'Sécurité et choix de contact',
          paragraphs: ['ArtisanConnect met en œuvre des contrôles d’accès et des protections techniques, dont le hachage des mots de passe et des liens temporaires pour certains documents privés. Aucun service ne peut garantir une sécurité absolue; les procédures internes de gestion des incidents restent à documenter.', 'Pour une demande de devis, le client choisit le canal de contact. Le numéro WhatsApp saisi est communiqué aux artisans sélectionnés uniquement selon cette préférence.'],
        },
        {
          title: 'Vos demandes et vos droits',
          paragraphs: ['Vous pouvez contacter l’exploitant pour demander l’accès, la rectification ou la suppression de données, ou poser une question sur leur utilisation. Les droits, exceptions, justificatifs éventuels, délais de réponse et autorité de recours applicables doivent être confirmés selon le droit effectivement applicable.', 'Contact : contact@artisanconnect.africa ou +237 651 064 803.'],
        },
        {
          title: 'Stockage local et traceurs',
          paragraphs: ['Le navigateur conserve des éléments nécessaires au fonctionnement, notamment la session de connexion et la préférence de langue. Un identifiant aléatoire est également utilisé pour distinguer les sessions analytiques. L’inventaire complet des cookies, stockages locaux, outils tiers et règles de consentement doit être vérifié avant publication.'],
        },
        {
          title: 'Mise à jour',
          paragraphs: ['Version mise à jour le 21 octobre 2026. Les durées de conservation, les bases juridiques, l’inventaire complet des traceurs et les prestataires effectivement utilisés restent à confirmer et à faire valider avant publication définitive.'],
        },
      ],
    },
    en: {
      title: 'Privacy and personal data',
      intro: 'This page describes processing observed in the product. Legal purposes, retention periods, applicable rights and the controller’s contact details must be confirmed before publication.',
      sections: [
        {
          title: 'Data controller',
          paragraphs: ['Data controller: TEKOU DIGITAL SARL, operator of ArtisanConnect, located in the Essos district, Yaounde, Cameroon. For questions about personal data or to make a request, contact contact@artisanconnect.africa or +237 651 064 803.'],
        },
        {
          title: 'Data processed',
          paragraphs: ['Depending on the features used, ArtisanConnect may process:'],
          items: ['Account: name, email address, password stored as a hash, phone, WhatsApp number, role, language, city and profile details.', 'Artisan application: name, email, trade, region, WhatsApp number if provided, declared contact consents, application date and source recruitment group.', 'Voluntary company request: name, activity, location, trades, selected contact details, declared permissions and withdrawal, recruitment source and message status.', 'Shop and offers: name, description, trade, location, availability, prices, photos, videos, declared mobile payment details and submitted KYC documents.', 'Communications and requests: messages, attachments, quote requests, budget, requested deadline and contact preference; a contact number may be shared with selected artisans according to the client’s choice.', 'Orders and payments: items, transaction parties, amounts, method and payment status, delivery, tracking, cancellation and refund requests.', 'Usage measurement: search and view events, contact clicks, a random session identifier stored in browser storage, account identifier when signed in, target and city where available. This identifier is pseudonymous and should not be described as fully anonymous.'],
        },
        {
          title: 'Why data is used',
          paragraphs: ['Processing supports account creation and security, review of artisan applications before sending invitations, display of shops and offers, matching clients and artisans, communications, orders, payments and delivery, support, abuse prevention and measurement of service performance. Artisan applications are submitted voluntarily; group connectors do not collect group members’ contact details.', 'The company form may temporarily store an IP address fingerprint to limit abusive attempts. If prospect checks are enabled, a business name may be sent to Topograph at an administrator’s request.', 'The legal basis for each purpose (contract, pre-contract steps, legal obligation, legitimate interest or consent where required) must be determined and reviewed by the operator and qualified counsel before publication.'],
        },
        {
          title: 'Recipients and providers',
          paragraphs: ['Information necessary for a transaction or request is available to the involved parties and authorized team members responsible for validation, support, security or moderation. KYC documents are not intended for public display; private documents may be served through a temporary signed link.', 'Technical providers currently identified in configuration are Railway (hosting/database), Cloudinary (media when enabled) and Brevo via SMTP (email when enabled). Mobile Money operators or carriers receive data only for features actually enabled. Provider agreements, subprocessors, processing regions and potential cross-border transfers must be confirmed before production.'],
        },
        {
          title: 'Retention periods',
          paragraphs: ['Exact retention periods are not defined in the product. They must be set and published by category: accounts, artisan applications, KYC documents, messages and attachments, order/accounting records, security logs, analytics events and backups. Also state deletion or archiving criteria and applicable legal exceptions.'],
        },
        {
          title: 'Security and contact preferences',
          paragraphs: ['ArtisanConnect uses access controls and technical safeguards, including password hashing and temporary links for some private documents. No service can guarantee absolute security; internal incident-handling procedures remain to be documented.', 'For a quote request, the client chooses a contact channel. A supplied WhatsApp number is shared with selected artisans only according to that preference.'],
        },
        {
          title: 'Requests and rights',
          paragraphs: ['You may contact the operator to request access to, correction or deletion of data, or to ask how it is used. Applicable rights, exceptions, identity checks, response times and supervisory authority must be confirmed under the law that applies.', 'Contact: [PRIVACY EMAIL OR ADDRESS TO BE COMPLETED].'],
        },
        {
          title: 'Local storage and trackers',
          paragraphs: ['The browser stores items needed for operation, including the sign-in session and language preference. A random identifier is also used to distinguish analytics sessions. The full inventory of cookies, local storage, third-party tools and consent rules must be checked before publication.'],
        },
        {
          title: 'Updates',
          paragraphs: ['Updated October 21, 2026. Retention periods, legal bases, the complete tracker inventory and the providers actually used remain to be confirmed and reviewed before final publication.'],
        },
      ],
    },
  },
  terms: {
    fr: {
      title: 'Conditions d’utilisation et de vente',
      intro: 'Conditions applicables aux parcours de recherche, de mise en relation, de commande, de paiement, de livraison et de remboursement proposés par ArtisanConnect.',
      sections: [
        {
          title: 'Service proposé',
          paragraphs: ['ArtisanConnect fournit des outils de présentation d’offres, de recherche, de mise en relation, de demande de devis, de communication et de suivi de certaines commandes. Le rôle juridique exact de la plateforme dans chaque transaction (intermédiaire, vendeur, mandataire ou autre) doit être déterminé avant publication.'],
        },
        {
          title: 'Compte et comportement',
          paragraphs: ['Les utilisateurs doivent fournir des informations exactes, protéger leurs identifiants et maintenir leurs coordonnées à jour. Les offres, photos, prix, disponibilités et délais doivent être sincères et autorisés. Les règles de contenu interdit, signalement, modération, suspension et recours doivent être complétées avec les procédures de l’exploitant.'],
        },
        {
          title: 'Offres, commandes et devis',
          paragraphs: ['Les détails d’une offre, sa disponibilité, son prix, son délai et les options de remise doivent être confirmés avant engagement. Pour une prestation sur devis, le périmètre, les livrables, le prix, les échéances et les conditions d’acceptation doivent être consignés clairement entre les parties.', 'Les annonces de démonstration ne sont pas des offres réelles et ne peuvent pas être commandées. Les retours à un état réel de la plateforme ne rendent pas rétroactivement réelles les anciennes données de démonstration.'],
        },
        {
          title: 'Paiement, frais et abonnements',
          paragraphs: ['Les moyens de paiement réellement disponibles sont ceux indiqués au moment du parcours. MoMo ou Orange Money peuvent rester en sandbox/mock; une simulation ne constitue pas un paiement réel. Pendant le pilote, les transactions réelles peuvent être convenues en espèces à la remise, selon les indications affichées.', 'Les frais de plateforme, commissions, prix d’abonnement, durée, renouvellement et règles de sponsoring applicables doivent être affichés avant achat et confirmés dans le plan commercial en vigueur. Aucune promesse de ventes, de visibilité ou de résultats n’est garantie.'],
        },
        {
          title: 'Livraison et annulation',
          paragraphs: ['Avant chaque commande, les parties doivent convenir du lieu et du mode de remise, du coût, du délai et de la personne responsable. Toute annulation doit être signalée sans délai via le compte ou le formulaire de support, avec le numéro de commande et le motif.', 'Une commande annulée avant la remise doit être traitée selon son état de paiement. Une commande déjà terminée ou dont le paiement a été versé à l’artisan ne peut pas être annulée automatiquement.'],
        },
        {
          title: 'Remboursement',
          paragraphs: ['Un remboursement peut être demandé lorsqu’une commande est annulée avant la remise, lorsque l’artisan indique que le produit ou la prestation est indisponible, ou lorsque le produit est refusé comme non conforme lors de la vérification prévue au parcours.', 'La demande doit être effectuée depuis la commande concernée ou auprès du support, avec le numéro de commande et les éléments justificatifs disponibles. ArtisanConnect examine l’état de la commande, le paiement et les échanges avant de valider le remboursement.', 'Lorsqu’un remboursement est approuvé, le montant est retourné au moyen de paiement initial lorsque cette option est proposée par le prestataire. Les délais d’affichage dépendent du prestataire Mobile Money, de la banque ou du réseau concerné. Aucun transfert réel n’est effectué pour une transaction en mode test ou sandbox.', 'Aucun remboursement automatique n’est dû après confirmation de la réception et versement du paiement à l’artisan, sauf accord écrit entre les parties, obligation légale ou décision prise après examen d’un litige. Les frais engagés auprès d’un prestataire tiers peuvent être soumis à ses propres règles.'],
        },
        {
          title: 'Avis, contenus et propriété intellectuelle',
          paragraphs: ['Les avis doivent refléter une expérience réelle et respecter les règles de publication. Chaque utilisateur reste responsable des contenus qu’il transmet et doit disposer des droits nécessaires sur les photos et documents. Les licences accordées à la plateforme, durées d’affichage, retrait de contenu et règles de réutilisation doivent être précisés avant publication.'],
        },
        {
          title: 'Disponibilité, responsabilité et droit applicable',
          paragraphs: ['La disponibilité du service, la maintenance, les limites de responsabilité, les événements hors contrôle, la procédure de réclamation, le droit applicable et la juridiction compétente doivent être rédigés et validés en fonction de l’entité exploitante et de son activité réelle.'],
        },
        {
          title: 'Contact et entrée en vigueur',
          paragraphs: ['Contact : contact@artisanconnect.africa ou +237 651 064 803. Date de mise à jour : 14 décembre 2026. Les conditions commerciales, le droit applicable et la juridiction compétente restent à confirmer avec le conseil de l’exploitant.'],
        },
      ],
    },
    en: {
      title: 'Terms of use and sale',
      intro: 'Terms applying to search, matching, ordering, payment, delivery and refund workflows provided by ArtisanConnect.',
      sections: [
        {
          title: 'Service provided',
          paragraphs: ['ArtisanConnect provides tools to present offers, search, connect, request quotes, communicate and track some orders. The platform’s exact legal role in each transaction (intermediary, seller, agent or other) must be determined before publication.'],
        },
        {
          title: 'Account and conduct',
          paragraphs: ['Users must provide accurate information, protect their credentials and keep contact details current. Offers, photos, prices, availability and timelines must be truthful and authorized. Rules for prohibited content, reporting, moderation, suspension and appeals must be completed to match the operator’s procedures.'],
        },
        {
          title: 'Offers, orders and quotes',
          paragraphs: ['Offer details, availability, price, timeline and handover options must be confirmed before commitment. For a quoted service, scope, deliverables, price, milestones and acceptance terms should be clearly recorded between the parties.', 'Demo listings are not real offers and cannot be ordered. Returning the platform to live mode does not retroactively turn old demo data into real offers.'],
        },
        {
          title: 'Payment, fees and subscriptions',
          paragraphs: ['Available payment methods are those shown during the relevant workflow. MoMo or Orange Money may remain in sandbox/mock; a simulation is not a real payment. During the pilot, real transactions may be agreed in cash at handover as indicated in the interface.', 'Applicable platform fees, commissions, subscription prices and duration, renewal and sponsorship rules must be shown before purchase and confirmed in the current commercial plan. No sales, visibility or outcome is guaranteed.'],
        },
        {
          title: 'Delivery and cancellation',
          paragraphs: ['Before each order, the parties should agree on handover location and method, cost, timing and responsible party. Any cancellation should be reported promptly through the account or support form, with the order number and reason.', 'An order cancelled before handover is handled according to its payment status. An order that has already been completed or whose payment has been released to the artisan cannot be cancelled automatically.'],
        },
        {
          title: 'Refunds',
          paragraphs: ['A refund may be requested when an order is cancelled before handover, when the artisan reports that the product or service is unavailable, or when a product is rejected as non-compliant during the verification step provided by the workflow.', 'The request must be made from the relevant order or through support, with the order number and any available evidence. ArtisanConnect reviews the order status, payment and communications before approving a refund.', 'When a refund is approved, the amount is returned to the original payment method where supported by the provider. Display times depend on the Mobile Money provider, bank or network involved. No real transfer is made for a transaction in test or sandbox mode.', 'No automatic refund is due after receipt has been confirmed and payment has been released to the artisan, except by written agreement between the parties, legal obligation or a decision made after a dispute review. Fees charged by a third-party provider may be subject to that provider’s own rules.'],
        },
        {
          title: 'Reviews, content and intellectual property',
          paragraphs: ['Reviews must reflect a real experience and comply with publication rules. Each user is responsible for submitted content and must hold the necessary rights to photos and documents. Licences granted to the platform, display periods, content removal and reuse rules must be specified before publication.'],
        },
        {
          title: 'Availability, liability and applicable law',
          paragraphs: ['Service availability, maintenance, liability limits, events beyond control, complaint process, applicable law and competent jurisdiction must be drafted and reviewed based on the actual operating entity and activity.'],
        },
        {
          title: 'Contact and effective date',
          paragraphs: ['Contact: contact@artisanconnect.africa or +237 651 064 803. Updated December 14, 2026. Commercial terms, applicable law and competent jurisdiction remain to be confirmed with the operator’s counsel.'],
        },
      ],
    },
  },
};
