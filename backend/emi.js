// EMI loan maths (monthly reducing balance, like Indian banks).
// Kept in sync with frontend src/app/services/emi-calc.ts — same rules, same results.
//
// A loan's state is replayed from its terms + entries, in order:
//   emi        – one monthly EMI paid
//   prepayment – extra principal you paid (reduce tenure or EMI)
//   credit     – principal reduced by someone else, e.g. PMAY subsidy (no expense)
//   rate       – floating rate changed (keep EMI -> tenure changes, or keep tenure -> EMI changes)
//   sync       – "match my bank": outstanding, rate, EMI, EMIs left (and optionally next due date,
//                EMIs paid so far, interest paid so far) exactly as the bank shows them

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

/** One EMI month at the state's current rate. */
function emiStep(state) {
  const r = state.rate / 12 / 100;
  const interest = round2(state.balance * r);
  const lastMonth = state.remaining <= 1;
  const payment = lastMonth ? round2(state.balance + interest) : Math.min(state.emi, round2(state.balance + interest));
  const principal = round2(payment - interest);
  return { payment, interest, principal, balance: round2(Math.max(0, state.balance - principal)) };
}

/** Total interest still to pay if nothing changes from this state. */
function futureInterest(state) {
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

/** Lowers principal (prepayment or credit), then shrinks tenure or EMI. */
function applyReduction(state, amount, mode) {
  const pay = Math.min(amount, state.balance);
  state.balance = round2(state.balance - pay);
  state.principalPaid = round2(state.principalPaid + pay);
  if (state.balance <= 0) {
    state.balance = 0;
    state.remaining = 0;
  } else if (mode === 'reduce_emi') {
    state.emi = emiFor(state.balance, state.rate, state.remaining);
  } else {
    state.remaining = monthsFor(state.balance, state.emi, state.rate);
  }
  return pay;
}

function replay(loan) {
  const state = {
    balance: round2(loan.principal),
    emi: emiFor(loan.principal, loan.annualRate, loan.tenureMonths),
    remaining: loan.tenureMonths,
    rate: loan.annualRate,
    emisPaid: 0,
    interestPaid: 0,
    principalPaid: 0,
    prepaid: 0,
    credited: 0,
    /** Interest saved by prepayments/credits, measured when each was made. */
    saved: 0,
    /** Next-due date = anchorDate + (emisPaid - anchorPaid) months. */
    anchorDate: loan.startDate,
    anchorPaid: 0,
    syncedAt: null
  };

  const payEmi = () => {
    const s = emiStep(state);
    state.balance = s.balance;
    state.remaining = Math.max(0, state.remaining - 1);
    state.emisPaid += 1;
    state.interestPaid = round2(state.interestPaid + s.interest);
    state.principalPaid = round2(state.principalPaid + s.principal);
    if (state.balance === 0) state.remaining = 0;
  };

  for (let i = 0; i < (loan.emisPaidBefore || 0) && state.balance > 0; i++) payEmi();

  for (const e of loan.entries || []) {
    if (e.kind === 'sync') {
      state.balance = round2(e.balance);
      state.rate = e.rate;
      state.emi = e.emi;
      state.remaining = e.remaining;
      if (e.emisPaid !== undefined && e.emisPaid !== null) state.emisPaid = e.emisPaid;
      if (e.interestPaid !== undefined && e.interestPaid !== null) state.interestPaid = round2(e.interestPaid);
      state.principalPaid = round2(Math.max(0, loan.principal - state.balance));
      if (e.nextDue) {
        state.anchorDate = e.nextDue;
        state.anchorPaid = state.emisPaid;
      }
      state.syncedAt = e.date;
      if (state.balance <= 0) { state.balance = 0; state.remaining = 0; }
      continue;
    }
    if (state.balance <= 0) continue;

    if (e.kind === 'emi') {
      payEmi();
    } else if (e.kind === 'prepayment' || e.kind === 'credit') {
      const before = futureInterest(state);
      const paid = applyReduction(state, e.amount, e.mode || 'reduce_tenure');
      state.saved = round2(state.saved + Math.max(0, before - futureInterest(state)));
      if (e.kind === 'prepayment') state.prepaid = round2(state.prepaid + paid);
      else state.credited = round2(state.credited + paid);
    } else if (e.kind === 'rate') {
      state.rate = e.rate;
      if (e.mode === 'keep_tenure') state.emi = emiFor(state.balance, state.rate, state.remaining);
      else state.remaining = monthsFor(state.balance, state.emi, state.rate);
    }
  }

  return state;
}

/** The amount of the next EMI from a replayed state. */
function nextEmiAmount(state) {
  if (state.balance <= 0) return 0;
  return emiStep(state).payment;
}

module.exports = { emiFor, monthsFor, emiStep, futureInterest, replay, nextEmiAmount, round2 };
