export type TeamId = 'ketchup' | 'mayo';

export type QuestionCategory =
  | 'nuggets'
  | 'sel-ou-poivre'
  | 'menus'
  | 'addition'
  | 'burger-de-la-mort';

export interface Question {
  id: string;
  category: QuestionCategory;
  prompt: string;
  options: string[];
  correctOption: number;
  sourceLabel: string;
  sourceUrl: string;
}

export interface Game {
  id: string;
  name: string;
  category: QuestionCategory;
  description: string;
  miams: number;
  jingleUrl: string;
  jingleLabel: string;
  final?: boolean;
}

export type Scores = Record<TeamId, number>;

export interface Participant {
  name: string;
  team: TeamId;
}

export type FinalResult = 'grand' | 'petit' | 'rate' | null;
