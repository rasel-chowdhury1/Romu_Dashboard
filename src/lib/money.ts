// Payments are integer minor units: divide by the currency's own digits
// (EUR 9.99 = 999, JPY 1200 = 1200).
export const formatMoney = (minor: number, currency: string) => {
  try {
    const fmt = new Intl.NumberFormat("en-GB", { style: "currency", currency });
    return fmt.format(minor / 10 ** (fmt.resolvedOptions().maximumFractionDigits ?? 2));
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
};
