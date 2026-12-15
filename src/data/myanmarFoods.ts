import type { Meal } from './types';

export interface QuickFood {
  en: string;
  my: string;
  kcal: number; // approximate, for one usual serving
  meals: Meal[];
}

/**
 * Common Myanmar foods with rough calories for one typical serving.
 * Shown as one-tap choices in the food log. Values are estimates; the UI says so.
 */
export const MYANMAR_FOODS: QuickFood[] = [
  { en: 'Mohinga', my: 'မုန့်ဟင်းခါး', kcal: 450, meals: ['breakfast'] },
  { en: 'Ohn no khao swè', my: 'အုန်းနို့ခေါက်ဆွဲ', kcal: 600, meals: ['breakfast', 'lunch'] },
  { en: 'Nan gyi thoke', my: 'နန်းကြီးသုပ်', kcal: 550, meals: ['breakfast', 'lunch'] },
  { en: 'Shan noodles', my: 'ရှမ်းခေါက်ဆွဲ', kcal: 550, meals: ['breakfast', 'lunch', 'dinner'] },
  { en: 'Palata with egg', my: 'ပလာတာ ကြက်ဥ', kcal: 500, meals: ['breakfast'] },
  { en: 'Htamin jin', my: 'ထမင်းချဉ်', kcal: 450, meals: ['lunch', 'dinner'] },
  { en: 'Rice + chicken curry', my: 'ထမင်း + ကြက်သားဟင်း', kcal: 700, meals: ['lunch', 'dinner'] },
  { en: 'Rice + pork curry', my: 'ထမင်း + ဝက်သားဟင်း', kcal: 800, meals: ['lunch', 'dinner'] },
  { en: 'Rice + fish curry', my: 'ထမင်း + ငါးဟင်း', kcal: 600, meals: ['lunch', 'dinner'] },
  { en: 'Fried rice', my: 'ထမင်းကြော်', kcal: 650, meals: ['breakfast', 'lunch', 'dinner'] },
  { en: 'Laphet thoke', my: 'လက်ဖက်သုပ်', kcal: 300, meals: ['lunch', 'snack'] },
  { en: 'Mont lin ma yar (6)', my: 'မုန့်လင်မယား (၆)', kcal: 250, meals: ['snack'] },
  { en: 'E kya kway (2)', my: 'အီကြာကွေး (၂)', kcal: 200, meals: ['breakfast', 'snack'] },
  { en: 'Laphet yay (tea)', my: 'လက်ဖက်ရည်', kcal: 150, meals: ['breakfast', 'snack'] },
  { en: 'Chicken breast (150 g)', my: 'ကြက်ရင်အုံသား (၁၅၀ ဂရမ်)', kcal: 250, meals: ['lunch', 'dinner'] },
  { en: 'Boiled eggs (2)', my: 'ကြက်ဥပြုတ် (၂)', kcal: 155, meals: ['breakfast', 'snack'] },
  { en: 'Banana', my: 'ငှက်ပျောသီး', kcal: 100, meals: ['snack', 'breakfast'] },
  { en: 'Avocado juice', my: 'ထောပတ်သီးဖျော်ရည်', kcal: 350, meals: ['snack'] },
];

/** Meal that fits the current time of day, used as the default in the food form. */
export const mealForNow = (d = new Date()): Meal => {
  const h = d.getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 17) return 'snack';
  return 'dinner';
};
