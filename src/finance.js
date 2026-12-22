// All the money math. Pure functions: numbers in, numbers out.

// Payments per year for each frequency.
export const PER_YEAR = {
  daily: 365,
  weekly: 52,
  biweekly: 26, // every two weeks (common in English ads)
  quincenal: 24, // twice a month (common in Mexico)
  monthly: 12,
};

// What a series of n equal payments is worth today at rate r per period.
export function presentValue(payment, n, r) {
  if (r === 0) return payment * n;
  return (payment * (1 - Math.pow(1 + r, -n))) / r;
}

// Finds the rate per period that makes the payments worth exactly what you
// received. There is no formula for it, so we search by halving a range:
// if the payments are still worth more than the loan, the rate is higher.
export function ratePerPeriod(received, payment, n) {
  if (!(received > 0) || !(payment > 0) || !(n > 0)) return null;
  if (payment * n <= received + 1e-9) return 0;
  let low = 0;
  let high = 1;
  while (presentValue(payment, n, high) > received) {
    high *= 2;
    if (high > 1e6) return null;
  }
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    if (presentValue(payment, n, mid) > received) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

// offer = { cash, payment, count, frequency, down, fees, extraPerPayment }
export function analyze(offer) {
  const cash = Number(offer.cash) || 0;
  const down = Number(offer.down) || 0;
  const fees = Number(offer.fees) || 0;
  const payment = (Number(offer.payment) || 0) + (Number(offer.extraPerPayment) || 0);
  const count = Math.round(Number(offer.count) || 0);
  const perYear = PER_YEAR[offer.frequency];

  if (!(payment > 0) || !(count > 0) || !perYear) return null;

  const total = down + fees + payment * count;
  const result = { total, payment, count, perYear, years: count / perYear, hasCash: cash > 0 };
  if (!(cash > 0)) return result;

  const extra = total - cash;
  // What is left to cover after the money you hand over on day one.
  const owed = Math.max(0, cash - down);
  const received = cash - down - fees;
  const rate = ratePerPeriod(received, payment, count);

  // If each payment first covered the item, this many payments would do it.
  const paymentsForItem = Math.min(count, Math.ceil(owed / payment - 1e-9));

  return {
    ...result,
    cash,
    extra,
    times: total / cash,
    paymentsForItem,
    paymentsForCredit: count - paymentsForItem,
    // Yearly rates. "effective" compounds, as Mexico's CAT does.
    nominal: rate === null ? null : rate * perYear,
    effective: rate === null ? null : Math.pow(1 + rate, perYear) - 1,
    // Saving the same amount at the same pace, starting with the down payment.
    paymentsToSave: Math.ceil(owed / payment - 1e-9),
  };
}
