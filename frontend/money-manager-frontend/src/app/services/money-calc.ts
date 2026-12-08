import { Transaction } from './transaction.service';

export interface RepaymentEntry {
  _id?: string;
  amount: number;
  /** 'YYYY-MM-DD' */
  day: string;
  note?: string;
  /** True for old loans settled before partial repayments existed. */
  legacy?: boolean;
}

/**
 * All money maths lives here so the dashboard, borrowing popup and PDF
 * always agree. Plain functions, no Angular, easy to test.
 *
 * Rules:
 *  - Income / expense: real earning and spending.
 *  - Loans (type 'Borrowed') are NOT income or expense, they are debts:
 *      Borrowed Money -> cash comes IN now, goes OUT with each repayment.
 *      Lent Money     -> cash goes OUT now, comes back IN with each repayment.
 *    Repayments can be partial; what's left is the outstanding amount.
 *  - Cash balance = opening balance + every cash movement.
 *  - Net worth    = cash + portfolio + owed to you - you owe - bank loans outstanding.
 */

export type LoanDirection = 'borrowed' | 'lent';

export interface CashEvent {
  /** Calendar day the cash moved, 'YYYY-MM-DD'. */
  day: string;
  /** Signed: + money in, - money out. */
  amount: number;
  transaction: Transaction;
  kind: 'transaction' | 'repayment';
}

export interface MoneySummary {
  income: number;
  expense: number;
  /** Unsettled money others owe you. */
  owedToYou: number;
  /** Unsettled money you owe others. */
  youOwe: number;
  openingBalance: number;
  cashBalance: number;
  portfolioValue: number;
  /** Outstanding principal on EMI (bank) loans. */
  bankLoans: number;
  netWorth: number;
}

export interface PersonLoanSummary {
  personId: string | null;
  owedToYou: number;
  youOwe: number;
  /** + they owe you, - you owe them. */
  net: number;
  transactions: Transaction[];
}

/** Rounds to paise so float errors (0.1 + 0.2) never show up. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function isLoan(t: Transaction): boolean {
  return t.type === 'Borrowed';
}

export function loanDirection(t: Transaction): LoanDirection | null {
  if (!isLoan(t)) return null;
  return t.category === 'Lent Money' ? 'lent' : 'borrowed';
}

/** Cash effect on the transaction's own date (+ in, - out). */
export function cashEffect(t: Transaction): number {
  switch (t.type) {
    case 'income':
      return t.amount;
    case 'expense':
      return -t.amount;
    case 'Borrowed':
      return loanDirection(t) === 'lent' ? -t.amount : t.amount;
    default:
      return 0;
  }
}

/**
 * Transaction dates are saved as calendar dates (UTC midnight), so their
 * day is the UTC date part. Settlement times are real moments, so their
 * day is the user's local date.
 */
export function transactionDay(t: Transaction): string {
  return new Date(t.date).toISOString().slice(0, 10);
}

export function localDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today's date as 'YYYY-MM-DD' in the user's timezone (for form defaults). */
export function todayLocalISO(): string {
  return localDay(new Date());
}

/** Repayments of a loan, oldest first. Old flag-only settlements count as one full repayment. */
export function loanRepayments(t: Transaction): RepaymentEntry[] {
  if (!isLoan(t)) return [];
  const list = t.repayments || [];
  if (list.length === 0 && t.settled) {
    const day = t.settledAt ? localDay(new Date(t.settledAt)) : transactionDay(t);
    return [{ amount: t.amount, day, legacy: true }];
  }
  return list
    .map(r => ({ _id: r._id, amount: r.amount, day: new Date(r.date).toISOString().slice(0, 10), note: r.note }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function repaidAmount(t: Transaction): number {
  return round2(loanRepayments(t).reduce((sum, r) => sum + r.amount, 0));
}

/** What's still to be paid back on a loan (0 for non-loans). */
export function outstandingAmount(t: Transaction): number {
  if (!isLoan(t)) return 0;
  return round2(Math.max(0, t.amount - repaidAmount(t)));
}

export type LoanStatus = 'pending' | 'partial' | 'settled';

export function loanStatus(t: Transaction): LoanStatus {
  const left = outstandingAmount(t);
  if (left === 0) return 'settled';
  return left < t.amount ? 'partial' : 'pending';
}

/** Every cash movement, including loan repayments, oldest first. */
export function cashEvents(transactions: Transaction[]): CashEvent[] {
  const events: CashEvent[] = [];
  for (const t of transactions) {
    events.push({ day: transactionDay(t), amount: cashEffect(t), transaction: t, kind: 'transaction' });
    // A repayment reverses the loan's cash direction: lent -> money back in, borrowed -> money out
    const sign = cashEffect(t) > 0 ? -1 : 1;
    for (const r of loanRepayments(t)) {
      events.push({ day: r.day, amount: sign * r.amount, transaction: t, kind: 'repayment' });
    }
  }
  return events.sort((a, b) => a.day.localeCompare(b.day));
}

export function summarize(
  transactions: Transaction[],
  openingBalance = 0,
  portfolioValue = 0,
  bankLoans = 0
): MoneySummary {
  let income = 0, expense = 0, owedToYou = 0, youOwe = 0;

  for (const t of transactions) {
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') expense += t.amount;
    else if (isLoan(t)) {
      if (loanDirection(t) === 'lent') owedToYou += outstandingAmount(t);
      else youOwe += outstandingAmount(t);
    }
  }

  const flows = cashEvents(transactions).reduce((sum, e) => sum + e.amount, 0);
  const cashBalance = round2(openingBalance + flows);

  return {
    income: round2(income),
    expense: round2(expense),
    owedToYou: round2(owedToYou),
    youOwe: round2(youOwe),
    openingBalance: round2(openingBalance),
    cashBalance,
    portfolioValue: round2(portfolioValue),
    bankLoans: round2(bankLoans),
    netWorth: round2(cashBalance + portfolioValue + owedToYou - youOwe - bankLoans)
  };
}

/**
 * Opening balance needed so that today's cash equals `actualCash`.
 * Used when the user types in "this is what I have right now".
 */
export function openingBalanceFor(actualCash: number, transactions: Transaction[]): number {
  const flows = cashEvents(transactions).reduce((sum, e) => sum + e.amount, 0);
  return round2(actualCash - flows);
}

/** Cash at the end of each day that had a cash movement: 'YYYY-MM-DD' -> balance. */
export function dailyClosingBalances(transactions: Transaction[], openingBalance = 0): Map<string, number> {
  const result = new Map<string, number>();
  let running = openingBalance;
  for (const e of cashEvents(transactions)) {
    running += e.amount;
    result.set(e.day, round2(running));
  }
  return result;
}

/** Loans grouped per person, netting both directions. */
export function loansByPerson(transactions: Transaction[]): PersonLoanSummary[] {
  const groups = new Map<string | null, PersonLoanSummary>();

  for (const t of transactions) {
    if (!isLoan(t)) continue;
    const personId = t.person || null;
    let g = groups.get(personId);
    if (!g) {
      g = { personId, owedToYou: 0, youOwe: 0, net: 0, transactions: [] };
      groups.set(personId, g);
    }
    g.transactions.push(t);
    if (loanDirection(t) === 'lent') g.owedToYou += outstandingAmount(t);
    else g.youOwe += outstandingAmount(t);
  }

  return [...groups.values()].map(g => ({
    ...g,
    owedToYou: round2(g.owedToYou),
    youOwe: round2(g.youOwe),
    net: round2(g.owedToYou - g.youOwe)
  }));
}

// ---------- Portfolio ----------

export interface HoldingLike {
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  priceUpdatedAt?: string;
}

export interface HoldingStats {
  invested: number;
  value: number;
  profit: number;
  /** Profit as % of invested; null when nothing was invested. */
  profitPercent: number | null;
}

/** Prices older than this many days are flagged for an update. */
export const STALE_PRICE_DAYS = 7;

export function holdingStats(h: HoldingLike): HoldingStats {
  const invested = round2(h.buyPrice * h.quantity);
  const value = round2(h.currentPrice * h.quantity);
  const profit = round2(value - invested);
  return {
    invested,
    value,
    profit,
    profitPercent: invested > 0 ? round2((profit / invested) * 100) : null
  };
}

export function portfolioStats(holdings: HoldingLike[]): HoldingStats {
  const invested = round2(holdings.reduce((s, h) => s + h.buyPrice * h.quantity, 0));
  const value = round2(holdings.reduce((s, h) => s + h.currentPrice * h.quantity, 0));
  const profit = round2(value - invested);
  return {
    invested,
    value,
    profit,
    profitPercent: invested > 0 ? round2((profit / invested) * 100) : null
  };
}

/** Whole days since the price was last updated; null if never recorded. */
export function priceAgeDays(h: HoldingLike, now: Date = new Date()): number | null {
  if (!h.priceUpdatedAt) return null;
  const ms = now.getTime() - new Date(h.priceUpdatedAt).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

export function isPriceStale(h: HoldingLike, now: Date = new Date()): boolean {
  const age = priceAgeDays(h, now);
  return age === null || age >= STALE_PRICE_DAYS;
}
