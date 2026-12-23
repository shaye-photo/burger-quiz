import type { FinalResult, QuestionCategory, Scores, TeamId } from '../types';

export const WINNING_SCORE = 25;

export const TEAMS: TeamId[] = ['ketchup', 'mayo'];

export function otherTeam(team: TeamId): TeamId {
  return team === 'ketchup' ? 'mayo' : 'ketchup';
}

export function applyAnswer(
  scores: Scores,
  team: TeamId,
  isCorrect: boolean,
  miams: number,
  category: QuestionCategory,
): Scores {
  if (isCorrect) {
    return { ...scores, [team]: scores[team] + miams };
  }

  if (category === 'sel-ou-poivre' || category === 'addition') {
    const rival = otherTeam(team);
    return { ...scores, [rival]: scores[rival] + miams };
  }

  return scores;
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

export function scoreProgress(score: number): number {
  return Math.min(100, Math.round((score / WINNING_SCORE) * 100));
}
