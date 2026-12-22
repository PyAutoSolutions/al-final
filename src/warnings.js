// Compares what the ad says with what its own numbers give.
export function findWarnings(offer, result, claims) {
  const out = [];
  if (!result) return out;
  if (result.hasCash) {
    if (claims.noInterest && result.extra > result.cash * 0.01) out.push({ id: "noInterest" });
    if (result.extra < -0.5) out.push({ id: "cheaper" });
    if (claims.statedRate && result.effective !== null) {
      const ours = claims.statedRate.type === "apr" ? result.nominal : result.effective;
      const theirs = claims.statedRate.value;
      // Taxes and rounding move the rate a little; only flag big gaps.
      if (ours > theirs * 1.25 + 0.02) out.push({ id: "rate", type: claims.statedRate.type, theirs, ours });
    }
  }
  if (claims.statedTotal && result.total > claims.statedTotal * 1.01) {
    out.push({ id: "total", theirs: claims.statedTotal, ours: result.total });
  }
  return out;
}
