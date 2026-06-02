// Single source of truth for currency presentation.
//
// Backend stores monetary amounts as integer minor units (paise — 1/100 of a rupee).
// The schema field is named `amount` (Int) and is documented as "cents" for historical
// reasons; the math is identical for any 100-based minor unit, so we treat the value
// as paise here. Display helpers divide by 100 internally — callers always pass the
// raw stored value (paise), never the major-unit value (rupees).
//
// Examples:
//   formatCurrency(10000)   → "₹100.00"
//   formatCurrency(100000)  → "₹1,000.00"
//   formatCurrency(343333)  → "₹3,433.33"
//   formatCurrency(1000000) → "₹10,000.00"

export const CURRENCY_CODE = 'INR';
export const CURRENCY_SYMBOL = '₹';
export const CURRENCY_LOCALE = 'en-IN';

const currencyFormatter = new Intl.NumberFormat(CURRENCY_LOCALE, {
  style: 'currency',
  currency: CURRENCY_CODE,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const amountFormatter = new Intl.NumberFormat(CURRENCY_LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format integer paise as a localized currency string with the ₹ symbol.
 *   formatCurrency(10000) → "₹100.00"
 *   formatCurrency(-5000) → "-₹50.00"
 */
export function formatCurrency(paise: number): string {
  return currencyFormatter.format(paise / 100);
}

/**
 * Format integer paise as a number string with thousands grouping but NO symbol.
 * Useful when the sign is applied externally (e.g. "+1,000.00" / "-1,000.00").
 *   formatAmount(100000) → "1,000.00"
 */
export function formatAmount(paise: number): string {
  return amountFormatter.format(paise / 100);
}

/**
 * Parse user-entered rupee text into integer paise. Tolerates the ₹ symbol, commas,
 * leading/trailing whitespace, and partial decimals.
 *   rupeesToPaise("10")       → 1000
 *   rupeesToPaise("10.5")     → 1050
 *   rupeesToPaise("₹1,000.5") → 100050
 */
export function rupeesToPaise(text: string): number {
  const t = text.trim().replace(/[₹$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) {
    throw new Error('Enter a money amount like 12 or 12.50');
  }
  const [whole, frac = ''] = t.split('.');
  const padded = (frac + '00').slice(0, 2);
  return parseInt(whole, 10) * 100 + parseInt(padded, 10);
}

/**
 * Convert integer paise to a plain rupee text string ("12.50") with no symbol and
 * no thousands separators. Suitable as the initial value of a money input field.
 */
export function paiseToRupees(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const a = Math.abs(paise);
  return `${sign}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}
