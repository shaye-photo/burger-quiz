import { describe, expect, it } from 'vitest';
import {
  applyAnswerToScores,
  evaluateFinal,
  generateRoomCode,
  getNewWinner,
  ROOM_CODE_LENGTH,
} from './burger-rules';

const initialScores = { ketchup: 0, mayo: 0 };

describe('applyAnswerToScores', () => {
  it('accorde les miams à l’équipe qui répond correctement', () => {
    expect(applyAnswerToScores(initialScores, 'ketchup', true, 'nuggets')).toEqual({
      scores: { ketchup: 1, mayo: 0 },
      awardedTeam: 'ketchup',
      miams: 1,
    });
  });

  it('transfère les miams en cas d’erreur sur Sel ou Poivre', () => {
    expect(applyAnswerToScores(initialScores, 'ketchup', false, 'sel-ou-poivre')).toEqual({
      scores: { ketchup: 0, mayo: 1 },
      awardedTeam: 'mayo',
      miams: 1,
    });
  });

  it('accorde 3 miams sur Addition', () => {
    expect(applyAnswerToScores(initialScores, 'mayo', true, 'addition').scores).toEqual({
      ketchup: 0,
      mayo: 3,
    });
  });
});

describe('getNewWinner', () => {
  it('détecte le franchissement des 25 miams', () => {
    expect(getNewWinner({ ketchup: 24, mayo: 4 }, { ketchup: 25, mayo: 4 })).toBe('ketchup');
  });

  it('ignore une équipe déjà qualifiée', () => {
    expect(getNewWinner({ ketchup: 25, mayo: 4 }, { ketchup: 26, mayo: 4 })).toBeNull();
  });
});

describe('evaluateFinal', () => {
  it('calcule le résultat final', () => {
    expect(evaluateFinal(10)).toBe('grand');
    expect(evaluateFinal(5)).toBe('petit');
    expect(evaluateFinal(4)).toBe('rate');
  });
});

describe('generateRoomCode', () => {
  it('genère un code de six caractères', () => {
    const code = generateRoomCode();
    expect(code).toHaveLength(ROOM_CODE_LENGTH);
    expect(code).toMatch(/^[A-Z2-9]+$/);
  });
});
