import type { ExpenseCategory } from '../data/types';
import i18n from '../i18n';

/** In the order the add form shows them: the big monthly ones first. */
export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['rent', 'salary', 'coach', 'electricity', 'fuel', 'water', 'equipment', 'repairs', 'marketing', 'stock', 'other'];

/** "on the 1st" / "လစဉ် ၁ ရက်" */
export const dayOfMonthText = (day: number) => i18n.t('expenses.onDay', { day });

/** A day of the month a monthly cost can have: 29–31 become 28, so every month has it. */
export const monthlyDay = (date: string) => Math.min(28, Number(date.slice(8, 10)) || 1);
