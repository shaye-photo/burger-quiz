export const GAME_CATEGORIES = ['nuggets', 'sel-ou-poivre', 'menus', 'addition'] as const;
export const FINAL_CATEGORY = 'burger-de-la-mort';
export const WINNING_SCORE = 25;
export const ROOM_CODE_LENGTH = 6;

export type GameCategory = typeof GAME_CATEGORIES[number];
export type TeamId = 'ketchup' | 'mayo';
export type Scores = Record<TeamId, number>;
export type FinalResult = 'grand' | 'petit' | 'rate';

const TEAMS: TeamId[] = ['ketchup', 'mayo'];
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function isGameCategory(value: unknown): value is GameCategory {
  return typeof value === 'string' && GAME_CATEGORIES.includes(value as GameCategory);
}

export function parseTeam(value: unknown): TeamId {
  if (value === 'ketchup' || value === 'mayo') return value;
  throw new Error('Choisissez Team Ketchup ou Team Mayo.');
}

export function cleanDisplayName(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Indiquez un pseudo.');
  const name = value.trim();
  if (name.length < 2 || name.length > 40) {
    throw new Error('Le pseudo doit contenir entre 2 et 40 caractères.');
  }
  return name;
}

export function otherTeam(team: TeamId): TeamId {
  return team === 'ketchup' ? 'mayo' : 'ketchup';
}

export function applyAnswerToScores(
  scores: Scores,
  team: TeamId,
  isCorrect: boolean,
  category: GameCategory,
): { scores: Scores; awardedTeam: TeamId | null; miams: number } {
  const miams = category === 'addition' ? 3 : 1;
  if (isCorrect) {
    return {
      scores: { ...scores, [team]: scores[team] + miams },
      awardedTeam: team,
      miams,
    };
  }

  if (category === 'sel-ou-poivre' || category === 'addition') {
    const awardedTeam = otherTeam(team);
    return {
      scores: { ...scores, [awardedTeam]: scores[awardedTeam] + miams },
      awardedTeam,
      miams,
    };
  }

  return { scores, awardedTeam: null, miams: 0 };
}

export function getNewWinner(previousScores: Scores, nextScores: Scores): TeamId | null {
  return TEAMS.find(
    (team) => previousScores[team] < WINNING_SCORE && nextScores[team] >= WINNING_SCORE,
  ) ?? null;
}

export function evaluateFinal(correctAnswers: number): FinalResult {
  if (correctAnswers === 10) return 'grand';
  if (correctAnswers >= 5) return 'petit';
  return 'rate';
}

export function generateRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return Array.from(bytes, (byte) => ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length]).join('');
}
