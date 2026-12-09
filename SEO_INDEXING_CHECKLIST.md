# Checklist indexation moteurs de recherche

## URLs publiques

Site : https://artisanconnect.africa/
Page de connexion : https://artisanconnect.africa/login
Sitemap : https://artisanconnect.africa/sitemap.xml
Robots : https://artisanconnect.africa/robots.txt

## Avant soumission

1. Verifier que le site repond en HTTPS sans erreur certificat.
2. Verifier que `NEXT_PUBLIC_SITE_URL=https://artisanconnect.africa` est configure sur le frontend deploye.
3. Verifier que `robots.txt` autorise les pages publiques.
4. Verifier que `sitemap.xml` liste les pages publiques et les articles de blog.
5. Verifier que les pages privees restent non indexees : admin, dashboard, messages, notifications, commandes, paiement.
6. Corriger le certificat de tout sous-domaine public utilise dans les e-mails, notamment `r.mail.artisanconnect.africa` si les liens de tracking e-mail l'utilisent.

## Google Search Console

1. Aller sur https://search.google.com/search-console
2. Ajouter une propriete de type Domaine : `artisanconnect.africa`.
3. Verifier le domaine par enregistrement DNS TXT.
4. Soumettre le sitemap : `https://artisanconnect.africa/sitemap.xml`.
5. Utiliser Inspection d'URL sur `https://artisanconnect.africa/`.
6. Cliquer sur Demander une indexation.

## Bing Webmaster Tools

1. Aller sur https://www.bing.com/webmasters
2. Ajouter `https://artisanconnect.africa/`.
3. Importer depuis Google Search Console ou verifier par DNS.
4. Soumettre `https://artisanconnect.africa/sitemap.xml`.

## Controle apres soumission

- Tester `site:artisanconnect.africa` dans Google apres quelques jours.
- Surveiller les erreurs d'exploration dans Search Console.
- Verifier les pages exclues volontairement par `robots.txt`.
- Ajouter progressivement des backlinks fiables : profils sociaux, partenaires, annuaires institutionnels, articles de lancement.

## Notes contenu

Les articles de blog existants sont inclus dans le sitemap et aident l'indexation longue traine : artisanat Cameroun, Orange Money, livraison, formalisation, cooperatives et foires artisanales.
