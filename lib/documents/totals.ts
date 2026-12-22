import type { DocData } from "./types";

// Work in hundredths so sums never pick up floating point dust.
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100);

export const lineTotal = (quantity: number, unitPrice: number) => cents(quantity * unitPrice) / 100;

export function docTotals(d: Pick<DocData, "items" | "discount" | "taxRate" | "paid">) {
  const subtotal = d.items.reduce((sum, i) => sum + cents(i.quantity * i.unitPrice), 0);
  const discount = Math.min(cents(d.discount ?? 0), subtotal);
  const tax = Math.round(((subtotal - discount) * (d.taxRate ?? 0)) / 100);
  const total = subtotal - discount + tax;
  const paid = cents(d.paid ?? 0);
  return {
    subtotal: subtotal / 100,
    discount: discount / 100,
    tax: tax / 100,
    total: total / 100,
    paid: paid / 100,
    due: (total - paid) / 100,
  };
}

/** Split a total by percentages; the last part takes the rounding remainder. */
export function splitTotal(total: number, percents: number[]) {
  let left = cents(total);
  return percents.map((p, i) => {
    const part = i === percents.length - 1 ? left : Math.round((cents(total) * p) / 100);
    left -= part;
    return part / 100;
  });
}
