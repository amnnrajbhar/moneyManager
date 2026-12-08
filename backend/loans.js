const { round2 } = require('./validation');

// Loan repayment rules shared by the routes.

/** Old loans were settled with a flag only; turn that into one full repayment. */
function upgradeLegacySettlement(tx) {
  if (tx.type === 'Borrowed' && tx.settled && tx.repayments.length === 0) {
    tx.repayments.push({ amount: tx.amount, date: tx.settledAt || tx.date, note: '' });
  }
}

function repaidAmount(tx) {
  return round2(tx.repayments.reduce((sum, r) => sum + r.amount, 0));
}

function outstandingAmount(tx) {
  return round2(Math.max(0, tx.amount - repaidAmount(tx)));
}

/** Recompute settled / settledAt from the repayments. */
function refreshSettled(tx) {
  const fullyPaid = tx.repayments.length > 0 && outstandingAmount(tx) === 0;
  tx.settled = fullyPaid;
  tx.settledAt = fullyPaid
    ? new Date(Math.max(...tx.repayments.map(r => new Date(r.date).getTime())))
    : undefined;
}

module.exports = { upgradeLegacySettlement, repaidAmount, outstandingAmount, refreshSettled };
