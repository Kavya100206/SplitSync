// Non-currency value parsing + relative-date formatting.
//
// All currency helpers live in `./currency`. Importing money formatters from this
// file is supported via the re-exports below, but new code should prefer
// `./currency` directly for clarity.

export {
  CURRENCY_CODE,
  CURRENCY_SYMBOL,
  CURRENCY_LOCALE,
  formatCurrency,
  formatAmount,
  rupeesToPaise,
  paiseToRupees,
} from './currency';

// Percent text like "33.33" -> 3333 basis points.
export function percentToBps(text: string): number {
  const t = text.trim();
  if (!/^\d+(\.\d{1,4})?$/.test(t)) {
    throw new Error('Enter a percentage like 33 or 33.33');
  }
  return Math.round(parseFloat(t) * 100);
}

export function bpsToPercent(bps: number): string {
  return (bps / 100).toString();
}

// Share text like "2" -> integer weight 2.
export function shareToWeight(text: string): number {
  const t = text.trim();
  if (!/^\d+$/.test(t)) throw new Error('Enter a positive integer share');
  const n = parseInt(t, 10);
  if (n <= 0) throw new Error('Share must be greater than zero');
  return n;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
