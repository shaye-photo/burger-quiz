# Burger Quiz

Application web responsive inspirée du format Burger Quiz : Team Ketchup contre Team Mayo, des épreuves jusqu’au Burger de la Mort et des jingles YouTube pour lancer chaque jeu.

## Fonctionnalités de la première version

- Choix du pseudo et de l’équipe Ketchup ou Mayo.
- Scores en miams avec objectif de 25 miams.
- Épreuves Nuggets, Sel ou Poivre, Menus, L’Addition et Burger de la Mort.
- Liens YouTube vers les jingles et les vidéos des épreuves.
- 31 questions originales avec réponses et sources web.
- Épreuve finale : 5 bonnes réponses pour le Petit Burger de la Mort, 10 pour le Grand.
- Sauvegarde locale des scores sur l’appareil utilisé.

L’application utilise la base locale par défaut. Si les variables Supabase sont configurées, elle charge les questions actives depuis `burger_quiz_questions` et utilise la base locale en repli. Les scores restent locaux ; la connexion simultanée depuis des smartphones, tablettes et PC nécessite encore les politiques d’accès et la synchronisation des sessions.

## Développement local

```bash
npm install
npm run dev
```

Vérifications :

```bash
npm test
npm run build
```

## Questions et sources

La base initiale se trouve dans `src/data/questions.ts`. Les questions sont originales et s’appuient notamment sur :

- [Guinness World Records — plus grand hamburger](https://www.guinnessworldrecords.com/world-records/largest-hamburger)
- [Guinness World Records — plus grand steak de hamburger](https://www.guinnessworldrecords.com/world-records/largest-hamburger-patty)
- [HISTORY — apparition du Big Mac](https://www.history.com/this-day-in-history/april-22/big-mac-introduced)
- [Règles de référence du Burger Quiz](https://www.regledujeu.fr/burger-quiz/)

Le fichier CSV que vous fournirez plus tard pourra remplacer cette base sans modifier l’interface.

## Supabase

Le projet Supabase fourni est `https://erhljedyoblbzgqbylsl.supabase.co`. Le schéma `supabase/schema.sql` utilise des tables préfixées `burger_quiz_` pour éviter toute collision avec une autre application.

Pour préparer la base distante :

1. Ouvrir le projet Supabase concerné.
2. Exécuter `supabase/schema.sql` dans l’éditeur SQL.
3. Insérer au moins une question active dans `burger_quiz_questions`.
4. Copier `.env.example` vers `.env.local`.
5. Renseigner `VITE_SUPABASE_ANON_KEY` avec la clé anon du projet.

L’application fait uniquement des lectures Supabase pour les questions. Ne jamais mettre la clé `service_role` dans le frontend ni la committer. Le schéma active RLS et ne donne en lecture publique que les équipes et les questions. Les écritures, les sessions et les participants demanderont des politiques supplémentaires avant l’activation du multijoueur. Pour un multijoueur réel, l’évaluation des réponses devra être faite côté serveur afin de ne pas exposer les bonnes réponses.

Le schéma n’a pas été appliqué à distance depuis cet environnement : seul l’URL du projet était disponible, sans accès d’administration Supabase.
