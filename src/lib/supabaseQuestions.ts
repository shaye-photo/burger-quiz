import type { Question, QuestionCategory } from '../types';
import { supabase } from './supabase';

const CATEGORIES: QuestionCategory[] = [
  'nuggets',
  'sel-ou-poivre',
  'menus',
  'addition',
  'burger-de-la-mort',
];

interface SupabaseQuestionRow {
  id: string;
  category: string;
  prompt: string;
  options: unknown;
  correct_option: number;
  source_label: string;
  source_url: string;
}

function isQuestionCategory(value: unknown): value is QuestionCategory {
  return typeof value === 'string' && CATEGORIES.includes(value as QuestionCategory);
}

export function parseSupabaseQuestions(rows: unknown): Question[] {
  if (!Array.isArray(rows)) return [];

  return rows.flatMap((row): Question[] => {
    if (typeof row !== 'object' || row === null) return [];

    const candidate = row as Partial<SupabaseQuestionRow>;
    if (
      typeof candidate.id !== 'string' ||
      !isQuestionCategory(candidate.category) ||
      typeof candidate.prompt !== 'string' ||
      !Array.isArray(candidate.options) ||
      !candidate.options.every((option) => typeof option === 'string') ||
      typeof candidate.correct_option !== 'number' ||
      !Number.isInteger(candidate.correct_option) ||
      candidate.correct_option < 0 ||
      candidate.correct_option >= candidate.options.length ||
      typeof candidate.source_label !== 'string' ||
      typeof candidate.source_url !== 'string'
    ) {
      return [];
    }

    return [
      {
        id: candidate.id,
        category: candidate.category,
        prompt: candidate.prompt,
        options: candidate.options as string[],
        correctOption: candidate.correct_option,
        sourceLabel: candidate.source_label,
        sourceUrl: candidate.source_url,
      },
    ];
  });
}

export async function fetchSupabaseQuestions(): Promise<Question[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('burger_quiz_questions')
    .select('id, category, prompt, options, correct_option, source_label, source_url')
    .eq('active', true)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return parseSupabaseQuestions(data);
}
