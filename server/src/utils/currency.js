const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/**
 * Formats a numeric amount in Indian Rupees (INR) using Indian digit grouping (e.g. ₹1,70,000).
 */
export function formatInr(amount) {
  return inrFormatter.format(Math.round(Number(amount) || 0));
}
