import { describe, expect, it } from 'vitest';
import { parseSupabaseQuestions } from './supabaseQuestions';

const validRow = {
  id: '6f3b0f2e-1111-4111-8111-111111111111',
  category: 'nuggets',
  prompt: 'Quelle est la capitale de la France ?',
  options: ['Paris', 'Lyon'],
  correct_option: 0,
  source_label: 'Source de test',
  source_url: 'https://example.com/source',
};

describe('parseSupabaseQuestions', () => {
  it('convertit une ligne Supabase valide', () => {
    expect(parseSupabaseQuestions([validRow])).toEqual([
      {
        id: validRow.id,
        category: 'nuggets',
        prompt: validRow.prompt,
        options: validRow.options,
        correctOption: 0,
        sourceLabel: validRow.source_label,
        sourceUrl: validRow.source_url,
      },
    ]);
  });

  it('ignore les lignes avec des données invalides', () => {
    const rows = [
      validRow,
      { ...validRow, id: 'options-invalides', options: ['Paris', 2] },
      { ...validRow, id: 'reponse-invalide', correct_option: 4 },
      { ...validRow, id: 'categorie-invalide', category: 'inconnue' },
    ];

    expect(parseSupabaseQuestions(rows)).toHaveLength(1);
  });

  it('retourne une liste vide pour une valeur qui n’est pas un tableau', () => {
    expect(parseSupabaseQuestions(null)).toEqual([]);
    expect(parseSupabaseQuestions({})).toEqual([]);
  });
});
