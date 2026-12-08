// EMI loan maths (monthly reducing balance, like Indian banks).
// Kept in sync with frontend src/app/services/emi-calc.ts — same rules, same results.

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Monthly EMI for a principal, annual rate (%) and number of months. */
function emiFor(principal, annualRate, months) {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return round2(principal / months);
  const f = Math.pow(1 + r, months);
  return round2((principal * r * f) / (f - 1));
}

/** Months needed to clear a balance at a fixed EMI. */
function monthsFor(balance, emi, annualRate) {
  if (balance <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return Math.ceil(balance / emi);
  if (emi <= balance * r) return Infinity; // EMI doesn't even cover interest
  return Math.ceil(-Math.log(1 - (balance * r) / emi) / Math.log(1 + r) - 1e-9);
}

/** One EMI month: returns the payment split and new state. */
function emiStep(state, annualRate) {
  const r = annualRate / 12 / 100;
  const interest = round2(state.balance * r);
  const lastMonth = state.remaining <= 1;
  const payment = lastMonth ? round2(state.balance + interest) : Math.min(state.emi, round2(state.balance + interest));
  const principal = round2(payment - interest);
  return { payment, interest, principal, balance: round2(Math.max(0, state.balance - principal)) };
}

/**
 * Replays a loan's history: EMIs already paid before tracking, then every
 * recorded EMI and prepayment in order. Returns where the loan stands now.
 */
function replay(loan) {
  const rate = loan.annualRate;
  const state = {
    balance: round2(loan.principal),
    emi: emiFor(loan.principal, rate, loan.tenureMonths),
    remaining: loan.tenureMonths,
    emisPaid: 0,
    interestPaid: 0,
    principalPaid: 0,
    prepaid: 0
  };

  const payEmi = () => {
    const s = emiStep(state, rate);
    state.balance = s.balance;
    state.remaining = Math.max(0, state.remaining - 1);
    state.emisPaid += 1;
    state.interestPaid = round2(state.interestPaid + s.interest);
    state.principalPaid = round2(state.principalPaid + s.principal);
    if (state.balance === 0) state.remaining = 0;
    return s;
  };

  for (let i = 0; i < (loan.emisPaidBefore || 0) && state.balance > 0; i++) payEmi();

  for (const e of loan.entries || []) {
    if (state.balance <= 0) break;
    if (e.kind === 'emi') {
      payEmi();
    } else if (e.kind === 'prepayment') {
      const amount = Math.min(e.amount, state.balance);
      state.balance = round2(state.balance - amount);
      state.principalPaid = round2(state.principalPaid + amount);
      state.prepaid = round2(state.prepaid + amount);
      if (state.balance <= 0) {
        state.balance = 0;
        state.remaining = 0;
      } else if (e.mode === 'reduce_emi') {
        state.emi = emiFor(state.balance, rate, state.remaining);
      } else {
        state.remaining = monthsFor(state.balance, state.emi, rate);
      }
    }
  }

  return state;
}

/** The amount of the next EMI from a replayed state. */
function nextEmiAmount(state, annualRate) {
  if (state.balance <= 0) return 0;
  return emiStep(state, annualRate).payment;
}

module.exports = { emiFor, monthsFor, emiStep, replay, nextEmiAmount, round2 };
