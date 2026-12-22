# Disponibilité des camions

Les huit catégories de location avec ou sans chauffeur correspondent à quatre véhicules. Une période peut être laissée vide. Une période renseignée doit comporter un départ et un retour strictement postérieur, en heure suisse.

Le devis conserve les dates. Le formulaire « Créer un rendez-vous depuis cette fiche » les reprend avec le véhicule. Elles sont également modifiables dans la fiche de devis, l’ajout manuel et les informations du rendez-vous.

Les rendez-vous confirmés ou de statut historique `modified`, dont la période couvre l’heure courante, déterminent la disponibilité. Une demande ou une proposition en attente ne bloque pas le camion. Les périodes qui se chevauchent ou s’enchaînent sont regroupées pour afficher la fin réelle de l’indisponibilité.

Chaque fiche publique affiche « Disponible » ou « Réservé jusqu’au… ». Une requête partagée pour les quatre fiches actualise les données toutes les minutes, au retour sur l’onglet et à l’échéance d’une réservation active. Une erreur de lecture produit un état neutre « Disponibilité à confirmer ».

L’API publique expose uniquement les identifiants des quatre camions et les fins d’indisponibilité. Les données clients restent dans les API authentifiées.

## Mise en service

1. Tester la branche et faire valider l’affichage.
2. Avant la fusion, appliquer `migrations/2026-12-22_periodes-location-camions.sql` à la base de production autorisée. Cette migration ajoute deux colonnes facultatives aux devis et deux aux rendez-vous, ainsi qu’un index.
3. Les anciennes lignes gardent une période vide. Renseigner les catégories de camion et périodes des locations déjà confirmées avant de s’appuyer sur l’affichage public.
4. Fusionner après validation. Vérifier la création d’un devis avec et sans période, sa conversion en rendez-vous et l’affichage du véhicule, puis une modification et une annulation.

Le mode preview exige `TEST_DATABASE_URL` et cible la base de test. Les confirmations de rendez-vous manuels et les synchronisations Google Calendar y sont désactivées par les protections existantes. Les envois publics de devis conservent la redirection vers `PREVIEW_EMAIL_TO`.
