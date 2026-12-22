import type { ContractForm } from "./contract";
import type { DocData, DocKind, DocLang } from "./types";
import { docTotals, splitTotal } from "./totals";

export type DocStatus = "draft" | "sent" | "accepted" | "rejected" | "paid" | "cancelled";
export const STATUSES: Record<DocKind, DocStatus[]> = {
  quotation: ["draft", "sent", "accepted", "rejected"],
  invoice: ["draft", "sent", "paid", "cancelled"],
};
export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  draft: "Draft", sent: "Sent to client", accepted: "Accepted", rejected: "Rejected", paid: "Paid", cancelled: "Cancelled",
};

export const CURRENCIES: Record<string, { en: string; ar: string }> = {
  EGP: { en: "EGP", ar: "ج.م" },
  SAR: { en: "SAR", ar: "ر.س" },
  AED: { en: "AED", ar: "د.إ" },
  USD: { en: "USD", ar: "دولار" },
  EUR: { en: "EUR", ar: "يورو" },
};

/** Numbers stay text while they are being typed. */
export type FormItem = { title: string; description: string; quantity: string; unitPrice: string };
export type FormPart = { label: string; percent: string };
export type DocForm = {
  kind: DocKind; lang: DocLang; status: DocStatus; issueDate: string; untilDate: string; reference: string;
  client: { name: string; contact: string; phone: string; email: string; address: string; taxNumber: string };
  project: string; currency: string; items: FormItem[];
  discount: string; tax: boolean; taxRate: string; paid: string;
  schedule: FormPart[]; terms: string; acceptance: boolean;
  /** Set on an invoice for one payment of its quotation: that payment's place in the schedule. */
  instalment?: number;
  /** Set on a quotation once its contract is saved. */
  contract?: ContractForm;
};

export type DocRow = {
  id: string; kind: DocKind; number: string; lang: DocLang; status: DocStatus; issue_date: string; until_date: string;
  client_name: string; currency: string; total: number; quotation_id: string | null; client_id: string | null; data: StoredData;
  _pending?: boolean; // saved on this device, not sent yet
};
type StoredData = Pick<DocForm, "client" | "project" | "items" | "discount" | "tax" | "taxRate" | "paid" | "schedule" | "terms" | "acceptance" | "reference" | "instalment" | "contract">;

export type DocSettings = { account_name: string | null; bank: string | null; account_number: string | null; instapay: string | null; tax_number: string | null; tax_rate: number; contract_ar: string | null; contract_en: string | null };

const DEFAULTS: Record<DocLang, { schedule: FormPart[]; quotation: string; invoice: string }> = {
  ar: {
    schedule: [{ label: "دفعة مقدمة عند الموافقة", percent: "50" }, { label: "عند اعتماد التصميمات", percent: "30" }, { label: "قبل تسليم الملفات النهائية", percent: "20" }],
    quotation: [
      "الأسعار سارية حتى التاريخ الموضح أعلاه.",
      "يبدأ العمل بعد استلام الدفعة المقدمة وجميع المواد المطلوبة من العميل.",
      "يشمل السعر جولتين من التعديلات لكل بند، وأي تعديلات إضافية تُحسب بشكل منفصل.",
      "تنتقل ملكية التصميمات النهائية إلى العميل بعد سداد كامل المبلغ.",
      "لا يشمل السعر تكاليف الطباعة أو الاستضافة أو شراء الصور والخطوط المدفوعة.",
    ].join("\n"),
    invoice: "برجاء ذكر رقم الفاتورة عند التحويل.",
  },
  en: {
    schedule: [{ label: "Deposit on approval", percent: "50" }, { label: "On design sign-off", percent: "30" }, { label: "Before final files are delivered", percent: "20" }],
    quotation: [
      "Prices are valid until the date shown above.",
      "Work starts once the deposit and all required client materials are received.",
      "Each item includes two rounds of changes. Further changes are quoted separately.",
      "Ownership of the final designs passes to the client once the full amount is paid.",
      "Printing, hosting, and paid photos or typefaces are not included.",
    ].join("\n"),
    invoice: "Please quote the invoice number with your transfer.",
  },
};

export const QUOTE_DAYS = 30;
export const INVOICE_DAYS = 14;

export const today = () => new Date().toLocaleDateString("en-CA");
export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export const emptyItem = (): FormItem => ({ title: "", description: "", quantity: "1", unitPrice: "" });

export function newForm(kind: DocKind, lang: DocLang, taxRate: number): DocForm {
  const issueDate = today();
  return {
    kind, lang, status: "draft", issueDate, untilDate: addDays(issueDate, kind === "invoice" ? INVOICE_DAYS : QUOTE_DAYS), reference: "",
    client: { name: "", contact: "", phone: "", email: "", address: "", taxNumber: "" },
    project: "", currency: "EGP", items: [emptyItem()],
    discount: "", tax: taxRate > 0, taxRate: String(taxRate || 14), paid: "",
    schedule: kind === "quotation" ? DEFAULTS[lang].schedule.map((p) => ({ ...p })) : [],
    terms: DEFAULTS[lang][kind], acceptance: kind === "quotation",
  };
}

/** Changes the document's language. Default texts follow it; anything the person wrote stays. */
export function switchLang(f: DocForm, lang: DocLang): DocForm {
  const from = DEFAULTS[f.lang];
  const to = DEFAULTS[lang];
  return {
    ...f, lang,
    terms: f.terms.trim() === from[f.kind] ? to[f.kind] : f.terms,
    schedule: f.schedule.map((p) => {
      const i = from.schedule.findIndex((d) => d.label === p.label);
      return i < 0 ? p : { ...p, label: to.schedule[i].label };
    }),
  };
}

/** Reads a typed number: accepts Arabic digits and thousands separators. NaN when it isn't a number. */
export function num(s: string) {
  const v = s.trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[,٬\s]/g, "")
    .replace("٫", ".");
  if (!v) return 0;
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
}
const safe = (s: string) => num(s) || 0;

const filledItems = (f: DocForm) => f.items.filter((i) => i.title.trim() || i.description.trim() || i.unitPrice.trim());

export function formTotals(f: DocForm) {
  return docTotals({
    items: filledItems(f).map((i) => ({ title: i.title, quantity: safe(i.quantity), unitPrice: safe(i.unitPrice) })),
    discount: safe(f.discount), taxRate: f.tax ? safe(f.taxRate) : 0, paid: f.kind === "invoice" ? safe(f.paid) : 0,
  });
}

const PAY_LABELS = {
  ar: { account_name: "اسم الحساب", bank: "البنك", account_number: "رقم الحساب / IBAN", instapay: "InstaPay" },
  en: { account_name: "Account name", bank: "Bank", account_number: "Account no. / IBAN", instapay: "InstaPay" },
} as const;

export function toDocData(f: DocForm, number: string, settings: DocSettings | null): DocData {
  const line = (s: string) => s.trim() || undefined;
  const invoice = f.kind === "invoice";
  const pay = PAY_LABELS[f.lang];
  return {
    kind: f.kind, lang: f.lang, number, issueDate: f.issueDate, untilDate: f.untilDate, reference: line(f.reference),
    client: { name: f.client.name.trim(), contact: line(f.client.contact), phone: line(f.client.phone), email: line(f.client.email), address: line(f.client.address), taxNumber: line(f.client.taxNumber) },
    taxNumber: line(settings?.tax_number ?? ""),
    project: line(f.project), currency: CURRENCIES[f.currency]?.[f.lang] ?? f.currency,
    items: filledItems(f).map((i) => ({ title: i.title.trim(), description: line(i.description), quantity: safe(i.quantity), unitPrice: safe(i.unitPrice) })),
    discount: safe(f.discount), taxRate: f.tax ? safe(f.taxRate) : undefined, paid: invoice ? safe(f.paid) : undefined,
    schedule: f.schedule.filter((p) => p.label.trim()).map((p) => ({ label: p.label.trim(), percent: safe(p.percent) })),
    paymentDetails: invoice && settings
      ? (Object.keys(pay) as (keyof typeof pay)[]).filter((k) => settings[k]?.trim()).map((k) => ({ label: pay[k], value: settings[k]!.trim() }))
      : undefined,
    terms: f.terms.split("\n").map((s) => s.trim()).filter(Boolean),
    acceptance: !invoice && f.acceptance,
  };
}

/** Problems keyed by field, in English for t(). Item problems use "item.<index>.<field>". */
export function validateForm(f: DocForm): Record<string, string> {
  const e: Record<string, string> = {};
  const bad = (s: string) => !Number.isFinite(num(s));
  if (!f.client.name.trim()) e.client = "Add the client's name.";
  if (!f.issueDate) e.issueDate = "Choose a date.";
  if (!f.untilDate) e.untilDate = "Choose a date.";
  else if (f.untilDate < f.issueDate) e.untilDate = "This date is before the document's date.";
  const items = filledItems(f);
  if (!items.length) e["item.0.title"] = "Add at least one service.";
  f.items.forEach((i, n) => {
    if (!items.includes(i)) return;
    if (!i.title.trim()) e[`item.${n}.title`] = "Name this service.";
    if (bad(i.quantity) || num(i.quantity) <= 0) e[`item.${n}.quantity`] = "Use a number above 0.";
    if (bad(i.unitPrice)) e[`item.${n}.unitPrice`] = "Use a number.";
  });
  const sums = formTotals(f);
  if (bad(f.discount)) e.discount = "Use a number.";
  else if (num(f.discount) > sums.subtotal) e.discount = "The discount is more than the subtotal.";
  if (f.tax && (bad(f.taxRate) || num(f.taxRate) > 100)) e.taxRate = "Use a number from 0 to 100.";
  if (f.kind === "invoice" && bad(f.paid)) e.paid = "Use a number.";
  else if (f.kind === "invoice" && num(f.paid) > sums.total) e.paid = "This is more than the invoice total.";
  else if (f.status === "paid" && sums.due > 0) e.paid = "A paid invoice needs the full amount. For part of it, keep the status on Sent to client.";
  if (f.schedule.length) {
    if (f.schedule.some((p) => !p.label.trim() || bad(p.percent))) e.schedule = "Every payment needs a description and a percentage.";
    else if (Math.abs(f.schedule.reduce((s, p) => s + num(p.percent), 0) - 100) > 0.001) e.schedule = "The percentages must add up to 100.";
  }
  return e;
}

export function toRow(f: DocForm) {
  const { client, project, items, discount, tax, taxRate, paid, schedule, terms, acceptance, reference, instalment, contract } = f;
  return {
    kind: f.kind, lang: f.lang, status: f.status, issue_date: f.issueDate, until_date: f.untilDate,
    client_name: client.name.trim(), currency: f.currency, total: formTotals(f).total, paid: f.kind === "invoice" ? formTotals(f).paid : 0,
    data: { client, project, items: filledItems({ ...f, items }), discount, tax, taxRate, paid, schedule, terms, acceptance, reference, ...(instalment == null ? {} : { instalment }), ...(contract ? { contract } : {}) },
  };
}

export function fromRow(r: DocRow): DocForm {
  const base = newForm(r.kind, r.lang, 0);
  const d = r.data ?? ({} as StoredData);
  return {
    ...base, ...d, client: { ...base.client, ...d.client }, items: d.items?.length ? d.items : [emptyItem()],
    kind: r.kind, lang: r.lang, status: r.status, issueDate: r.issue_date, untilDate: r.until_date, currency: r.currency,
  };
}

/** The invoice that follows a quotation: same client, services and prices. */
export function invoiceFrom(r: DocRow): DocForm {
  const f = fromRow(r);
  const fresh = newForm("invoice", r.lang, 0);
  return { ...f, kind: "invoice", status: "draft", issueDate: fresh.issueDate, untilDate: fresh.untilDate, reference: r.number, schedule: [], terms: fresh.terms, acceptance: false, paid: "", contract: undefined };
}

const PART_TEXT = {
  // "%" is flipped next to Arabic in the PDF, so the Arabic text spells it out.
  ar: (p: string, work: string) => `${p} في المئة من قيمة عرض السعر${work ? `: ${work}` : ""}`,
  en: (p: string, work: string) => `${p}% of the quotation${work ? `: ${work}` : ""}`,
};

/** The payments of a quotation with their amounts before and after VAT. Together they make its total before VAT exactly. */
export function instalmentsOf(r: DocRow) {
  const f = fromRow(r);
  const parts = f.schedule.filter((p) => p.label.trim());
  const sums = formTotals(f);
  const nets = splitTotal(sums.subtotal - sums.discount, parts.map((p) => safe(p.percent)));
  return parts.map((p, index) => ({
    index, label: p.label.trim(), percent: p.percent.trim(), net: nets[index],
    total: docTotals({ items: [{ title: "", quantity: 1, unitPrice: nets[index] }], taxRate: f.tax ? safe(f.taxRate) : 0 }).total,
  }));
}

/** An invoice for one payment of a quotation. */
export function instalmentInvoice(r: DocRow, index: number): DocForm {
  const part = instalmentsOf(r)[index];
  const f = invoiceFrom(r);
  const work = f.items.map((i) => i.title.trim()).filter(Boolean).join(r.lang === "ar" ? "، " : ", ");
  return { ...f, items: [{ title: part.label, description: PART_TEXT[r.lang](part.percent, work).slice(0, 600), quantity: "1", unitPrice: String(part.net) }], discount: "", instalment: index };
}
