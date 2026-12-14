/**
 * Each budget line's name as the plan shows it.
 *
 * Responsibility: one table, so the budget split on the page, the edit notes ("Food and drinks:
 * ₹60,000 → ₹82,286") and anything else that names a line say the same words. Boundary: words
 * only; the sentence-case labels used inside sentences are event-types.ts's CATEGORY_LABELS.
 */
import type { BudgetCategory } from '../schemas/planner.js';

export const BUDGET_LINE_NAMES: Readonly<Record<BudgetCategory, string>> = {
  venue: 'Venue',
  food: 'Food and drinks',
  decor: 'Decor',
  entertainment: 'Entertainment',
  logistics: 'Logistics',
  printing_gifts: 'Printing and gifts',
  contingency: 'Contingency (spare money)',
};
