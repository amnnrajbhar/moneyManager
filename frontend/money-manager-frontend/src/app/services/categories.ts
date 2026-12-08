/**
 * Category catalogue used by Quick Add, lists and the smart entry parser.
 * `name` is what's stored in the database (matches the old add-transaction form).
 */

export type EntryKind = 'expense' | 'income' | 'lent' | 'borrowed';

export interface CategoryDef {
  name: string;
  label: string;
  emoji: string;
  /** Tile background colour. */
  tint: string;
  kind: 'expense' | 'income';
  /** Words that point to this category in smart entry. */
  keywords: string[];
}

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  { name: 'Food & Dining', label: 'Food', emoji: '🍔', tint: '#ffedd5', kind: 'expense',
    keywords: ['food', 'lunch', 'dinner', 'breakfast', 'coffee', 'tea', 'chai', 'swiggy', 'zomato', 'restaurant', 'cafe', 'pizza', 'burger', 'snacks', 'meal'] },
  { name: 'Groceries', label: 'Groceries', emoji: '🛒', tint: '#dcfce7', kind: 'expense',
    keywords: ['grocery', 'groceries', 'vegetables', 'veggies', 'milk', 'fruits', 'blinkit', 'zepto', 'bigbasket', 'instamart', 'kirana', 'dmart'] },
  { name: 'Transportation', label: 'Travel local', emoji: '🚕', tint: '#e0f2fe', kind: 'expense',
    keywords: ['uber', 'ola', 'rapido', 'auto', 'cab', 'taxi', 'bus', 'metro', 'train', 'transport', 'parking', 'toll'] },
  { name: 'Fuel', label: 'Fuel', emoji: '⛽', tint: '#fee2e2', kind: 'expense',
    keywords: ['fuel', 'petrol', 'diesel', 'cng', 'gas station'] },
  { name: 'Shopping', label: 'Shopping', emoji: '🛍️', tint: '#fce7f3', kind: 'expense',
    keywords: ['shopping', 'amazon', 'flipkart', 'myntra', 'clothes', 'shoes', 'meesho', 'ajio'] },
  { name: 'Entertainment', label: 'Fun', emoji: '🎬', tint: '#ede9fe', kind: 'expense',
    keywords: ['movie', 'movies', 'cinema', 'pvr', 'game', 'games', 'concert', 'party', 'outing'] },
  { name: 'Bills & Utilities', label: 'Bills', emoji: '💡', tint: '#fef9c3', kind: 'expense',
    keywords: ['bill', 'bills', 'electricity', 'water', 'light bill', 'gas bill', 'utility', 'maintenance'] },
  { name: 'Rent', label: 'Rent', emoji: '🏠', tint: '#e0e7ff', kind: 'expense',
    keywords: ['rent', 'house rent', 'pg', 'hostel'] },
  { name: 'Healthcare', label: 'Health', emoji: '💊', tint: '#ffe4e6', kind: 'expense',
    keywords: ['doctor', 'medicine', 'medicines', 'pharmacy', 'hospital', 'health', 'clinic', 'gym'] },
  { name: 'Education', label: 'Education', emoji: '📚', tint: '#dbeafe', kind: 'expense',
    keywords: ['fees', 'course', 'books', 'tuition', 'college', 'school', 'exam', 'education'] },
  { name: 'Travel', label: 'Trips', emoji: '✈️', tint: '#cffafe', kind: 'expense',
    keywords: ['flight', 'hotel', 'trip', 'vacation', 'holiday', 'irctc', 'booking'] },
  { name: 'Insurance', label: 'Insurance', emoji: '🛡️', tint: '#e2e8f0', kind: 'expense',
    keywords: ['insurance', 'premium', 'lic', 'policy'] },
  { name: 'EMI', label: 'EMI', emoji: '🏦', tint: '#f1f5f9', kind: 'expense',
    keywords: ['emi', 'loan emi', 'installment', 'credit card'] },
  { name: 'Mobile Recharge', label: 'Recharge', emoji: '📱', tint: '#f3e8ff', kind: 'expense',
    keywords: ['recharge', 'mobile', 'jio', 'airtel', 'vi', 'prepaid', 'postpaid'] },
  { name: 'Internet', label: 'Internet', emoji: '🛜', tint: '#e0f2fe', kind: 'expense',
    keywords: ['internet', 'wifi', 'broadband', 'fiber'] },
  { name: 'Subscription', label: 'Subscriptions', emoji: '📺', tint: '#fae8ff', kind: 'expense',
    keywords: ['netflix', 'prime', 'hotstar', 'spotify', 'youtube', 'subscription', 'icloud', 'chatgpt'] },
  { name: 'Gift', label: 'Gift', emoji: '🎁', tint: '#ffe4e6', kind: 'expense',
    keywords: ['gift', 'present', 'donation', 'charity'] },
  { name: 'Other Expense', label: 'Other', emoji: '🧾', tint: '#f1f5f9', kind: 'expense',
    keywords: [] }
];

export const INCOME_CATEGORIES: CategoryDef[] = [
  { name: 'Salary', label: 'Salary', emoji: '💼', tint: '#dcfce7', kind: 'income',
    keywords: ['salary', 'paycheck', 'payroll', 'stipend'] },
  { name: 'Business', label: 'Business', emoji: '🏪', tint: '#fef3c7', kind: 'income',
    keywords: ['business', 'sales', 'shop income'] },
  { name: 'Freelance', label: 'Freelance', emoji: '💻', tint: '#e0f2fe', kind: 'income',
    keywords: ['freelance', 'client', 'project', 'invoice', 'gig'] },
  { name: 'Investment', label: 'Returns', emoji: '📈', tint: '#d1fae5', kind: 'income',
    keywords: ['dividend', 'interest', 'returns', 'profit'] },
  { name: 'Rental', label: 'Rental', emoji: '🏘️', tint: '#e0e7ff', kind: 'income',
    keywords: ['rental', 'tenant', 'rent received'] },
  { name: 'Bonus', label: 'Bonus', emoji: '🎉', tint: '#fce7f3', kind: 'income',
    keywords: ['bonus', 'incentive', 'reward', 'cashback'] },
  { name: 'Gift', label: 'Gift received', emoji: '🎁', tint: '#ffe4e6', kind: 'income',
    keywords: ['gift received', 'shagun'] },
  { name: 'Other Income', label: 'Other', emoji: '💰', tint: '#f1f5f9', kind: 'income',
    keywords: ['refund'] }
];

const LOAN_META = {
  'Lent Money': { emoji: '🤝', tint: '#dcfce7', label: 'Lent' },
  'Borrowed Money': { emoji: '🫴', tint: '#ffedd5', label: 'Borrowed' }
} as const;

/** Display info for any stored category name (falls back gracefully for old/custom names). */
export function categoryMeta(name: string, type?: string): { emoji: string; tint: string; label: string } {
  if (name in LOAN_META) return LOAN_META[name as keyof typeof LOAN_META];
  const list = type === 'income' ? [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES] : [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  const found = list.find(c => c.name === name);
  return found
    ? { emoji: found.emoji, tint: found.tint, label: found.label }
    : { emoji: type === 'income' ? '💰' : '🧾', tint: '#f1f5f9', label: name };
}

export function categoriesFor(kind: EntryKind): CategoryDef[] {
  if (kind === 'income') return INCOME_CATEGORIES;
  if (kind === 'expense') return EXPENSE_CATEGORIES;
  return [];
}

/** Stable colour for a person's avatar from their name. */
export function avatarColor(name: string): string {
  const palette = ['#007aff', '#34c759', '#ff9500', '#af52de', '#ff2d55', '#5856d6', '#30b0c7', '#00c7be', '#ff3b30'];
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// ---------------- Smart entry ----------------

export interface ParsedEntry {
  amount?: number;
  kind?: EntryKind;
  category?: string;
  personId?: string;
  note: string;
}

const LENT_WORDS = ['lent', 'lend', 'gave', 'given', 'udhar diya', 'paid for'];
const BORROWED_WORDS = ['borrowed', 'borrow', 'took', 'taken', 'udhar liya', 'from'];
const INCOME_WORDS = ['received', 'got', 'earned', 'income', 'credited'];

function hasWord(text: string, word: string): boolean {
  return new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(text);
}

/**
 * Understands short phrases like:
 *   "250 swiggy dinner"     -> expense 250, Food & Dining
 *   "salary 52k"            -> income 52000, Salary
 *   "lent 500 to ravi"      -> lent 500, person Ravi
 *   "borrowed 2,000 from amit for rent" -> borrowed 2000, person Amit
 */
export function parseQuickEntry(text: string, people: { _id?: string; name: string }[] = []): ParsedEntry {
  const raw = text.trim();
  const lower = raw.toLowerCase();
  const result: ParsedEntry = { note: raw };
  if (!raw) return result;

  // Amount: first number, allows 1,250.50 / 2k / 1.5k / 1L / ₹300
  const m = lower.match(/(?:₹|rs\.?\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|l|lakh|lac)?(?![a-z])/);
  if (m) {
    let n = Number(m[1].replace(/,/g, ''));
    const unit = m[2];
    if (unit === 'k') n *= 1000;
    else if (unit) n *= 100000;
    if (Number.isFinite(n) && n > 0) result.amount = Math.round(n * 100) / 100;
  }

  // Person (whole-word, longest name first so "Ravi Kumar" beats "Ravi")
  const person = [...people]
    .filter(p => p.name && p.name.trim().length >= 2)
    .sort((a, b) => b.name.length - a.name.length)
    .find(p => {
      const full = p.name.trim().toLowerCase();
      const first = full.split(/\s+/)[0];
      return hasWord(lower, full) || (first.length >= 3 && hasWord(lower, first));
    });
  if (person) result.personId = person._id;

  // Kind
  if (LENT_WORDS.some(w => hasWord(lower, w))) result.kind = 'lent';
  else if (BORROWED_WORDS.some(w => hasWord(lower, w)) && (person || hasWord(lower, 'borrowed') || hasWord(lower, 'borrow'))) result.kind = 'borrowed';

  // Category by keyword (expense first, then income)
  if (!result.kind) {
    const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
    let best: CategoryDef | undefined;
    let bestLen = 0;
    for (const c of all) {
      for (const k of c.keywords) {
        if (k.length > bestLen && hasWord(lower, k)) {
          best = c;
          bestLen = k.length;
        }
      }
    }
    if (best) {
      result.category = best.name;
      result.kind = best.kind;
    } else if (INCOME_WORDS.some(w => hasWord(lower, w))) {
      result.kind = 'income';
    }
  }

  // Note: the text without the amount
  const withoutAmount = m && m.index !== undefined
    ? raw.slice(0, m.index) + raw.slice(m.index + m[0].length)
    : raw;
  let note = withoutAmount;
  if (result.kind === 'lent' || result.kind === 'borrowed') {
    // "lent 500 to Ravi for phone" -> note "phone": drop loan words, the person and joining words
    const drop = [...LENT_WORDS, ...BORROWED_WORDS, 'to', 'for', 'rs', '₹'];
    if (person) drop.push(...person.name.toLowerCase().split(/\s+/));
    note = note.split(/\s+/).filter(w => !drop.includes(w.toLowerCase().replace(/[.,]/g, ''))).join(' ');
  }
  result.note = note.replace(/\s{2,}/g, ' ').trim();
  return result;
}
