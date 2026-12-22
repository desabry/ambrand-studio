import { CURRENCIES } from "./form";

export type Client = {
  id: string; name: string; contact: string | null; phone: string | null; phone2: string | null; email: string | null;
  address: string | null; activity: string | null; tax_number: string | null; notes: string | null;
  _pending?: boolean; // saved on this device, not sent yet
};
export const CLIENT_COLS = "id,name,contact,phone,phone2,email,address,activity,tax_number,notes";

/** One row per client and currency, from the client_totals view. */
export type ClientTotals = { client_id: string; currency: string; sales: number; collected: number; invoices: number; quotations: number };

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function money(n: number, currency: string, lang: "ar" | "en", digits = 2) {
  return `${Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${CURRENCIES[currency]?.[lang] ?? currency}`;
}
