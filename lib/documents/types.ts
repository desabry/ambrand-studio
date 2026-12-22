export type DocKind = "quotation" | "invoice";
export type DocLang = "ar" | "en";

export interface DocParty {
  name: string;
  contact?: string;
  phone?: string;
  email?: string;
  address?: string;
  taxNumber?: string;
}

export interface DocItem {
  title: string;
  description?: string;
  quantity: number;
  unitPrice: number;
}

export interface DocData {
  kind: DocKind;
  lang: DocLang;
  number: string;
  /** ISO dates, YYYY-MM-DD */
  issueDate: string;
  /** Quotation: valid until. Invoice: payment due. */
  untilDate: string;
  /** Invoice only: the quotation it follows. */
  reference?: string;
  client: DocParty;
  /** The studio's own tax number. */
  taxNumber?: string;
  project?: string;
  /** Shown after amounts, already in the document's language (e.g. "ج.م" or "EGP"). */
  currency: string;
  items: DocItem[];
  discount?: number;
  /** Percent, e.g. 14. Leave out to hide the tax line. */
  taxRate?: number;
  /** Invoice only: amount already received. */
  paid?: number;
  schedule?: { label: string; percent: number }[];
  paymentDetails?: { label: string; value: string }[];
  terms?: string[];
  /** Quotation only: show the client acceptance and signature block. */
  acceptance?: boolean;
}
