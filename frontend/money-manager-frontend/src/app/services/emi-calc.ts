/**
 * EMI loan maths (monthly reducing balance). Same rules as backend/emi.js,
 * so what you preview here is exactly what the server records.
 *
 * Entries, replayed in order:
 *   emi · prepayment (your money) · credit (e.g. PMAY subsidy, not your money)
 *   rate (floating rate change) · sync (match the bank's figures exactly)
 */

export type EmiLoanType = 'home' | 'car' | 'personal' | 'education' | 'gold' | 'other';
export type PrepayMode = 'reduce_tenure' | 'reduce_emi';
export type RateMode = 'keep_emi' | 'keep_tenure';

export interface EmiEntry {
  _id?: string;
  kind: 'emi' | 'prepayment' | 'credit' | 'rate' | 'sync';
  amount?: number;
  date: string;
  mode?: PrepayMode | RateMode;
  rate?: number;
  balance?: number;
  emi?: number;
  remaining?: number;
  emisPaid?: number;
  interestPaid?: number;
  nextDue?: string;
  transactionId?: string;
  note?: string;
}

export interface EmiLoan {
  _id?: string;
  name: string;
  type: EmiLoanType;
  lender?: string;
  principal: number;
  annualRate: number;
  tenureMonths: number;
  /** First EMI date. */
  startDate: string;
  emisPaidBefore: number;
  entries: EmiEntry[];
}

export interface LoanState {
  balance: number;
  emi: number;
  remaining: number;
  /** Current annual rate (changes with rate entries / syncs). */
  rate: number;
  emisPaid: number;
  interestPaid: number;
  principalPaid: number;
  prepaid: number;
  credited: number;
  /** Interest saved by prepayments and credits, measured when each was made. */
  saved: number;
  anchorDate: string;
  anchorPaid: number;
  syncedAt: string | null;
}

export interface ScheduleRow {
  number: number;
  date: Date;
  payment: number;
  interest: number;
  principal: number;
  balance: number;
}

export interface YearRow {
  year: number;
  principal: number;
  interest: number;
  balance: number;
}

export interface LoanSummary {
  state: LoanState;
  closed: boolean;
  nextEmi: number;
  /** How the next EMI splits. */
  nextInterest: number;
  nextPrincipal: number;
  nextDue: Date | null;
  overdueBy: number;
  endDate: Date | null;
  totalMonths: number;
  futureInterest: number;
  interestSaved: number;
  repaidPercent: number;
}

export interface PrepayOutcome {
  mode: PrepayMode;
  balance: number;
  emi: number;
  remaining: number;
  monthsSaved: number;
  emiDrop: number;
  interestSaved: number;
  endDate: Date | null;
}

export const LOAN_TYPES: { id: EmiLoanType; label: string; emoji: string; gradient: string }[] = [
  { id: 'home', label: 'Home', emoji: '🏠', gradient: 'linear-gradient(135deg,#0a84ff,#5e5ce6)' },
  { id: 'car', label: 'Car', emoji: '🚗', gradient: 'linear-gradient(135deg,#ff9f0a,#ff375f)' },
  { id: 'personal', label: 'Personal', emoji: '👤', gradient: 'linear-gradient(135deg,#bf5af2,#5e5ce6)' },
  { id: 'education', label: 'Education', emoji: '🎓', gradient: 'linear-gradient(135deg,#30d158,#00a8a8)' },
  { id: 'gold', label: 'Gold', emoji: '🪙', gradient: 'linear-gradient(135deg,#ffd60a,#ff9f0a)' },
  { id: 'other', label: 'Other', emoji: '📄', gradient: 'linear-gradient(135deg,#8e8e93,#48484a)' }
];

export function loanTypeMeta(type: EmiLoanType) {
  return LOAN_TYPES.find(t => t.id === type) || LOAN_TYPES[LOAN_TYPES.length - 1];
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function emiFor(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return round2(principal / months);
  const f = Math.pow(1 + r, months);
  return round2((principal * r * f) / (f - 1));
}

export function monthsFor(balance: number, emi: number, annualRate: number): number {
  if (balance <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return Math.ceil(balance / emi);
  if (emi <= balance * r) return Infinity;
  return Math.ceil(-Math.log(1 - (balance * r) / emi) / Math.log(1 + r) - 1e-9);
}

type StepState = Pick<LoanState, 'balance' | 'emi' | 'remaining' | 'rate'>;

function emiStep(state: StepState) {
  const r = state.rate / 12 / 100;
  const interest = round2(state.balance * r);
  const lastMonth = state.remaining <= 1;
  const payment = lastMonth ? round2(state.balance + interest) : Math.min(state.emi, round2(state.balance + interest));
  const principal = round2(payment - interest);
  return { payment, interest, principal, balance: round2(Math.max(0, state.balance - principal)) };
}

export function futureInterest(state: StepState): number {
  const s = { balance: state.balance, emi: state.emi, remaining: state.remaining, rate: state.rate };
  let total = 0;
  for (let n = 0; s.balance > 0 && n < 600; n++) {
    const step = emiStep(s);
    total += step.interest;
    s.balance = step.balance;
    s.remaining = Math.max(0, s.remaining - 1);
  }
  return round2(total);
}

function applyReduction(s: LoanState, amount: number, mode: PrepayMode): number {
  const pay = Math.min(amount, s.balance);
  s.balance = round2(s.balance - pay);
  s.principalPaid = round2(s.principalPaid + pay);
  if (s.balance <= 0) {
    s.balance = 0;
    s.remaining = 0;
  } else if (mode === 'reduce_emi') {
    s.emi = emiFor(s.balance, s.rate, s.remaining);
  } else {
    s.remaining = monthsFor(s.balance, s.emi, s.rate);
  }
  return pay;
}

/** Where a loan stands after its recorded history. */
export function replay(loan: Pick<EmiLoan, 'principal' | 'annualRate' | 'tenureMonths' | 'emisPaidBefore' | 'entries' | 'startDate'>): LoanState {
  const s: LoanState = {
    balance: round2(loan.principal),
    emi: emiFor(loan.principal, loan.annualRate, loan.tenureMonths),
    remaining: loan.tenureMonths,
    rate: loan.annualRate,
    emisPaid: 0, interestPaid: 0, principalPaid: 0, prepaid: 0, credited: 0, saved: 0,
    anchorDate: loan.startDate,
    anchorPaid: 0,
    syncedAt: null
  };
  const payEmi = () => {
    const step = emiStep(s);
    s.balance = step.balance;
    s.remaining = Math.max(0, s.remaining - 1);
    s.emisPaid += 1;
    s.interestPaid = round2(s.interestPaid + step.interest);
    s.principalPaid = round2(s.principalPaid + step.principal);
    if (s.balance === 0) s.remaining = 0;
  };
  for (let i = 0; i < (loan.emisPaidBefore || 0) && s.balance > 0; i++) payEmi();

  for (const e of loan.entries || []) {
    if (e.kind === 'sync') {
      s.balance = round2(e.balance ?? 0);
      s.rate = e.rate ?? s.rate;
      s.emi = e.emi ?? s.emi;
      s.remaining = e.remaining ?? s.remaining;
      if (e.emisPaid !== undefined && e.emisPaid !== null) s.emisPaid = e.emisPaid;
      if (e.interestPaid !== undefined && e.interestPaid !== null) s.interestPaid = round2(e.interestPaid);
      s.principalPaid = round2(Math.max(0, loan.principal - s.balance));
      if (e.nextDue) {
        s.anchorDate = e.nextDue;
        s.anchorPaid = s.emisPaid;
      }
      s.syncedAt = e.date;
      if (s.balance <= 0) { s.balance = 0; s.remaining = 0; }
      continue;
    }
    if (s.balance <= 0) continue;

    if (e.kind === 'emi') {
      payEmi();
    } else if (e.kind === 'prepayment' || e.kind === 'credit') {
      const before = futureInterest(s);
      const paid = applyReduction(s, e.amount || 0, (e.mode as PrepayMode) || 'reduce_tenure');
      s.saved = round2(s.saved + Math.max(0, before - futureInterest(s)));
      if (e.kind === 'prepayment') s.prepaid = round2(s.prepaid + paid);
      else s.credited = round2(s.credited + paid);
    } else if (e.kind === 'rate') {
      s.rate = e.rate ?? s.rate;
      if (e.mode === 'keep_tenure') s.emi = emiFor(s.balance, s.rate, s.remaining);
      else s.remaining = monthsFor(s.balance, s.emi, s.rate);
    }
  }
  return s;
}

/** UTC month arithmetic on calendar dates (keeps the EMI day; clamps 31st -> 30th etc.). */
export function addMonths(date: Date | string, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
}

/** The remaining EMIs from a state, month by month. */
export function futureSchedule(state: LoanState, firstDate: Date | null): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  const s = { balance: state.balance, emi: state.emi, remaining: state.remaining, rate: state.rate };
  let n = 0;
  while (s.balance > 0 && n < 600) {
    const step = emiStep(s);
    s.balance = step.balance;
    s.remaining = Math.max(0, s.remaining - 1);
    rows.push({
      number: state.emisPaid + n + 1,
      date: firstDate ? addMonths(firstDate, n) : new Date(),
      payment: step.payment,
      interest: step.interest,
      principal: step.principal,
      balance: step.balance
    });
    n++;
  }
  return rows;
}

export function yearly(rows: ScheduleRow[]): YearRow[] {
  const map = new Map<number, YearRow>();
  for (const r of rows) {
    const y = r.date.getUTCFullYear();
    const row = map.get(y) || { year: y, principal: 0, interest: 0, balance: 0 };
    row.principal = round2(row.principal + r.principal);
    row.interest = round2(row.interest + r.interest);
    row.balance = r.balance;
    map.set(y, row);
  }
  return [...map.values()];
}

export function nextDueDate(state: LoanState): Date {
  return addMonths(state.anchorDate, state.emisPaid - state.anchorPaid);
}

export function summarizeLoan(loan: EmiLoan, today: Date = new Date()): LoanSummary {
  const state = replay(loan);
  const closed = state.balance <= 0;
  const nextDue = closed ? null : nextDueDate(state);
  const rows = closed ? [] : futureSchedule(state, nextDue);
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const overdueBy = nextDue ? Math.max(0, Math.floor((todayUtc - nextDue.getTime()) / 86_400_000)) : 0;
  const first = rows[0];

  return {
    state,
    closed,
    nextEmi: first ? first.payment : 0,
    nextInterest: first ? first.interest : 0,
    nextPrincipal: first ? first.principal : 0,
    nextDue,
    overdueBy,
    endDate: rows.length ? rows[rows.length - 1].date : null,
    totalMonths: state.emisPaid + rows.length,
    futureInterest: round2(rows.reduce((s, r) => s + r.interest, 0)),
    interestSaved: state.saved,
    repaidPercent: loan.principal > 0 ? Math.min(100, round2((state.principalPaid / loan.principal) * 100)) : 0
  };
}

/** What a prepayment (or subsidy credit) would do, for both choices. */
export function previewPrepayment(loan: EmiLoan, amount: number): PrepayOutcome[] {
  const now = replay(loan);
  const nextDue = nextDueDate(now);
  const baseRows = futureSchedule(now, nextDue);
  const baseInterest = baseRows.reduce((s, r) => s + r.interest, 0);

  return (['reduce_tenure', 'reduce_emi'] as PrepayMode[]).map(mode => {
    const s = { ...now };
    applyReduction(s, amount, mode);
    const rows = futureSchedule(s, nextDue);
    const interest = rows.reduce((sum, r) => sum + r.interest, 0);
    return {
      mode,
      balance: s.balance,
      emi: s.emi,
      remaining: rows.length,
      monthsSaved: Math.max(0, baseRows.length - rows.length),
      emiDrop: round2(Math.max(0, now.emi - s.emi)),
      interestSaved: round2(Math.max(0, baseInterest - interest)),
      endDate: rows.length ? rows[rows.length - 1].date : null
    };
  });
}

/** What a floating-rate change does: either the tenure or the EMI moves. */
export function previewRateChange(loan: EmiLoan, newRate: number): { mode: RateMode; emi: number; remaining: number; endDate: Date | null; possible: boolean }[] {
  const now = replay(loan);
  const nextDue = nextDueDate(now);
  return (['keep_emi', 'keep_tenure'] as RateMode[]).map(mode => {
    const s = { ...now, rate: newRate };
    if (mode === 'keep_tenure') s.emi = emiFor(s.balance, newRate, s.remaining);
    else s.remaining = monthsFor(s.balance, s.emi, newRate);
    const possible = Number.isFinite(s.remaining);
    const rows = possible ? futureSchedule(s, nextDue) : [];
    return { mode, emi: s.emi, remaining: rows.length, endDate: rows.length ? rows[rows.length - 1].date : null, possible };
  });
}

/** Fills in EMI or EMIs-left for a bank sync (same rules as the server). */
export function resolveSync(balance: number, rate: number, emi: number | null, remaining: number | null, currentEmi: number): { emi: number; remaining: number } | null {
  if (balance <= 0) return { emi: 0, remaining: 0 };
  let e = emi, n = remaining;
  if (e === null && n === null) e = currentEmi;
  if (e === null) e = emiFor(balance, rate, n!);
  if (n === null) n = monthsFor(balance, e, rate);
  if (!Number.isFinite(n) || n < 1) return null;
  return { emi: e, remaining: n };
}

/** Whole months between the first EMI date and today (to pre-fill "EMIs already paid"). */
export function monthsElapsed(startDate: string, today: Date = new Date()): number {
  const s = new Date(startDate);
  let months = (today.getFullYear() - s.getUTCFullYear()) * 12 + (today.getMonth() - s.getUTCMonth());
  if (today.getDate() >= s.getUTCDate()) months += 1; // this month's EMI already due
  return Math.max(0, months);
}

export function formatTenure(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y && m) return `${y}y ${m}m`;
  if (y) return `${y} ${y === 1 ? 'yr' : 'yrs'}`;
  return `${m} mo`;
}
