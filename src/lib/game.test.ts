import { describe, expect, it } from 'vitest';
import { applyAnswer, evaluateFinal, getNewWinner, scoreProgress } from './game';

const initialScores = { ketchup: 0, mayo: 0 };

describe('applyAnswer', () => {
  it('accorde les miams à la bonne équipe', () => {
    expect(applyAnswer(initialScores, 'ketchup', true, 1, 'nuggets')).toEqual({
      ketchup: 1,
      mayo: 0,
    });
  });

  it('transfère les miams en Sel ou Poivre en cas d’erreur', () => {
    expect(applyAnswer(initialScores, 'ketchup', false, 1, 'sel-ou-poivre')).toEqual({
      ketchup: 0,
      mayo: 1,
    });
  });

  it('transfère les 3 miams de Addition en cas d’erreur', () => {
    expect(applyAnswer(initialScores, 'mayo', false, 3, 'addition')).toEqual({
      ketchup: 3,
      mayo: 0,
    });
  });

  it('ne donne aucun point en cas d’erreur sur Nuggets ou Menus', () => {
    expect(applyAnswer(initialScores, 'ketchup', false, 1, 'nuggets')).toEqual(initialScores);
    expect(applyAnswer(initialScores, 'ketchup', false, 1, 'menus')).toEqual(initialScores);
  });
});

describe('getNewWinner', () => {
  it('détecte le franchissement des 25 miams', () => {
    const previousScores = { ketchup: 24, mayo: 10 };
    const nextScores = { ketchup: 25, mayo: 10 };
    expect(getNewWinner(previousScores, nextScores)).toBe('ketchup');
  });

  it('ne détecte pas un nouveau vainqueur si le score était déjà qualifié', () => {
    const scores = { ketchup: 25, mayo: 10 };
    expect(getNewWinner(scores, { ketchup: 26, mayo: 10 })).toBeNull();
  });
});

describe('evaluateFinal', () => {
  it('distingue le Grand, le Petit et l’échec', () => {
    expect(evaluateFinal(10)).toBe('grand');
    expect(evaluateFinal(5)).toBe('petit');
    expect(evaluateFinal(9)).toBe('petit');
    expect(evaluateFinal(4)).toBe('rate');
  });
});

describe('scoreProgress', () => {
  it('plafonne la progression à 100 %', () => {
    expect(scoreProgress(12)).toBe(48);
    expect(scoreProgress(30)).toBe(100);
  });
});
