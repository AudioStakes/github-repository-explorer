export function formatCompactCount(count: number): string {
  if (count < 1_000) return String(count);
  const divisor = count >= 1_000_000_000 ? 1_000_000_000 : count >= 1_000_000 ? 1_000_000 : 1_000;
  const suffix = divisor === 1_000_000_000 ? "b" : divisor === 1_000_000 ? "m" : "k";
  // Primer Counter selects a unit before rounding and uses no decimals for 100k–999,999.
  const precision = count >= 100_000 && count < 1_000_000 ? 1 : 10;
  return `${Math.round(count / (divisor / precision)) / precision}${suffix}`;
}
