import { T } from './i18n.ts'
export interface Food {
  updatedAt?: number;
  id: number;
  name: string;
  unit: number;
  portionLabel?: string;
  calories: number;
  proteins: number;
  fats: number;
  carbs: number;
  category: string;
}

export interface RecipeIngredient {
  name: string;
  quantity: number;
  proteins: number;
  fats: number;
  carbs: number;
  calories: number;
}

export interface Recipe {
  updatedAt?: number;
  id?: number;
  name: string;
  servings?: number;
  totalWeight?: number;
  ingredients: RecipeIngredient[];
  per100g: { proteins: number; fats: number; carbs: number; calories: number };
}

export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export const MEAL_META: Record<MealType, { icon: string; label: string; tint: string }> = {
  breakfast: { icon: '🌅', label: T('Petit-déjeuner'), tint: '#ffd887' },
  lunch: { icon: '☀️', label: T('Déjeuner'), tint: '#ddfa76' },
  snack: { icon: '🍎', label: T('Collation'), tint: '#ffb79c' },
  dinner: { icon: '🌙', label: T('Dîner'), tint: '#bcb1fc' },
};

export const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export interface MealEntry {
  updatedAt?: number;
  id?: number;
  date: string;
  meal: MealType;
  foodId?: number;
  recipeId?: number;
  foodName: string;
  quantity: number;
  baseUnit: number;
  portionLabel?: string;
  proteins: number;
  fats: number;
  carbs: number;
  calories: number;
}

export interface HistoryEntry {
  updatedAt?: number;
  id?: number;
  date: string;
  proteins: number;
  fats: number;
  carbs: number;
  calories: number;
  notes?: string;
}

export interface WeightEntry {
  updatedAt?: number;
  id?: number;
  date: string;
  weight: number;
}

export interface OffProduct {
  id?: number
  name: string
  nameLower: string
  brands?: string
  calories: number
  proteins: number
  carbs: number
  fats: number
}

export interface UserProfile {
  updatedAt?: number;
  id?: number;
  birthDate: string;
  gender: 'male' | 'female';
  currentWeight: number;
  height: number;
  activityLevel: number;
  targetWeight?: number;
  goals: {
    calories: number;
    proteins: number;
    fats: number;
    carbs: number;
  };
}
