import type { DocLang, DocParty } from "./types";

export const METHODS = ["cash", "bank", "instapay", "wallet", "cheque", "other"] as const;
export type Method = (typeof METHODS)[number];
export const METHOD_LABEL: Record<Method, string> = {
  cash: "Cash", bank: "Bank transfer", instapay: "InstaPay", wallet: "Mobile wallet", cheque: "Cheque", other: "Other method",
};

export type Payment = {
  id: string; document_id: string; number: string; amount: number; paid_on: string; method: Method | null; note: string | null; created_at: string;
  _pending?: boolean; // saved on this device, not sent yet
};
export const PAYMENT_COLS = "id,document_id,number,amount,paid_on,method,note,created_at";

export const byDate = (a: Payment, b: Payment) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at);

export type ReceiptData = {
  kind: "receipt"; lang: DocLang; number: string; date: string; invoice: string; client: DocParty; taxNumber?: string; project?: string; currency: string;
  amount: number; method: Method | null; note?: string;
  /** The invoice's total, and what had been received before this payment. */
  total: number; before: number;
};
