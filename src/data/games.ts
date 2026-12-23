import type { Game } from '../types';

export const GAMES: Game[] = [
  {
    id: 'nuggets',
    name: 'Nuggets',
    category: 'nuggets',
    description: 'Les questions classiques pour ouvrir l’appétit. Une bonne réponse rapporte 1 miam.',
    miams: 1,
    jingleUrl: 'https://www.youtube.com/watch?v=qWAV08S9b18',
    jingleLabel: 'Jingle Nuggets — Team Ketchup',
  },
  {
    id: 'sel-ou-poivre',
    name: 'Sel ou Poivre',
    category: 'sel-ou-poivre',
    description: 'Vrai ou faux à la vitesse grand V. En cas d’erreur, l’autre équipe marque.',
    miams: 1,
    jingleUrl: 'https://www.youtube.com/watch?v=YoI4QOzv_50',
    jingleLabel: 'Jingle Sel ou Poivre',
  },
  {
    id: 'menus',
    name: 'Menus',
    category: 'menus',
    description: 'Choisissez votre menu et défiez l’autre équipe sur les grandes marques de burgers.',
    miams: 1,
    jingleUrl: 'https://www.youtube.com/watch?v=FA5CSXIYUHQ',
    jingleLabel: 'Jingle Menus',
  },
  {
    id: 'addition',
    name: 'L’Addition',
    category: 'addition',
    description: 'Les questions les plus corsées rapportent 3 miams. Une erreur offre les points à l’adversaire.',
    miams: 3,
    jingleUrl: 'https://www.youtube.com/watch?v=klCvfT-n3vs',
    jingleLabel: 'L’Addition en vidéo YouTube',
  },
  {
    id: 'burger-de-la-mort',
    name: 'Burger de la Mort',
    category: 'burger-de-la-mort',
    description: 'Dix questions, aucune note, aucune répétition. Cinq bonnes réponses pour le Petit Burger, dix pour le Grand.',
    miams: 0,
    jingleUrl: 'https://www.youtube.com/watch?v=4liqT3MJrNg',
    jingleLabel: 'Jingle Burger de la Mort',
    final: true,
  },
];

export const TEAM_JINGLES = {
  ketchup: {
    url: 'https://www.youtube.com/watch?v=qWAV08S9b18',
    label: 'Écouter le jingle Ketchup',
  },
  mayo: {
    url: 'https://www.youtube.com/watch?v=aMQcrfrVxKs',
    label: 'Écouter le jingle Mayo',
  },
} as const;
