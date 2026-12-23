# Burger Quiz

Application web responsive inspirée du format Burger Quiz : Team Ketchup contre Team Mayo, des épreuves jusqu’au Burger de la Mort et des jingles YouTube pour lancer chaque jeu.

## Modes de jeu

- **Mode local** : choix du pseudo et de l’équipe, scores en miams avec objectif de 25 miams, sauvegardés sur l’appareil.
- **Mode en ligne** : authentification anonyme Supabase, création ou rejointe d’une salle avec code, participants synchronisés en Realtime et scores calculés par la Edge Function.
- Épreuves Nuggets, Sel ou Poivre, Menus, L’Addition et Burger de la Mort.
- Liens YouTube vers les jingles et les vidéos des épreuves.
- 31 questions originales avec réponses et sources web.
- Épreuve finale avec candidat désigné : 5 bonnes réponses pour le Petit Burger de la Mort, 10 pour le Grand.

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

Sans configuration Supabase, l’application utilise le mode local. Avec `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, elle ouvre le mode en ligne. Un bouton permet de basculer entre les deux modes.

## Questions et sources

La base locale se trouve dans `src/data/questions.ts`. Les questions sont originales et s’appuient notamment sur :

- [Guinness World Records — plus grand hamburger](https://www.guinnessworldrecords.com/world-records/largest-hamburger)
- [Guinness World Records — plus grand steak de hamburger](https://www.guinnessworldrecords.com/world-records/largest-hamburger-patty)
- [HISTORY — apparition du Big Mac](https://www.history.com/this-day-in-history/april-22/big-mac-introduced)
- [Règles de référence du Burger Quiz](https://www.regledujeu.fr/burger-quiz/)

Le fichier CSV que vous fournirez plus tard pourra remplacer cette base sans modifier l’interface.

## Configuration Supabase en ligne

Le projet Supabase fourni est `https://erhljedyoblbzgqbylsl.supabase.co`. Utilisez ce projet uniquement pour Burger Quiz et vérifiez qu’il est distinct de votre autre application.

1. Dans Supabase, activez la connexion anonyme dans **Authentication → Providers**.
2. Exécutez `supabase/schema.sql`, puis `supabase/migrations/20261223000000_burger_quiz_multiplayer.sql` dans l’éditeur SQL. Vous pouvez aussi utiliser le CLI Supabase avec vos migrations.
3. Insérez les questions dans `burger_quiz_questions` avec `active = true`, y compris les questions de la catégorie `burger-de-la-mort`.
4. Copiez `.env.example` vers `.env.local` et renseignez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
5. Déployez la Edge Function `supabase/functions/game-action` avec le CLI Supabase. La fonction utilise les variables serveur `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` fournies par Supabase.
6. Activez Realtime pour le projet. La migration ajoute les sessions et participants à la publication `supabase_realtime`.

Ne jamais mettre la clé `service_role` dans le frontend ni la committer. La migration retire les lectures directes de la table des questions depuis les clients et expose une vue publique sans `correct_option`. Les écritures passent par la Edge Function, qui authentifie l’utilisateur et applique les scores côté serveur.

Le schéma et la Edge Function n’ont pas été appliqués ou déployés depuis cet environnement : seul l’URL du projet était disponible, sans accès d’administration Supabase.
