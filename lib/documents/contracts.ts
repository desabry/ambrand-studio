import { CLAUSES } from "./contractTexts";
import { CURRENCIES, emptyItem, num, today, type DocForm, type DocSettings, type FormItem } from "./form";
import { longDate, money } from "./text";
import { docTotals } from "./totals";
import type { DocItem, DocLang } from "./types";

/*
 * Contracts stand on their own. A template says who the second party is, which details it asks for, how it is
 * paid, how many copies are signed and which wording it starts from. The wording lives in contractTexts.ts.
 */
export const TEMPLATES = ["service", "retainer", "client_nda", "handover", "employment", "freelance", "training", "staff_nda"] as const;
export type TemplateKey = (typeof TEMPLATES)[number];
export const isTemplate = (s: string | null): s is TemplateKey => (TEMPLATES as readonly string[]).includes(s ?? "");
export const CONTRACT_STATUSES = ["draft", "sent", "signed", "ended"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = { draft: "Draft", sent: "Waiting for signature", signed: "Signed", ended: "Ended" };

type Text = Record<DocLang, string>;
type FieldType = "text" | "area" | "date" | "money" | "ltr";
export type FieldKey =
  | "rep" | "phone" | "email" | "address" | "taxNumber" | "idNumber" | "qualification" | "insurance"
  | "project" | "duration" | "start" | "end" | "amount" | "payday" | "scope" | "purpose" | "term" | "files" | "jobTitle" | "workplace" | "hours" | "allowances" | "supervisor" | "payment";

/** The labels, used both on the page and on paper. */
export const FIELDS: Record<FieldKey, Text & { type?: FieldType }> = {
  rep: { ar: "يمثله", en: "Represented by" },
  phone: { ar: "الهاتف", en: "Phone", type: "ltr" },
  email: { ar: "البريد الإلكتروني", en: "Email", type: "ltr" },
  address: { ar: "العنوان", en: "Address" },
  taxNumber: { ar: "الرقم الضريبي", en: "Tax number", type: "ltr" },
  idNumber: { ar: "الرقم القومي", en: "National ID", type: "ltr" },
  qualification: { ar: "المؤهل", en: "Qualification" },
  insurance: { ar: "الرقم التأميني", en: "Insurance number", type: "ltr" },
  project: { ar: "المشروع", en: "Project" },
  duration: { ar: "مدة التنفيذ", en: "Duration" },
  start: { ar: "تاريخ البداية", en: "Start date", type: "date" },
  end: { ar: "تاريخ الانتهاء", en: "End date", type: "date" },
  amount: { ar: "المقابل", en: "Fees", type: "money" },
  payday: { ar: "موعد السداد", en: "Payment day" },
  scope: { ar: "نطاق العمل", en: "Scope of work", type: "area" },
  purpose: { ar: "الغرض", en: "Purpose" },
  term: { ar: "مدة السرية", en: "Confidentiality period" },
  files: { ar: "الأعمال المسلَّمة", en: "Delivered work", type: "area" },
  jobTitle: { ar: "الوظيفة", en: "Job title" },
  workplace: { ar: "مكان العمل", en: "Workplace" },
  hours: { ar: "مواعيد العمل", en: "Working hours" },
  allowances: { ar: "بدلات ومزايا أخرى", en: "Other benefits" },
  supervisor: { ar: "المشرف", en: "Supervisor" },
  payment: { ar: "طريقة السداد", en: "How it is paid" },
};

export type Template = {
  party: "client" | "person";
  title: Text;
  /** When to use it, shown on the card and above the form. */
  use: Text;
  note?: Text;
  langs: DocLang[];
  second: FieldKey[];
  details: FieldKey[];
  /** What the law or the deal can't do without. The page lists what is still empty. */
  need: (FieldKey | "studioRep")[];
  labels?: Partial<Record<FieldKey, Text>>;
  hints?: Partial<Record<FieldKey, Text>>;
  /** Priced services and their payments, like a quotation. */
  services?: true;
  copies: Text;
};

const TWO: Text = { ar: "حُرر هذا العقد من نسختين، بيد كل طرف نسخة.", en: "This contract is made in two copies, one for each party." };
const CLIENT: FieldKey[] = ["rep", "address", "phone", "email", "taxNumber"];
const PERSON: FieldKey[] = ["idNumber", "address", "phone", "email"];
const BOTH: DocLang[] = ["ar", "en"];
const AR: DocLang[] = ["ar"];

export const TEMPLATE: Record<TemplateKey, Template> = {
  service: {
    party: "client", langs: BOTH, services: true, second: CLIENT, details: ["project", "duration"], need: ["rep", "duration", "studioRep"], copies: TWO,
    title: { ar: "عقد تقديم خدمات", en: "Service contract" },
    use: { ar: "لمشروع واحد له سعر ومدة، مثل هوية أو موقع.", en: "One project with a price and an end, such as an identity or a website." },
    hints: { duration: { ar: "مثال: 30 يوم عمل.", en: "For example: 30 working days." } },
  },
  retainer: {
    party: "client", langs: BOTH, second: CLIENT, details: ["scope", "start", "end", "amount", "payday"], need: ["rep", "scope", "start", "amount", "payday", "studioRep"], copies: TWO,
    title: { ar: "عقد خدمات شهرية", en: "Monthly services contract" },
    use: { ar: "لعمل مستمر بمبلغ ثابت كل شهر، مثل إدارة السوشيال ميديا.", en: "Ongoing work for a fixed monthly fee, such as social media." },
    labels: { scope: { ar: "الخدمات كل شهر", en: "Services each month" }, amount: { ar: "المقابل الشهري", en: "Monthly fee" } },
    hints: { payday: { ar: "مثال: خلال أول 5 أيام من كل شهر.", en: "For example: within the first 5 days of each month." }, scope: { ar: "كل خدمة في سطر، مع العدد.", en: "One service per line, with the quantity." } },
  },
  client_nda: {
    party: "client", langs: BOTH, second: CLIENT, details: ["purpose", "term"], need: ["rep", "purpose", "term", "studioRep"],
    copies: { ar: "حُررت هذه الاتفاقية من نسختين، بيد كل طرف نسخة.", en: "This agreement is made in two copies, one for each party." },
    title: { ar: "اتفاقية سرية", en: "Confidentiality agreement" },
    use: { ar: "قبل أن يرسل العميل معلومات أو ملفات سرية.", en: "Before a client shares private information or files." },
    hints: { purpose: { ar: "مثال: مناقشة تصميم هوية منتج جديد.", en: "For example: discussing the identity of a new product." }, term: { ar: "مثال: سنتان من تاريخ التوقيع.", en: "For example: two years from signing." } },
  },
  handover: {
    party: "client", langs: BOTH, second: CLIENT, details: ["project", "files"], need: ["rep", "project", "files", "studioRep"],
    copies: { ar: "حُرر هذا المحضر من نسختين، بيد كل طرف نسخة.", en: "This record is made in two copies, one for each party." },
    title: { ar: "محضر تسليم أعمال", en: "Handover record" },
    use: { ar: "عند تسليم الملفات النهائية، يثبت الاعتماد وتاريخ التسليم.", en: "When the final files are delivered, to record approval and the date." },
    hints: { files: { ar: "كل ملف أو تصميم في سطر، مع الصيغة.", en: "One file or design per line, with its format." } },
  },
  employment: {
    party: "person", langs: AR, second: ["idNumber", "qualification", "insurance", "address", "phone"], details: ["jobTitle", "workplace", "start", "end", "hours", "amount", "payday", "allowances"],
    need: ["idNumber", "qualification", "insurance", "address", "jobTitle", "workplace", "start", "amount", "payday", "studioRep"],
    copies: { ar: "حُرر هذا العقد من أربع نسخ: نسخة لكل طرف، ونسخة لمكتب التأمينات الاجتماعية المختص، ونسخة للجهة الإدارية المختصة.", en: "" },
    title: { ar: "عقد عمل", en: "Employment contract" },
    use: { ar: "لموظف ثابت بأجر شهري.", en: "An employee on a monthly salary." },
    note: {
      ar: "قانون العمل رقم 14 لسنة 2025 يشترط عقدًا مكتوبًا بالعربية من 4 نسخ، ومعه ما يثبت شخصية العامل.",
      en: "Labour Law 14 of 2025 asks for a written contract in Arabic, in 4 copies, with a copy of the employee's ID.",
    },
    labels: { amount: { ar: "الأجر الشهري", en: "Monthly wage" }, payday: { ar: "موعد وطريقة صرف الأجر", en: "When and how the wage is paid" } },
    hints: {
      end: { ar: "اتركه فارغًا لعقد غير محدد المدة.", en: "Leave it empty for an open-ended contract." }, insurance: { ar: "إن لم يوجد بعد، أضفه بعد التسجيل.", en: "If there is none yet, add it after registration." },
      hours: { ar: "مثال: الأحد إلى الخميس، من 10 ص إلى 6 م، منها ساعة راحة.", en: "For example: Sunday to Thursday, 10 am to 6 pm, with an hour of rest." }, payday: { ar: "مثال: آخر يوم في الشهر، تحويل بنكي.", en: "For example: last day of the month, bank transfer." },
      workplace: { ar: "العنوان بالكامل.", en: "The full address." },
    },
  },
  freelance: {
    party: "person", langs: AR, second: [...PERSON, "taxNumber"], details: ["scope", "start", "end", "amount", "payment"], need: ["idNumber", "scope", "end", "amount", "payment", "studioRep"], copies: { ...TWO },
    title: { ar: "عقد عمل حر", en: "Freelance contract" },
    use: { ar: "لمصمم أو مصور أو مطوّر ينفذ عملًا محددًا دون توظيف.", en: "A designer, photographer or developer doing one job without being employed." },
    note: {
      ar: "من يعمل بمواعيد ثابتة وتحت إشراف يومي قد يعتبره القانون موظفًا، حتى لو كان اسم العقد عمل حر.",
      en: "Someone who works fixed hours under daily supervision may count as an employee by law, whatever the contract is called.",
    },
    labels: { scope: { ar: "العمل المطلوب", en: "The work" }, amount: { ar: "إجمالي المقابل", en: "Total fee" }, end: { ar: "موعد التسليم", en: "Delivery date" } },
    hints: { payment: { ar: "مثال: نصف المبلغ عند البدء والباقي بعد الاعتماد.", en: "For example: half at the start, the rest after approval." } },
  },
  training: {
    party: "person", langs: AR, second: [...PERSON, "qualification"], details: ["jobTitle", "supervisor", "workplace", "start", "end", "hours", "amount"], need: ["idNumber", "jobTitle", "supervisor", "start", "end", "studioRep"],
    copies: { ar: "حُرر هذا الاتفاق من نسختين، بيد كل طرف نسخة.", en: "" },
    title: { ar: "اتفاق تدريب", en: "Training agreement" },
    use: { ar: "لطالب أو خريج في تدريب قصير.", en: "A student or graduate on a short training period." },
    note: {
      ar: "هذا النموذج للتدريب القصير. التدرج المهني، ومدته من سنة إلى 3 سنوات، له شروط خاصة في قانون العمل ونسخة لمكتب العمل. إذا كان المتدرب قاصرًا، يوقّع عنه ولي أمره.",
      en: "For short training only. A vocational apprenticeship, one to three years long, has its own rules in the labour law and a copy for the labour office. A guardian signs for a minor.",
    },
    labels: { jobTitle: { ar: "مجال التدريب", en: "Field" }, workplace: { ar: "مكان التدريب", en: "Place" }, hours: { ar: "مواعيد التدريب", en: "Hours" }, amount: { ar: "المكافأة الشهرية", en: "Monthly allowance" } },
    hints: { amount: { ar: "اتركها فارغة إذا كان التدريب بدون مكافأة.", en: "Leave it empty if the training is unpaid." } },
  },
  staff_nda: {
    party: "person", langs: AR, second: PERSON, details: ["jobTitle", "term"], need: ["idNumber", "jobTitle", "term", "studioRep"],
    copies: { ar: "حُرر هذا الإقرار من نسختين، بيد كل طرف نسخة.", en: "" },
    title: { ar: "إقرار سرية وملكية فكرية", en: "Confidentiality and IP undertaking" },
    use: { ar: "لكل من يطّلع على ملفات العملاء: موظف أو مستقل أو متدرب.", en: "For anyone who sees client files: employee, freelancer or trainee." },
    labels: { jobTitle: { ar: "الصفة", en: "Role" } },
    hints: { jobTitle: { ar: "مثال: مصمم جرافيك.", en: "For example: graphic designer." }, term: { ar: "مثال: مدة العمل وسنتان بعدها.", en: "For example: while working and two years after." } },
  },
};

export const fieldLabel = (k: TemplateKey, f: FieldKey, lang: DocLang) => (TEMPLATE[k].labels?.[f] ?? FIELDS[f])[lang];

type Services = Pick<DocForm, "items" | "discount" | "tax" | "taxRate" | "schedule">;
export type ContractForm = Services & {
  template: TemplateKey; lang: DocLang; status: ContractStatus; date: string; currency: string; name: string; studioRep: string; clientId: string | null;
  fields: Partial<Record<FieldKey, string>>; clauses: string;
};
export type ContractRow = {
  id: string; number: string; template: TemplateKey; lang: DocLang; status: ContractStatus; party_name: string; contract_date: string; start_date: string | null; end_date: string | null;
  amount: number; currency: string; client_id: string | null; created_at: string; data: Partial<Services & Pick<ContractForm, "fields" | "clauses" | "studioRep">>; _pending?: boolean;
};
export const CONTRACT_COLS = "id,number,template,lang,status,party_name,contract_date,start_date,end_date,amount,currency,client_id,data,created_at";

export const defaultClauses = (k: TemplateKey, lang: DocLang) => CLAUSES[k][lang] ?? CLAUSES[k].ar;
const startingClauses = (k: TemplateKey, lang: DocLang, s: DocSettings | null) => s?.contract_texts?.[`${k}_${lang}`] ?? defaultClauses(k, lang);

export function newContract(k: TemplateKey, lang: DocLang, settings: DocSettings | null): ContractForm {
  const l = TEMPLATE[k].langs.includes(lang) ? lang : "ar";
  const rate = Number(settings?.tax_rate ?? 0);
  return {
    template: k, lang: l, status: "draft", date: today(), currency: "EGP", name: "", studioRep: "", clientId: null, fields: {}, clauses: startingClauses(k, l, settings),
    items: [emptyItem()], discount: "", tax: rate > 0, taxRate: String(rate || 14), schedule: [],
  };
}

/** The wording follows the language as long as nobody has changed it. */
export function switchContractLang(f: ContractForm, lang: DocLang, settings: DocSettings | null): ContractForm {
  const untouched = [startingClauses(f.template, f.lang, settings), defaultClauses(f.template, f.lang)].includes(f.clauses);
  return { ...f, lang, clauses: untouched ? startingClauses(f.template, lang, settings) : f.clauses };
}

/** Copies the client, services and prices of a quotation. Later changes to either one don't touch the other. */
export function fillFromQuotation(f: ContractForm, q: DocForm, clientId: string | null): ContractForm {
  const c = q.client;
  return {
    ...f, name: c.name, currency: q.currency, clientId, items: q.items.map((i) => ({ ...i })), discount: q.discount, tax: q.tax, taxRate: q.taxRate, schedule: q.schedule.map((p) => ({ ...p })),
    fields: { ...f.fields, rep: c.contact, phone: c.phone, email: c.email, address: c.address, taxNumber: c.taxNumber, project: q.project },
  };
}

const filled = (items: FormItem[]) => items.filter((i) => i.title.trim() || i.description.trim() || i.unitPrice.trim());
const safe = (s: string | undefined) => num(s ?? "") || 0;
const docItems = (f: ContractForm): DocItem[] => filled(f.items).map((i) => ({ title: i.title.trim(), description: i.description.trim() || undefined, quantity: safe(i.quantity), unitPrice: safe(i.unitPrice) }));
export const contractTotals = (f: ContractForm) => docTotals({ items: docItems(f), discount: safe(f.discount), taxRate: f.tax ? safe(f.taxRate) : 0, paid: 0 });

/** Problems that stop saving, in English for t(). */
export function validateContract(f: ContractForm): Record<string, string> {
  const e: Record<string, string> = {}, x = TEMPLATE[f.template], bad = (s: string) => !Number.isFinite(num(s));
  if (!f.name.trim()) e.name = "Add a name.";
  if (!f.date) e.date = "Choose a date.";
  if (f.fields.start && f.fields.end && f.fields.end < f.fields.start) e.end = "The end is before the start.";
  if (x.details.includes("amount") && bad(f.fields.amount ?? "")) e.amount = "Use a number.";
  if (x.services) {
    filled(f.items).forEach((i) => { if (!i.title.trim()) e.items = "Every service needs a name."; else if (bad(i.quantity) || num(i.quantity) <= 0 || bad(i.unitPrice)) e.items = "Check the quantities and prices."; });
    const sums = contractTotals(f);
    if (bad(f.discount) || num(f.discount) > sums.subtotal) e.discount = "The discount is more than the subtotal.";
    if (f.tax && (bad(f.taxRate) || num(f.taxRate) > 100)) e.taxRate = "Use a number from 0 to 100.";
    if (f.schedule.length) {
      if (f.schedule.some((p) => !p.label.trim() || bad(p.percent))) e.schedule = "Every payment needs a description and a percentage.";
      else if (Math.abs(f.schedule.reduce((s, p) => s + num(p.percent), 0) - 100) > 0.001) e.schedule = "The percentages must add up to 100.";
    }
  }
  return e;
}

/** What is still empty before anyone signs. Saving a draft without it is fine. */
export function missing(f: ContractForm, ui: DocLang): string[] {
  const x = TEMPLATE[f.template];
  const out = x.need.filter((k) => !(k === "studioRep" ? f.studioRep : f.fields[k])?.trim()).map((k) => (k === "studioRep" ? { ar: "الموقّع عن الاستوديو", en: "Who signs for the studio" }[ui] : fieldLabel(f.template, k, ui)));
  if (x.services && !contractTotals(f).total) out.push({ ar: "الخدمات والأسعار", en: "Services and prices" }[ui]);
  return out;
}

export function toContractRow(f: ContractForm) {
  const x = TEMPLATE[f.template], asked = new Set<FieldKey>([...x.second, ...x.details]);
  const fields = Object.fromEntries(Object.entries(f.fields).filter(([k, v]) => asked.has(k as FieldKey) && v?.trim()).map(([k, v]) => [k, v!.trim()]));
  const s = x.services ? { items: filled(f.items), discount: f.discount, tax: f.tax, taxRate: f.taxRate, schedule: f.schedule } : {};
  return {
    template: f.template, lang: f.lang, status: f.status, party_name: f.name.trim(), contract_date: f.date, start_date: fields.start || null, end_date: fields.end || null,
    amount: x.services ? contractTotals(f).total : safe(fields.amount), currency: f.currency, client_id: x.party === "client" ? f.clientId : null,
    data: { fields, studioRep: f.studioRep.trim(), clauses: f.clauses, ...s },
  };
}

export function fromContractRow(r: ContractRow): ContractForm {
  const base = newContract(r.template, r.lang, null), d = r.data ?? {};
  return {
    ...base, tax: false, ...d, items: d.items?.length ? d.items : [emptyItem()], template: r.template, lang: r.lang, status: r.status, date: r.contract_date, currency: r.currency, name: r.party_name, clientId: r.client_id,
    fields: { ...d.fields }, clauses: d.clauses ?? base.clauses, studioRep: d.studioRep ?? "",
  };
}

/** What goes on paper. An empty value prints as a line to fill in by hand. */
export type ContractData = {
  kind: "contract"; lang: DocLang; number: string; title: string; date: string; currency: string; copies: string;
  /** The second party is a company, so it stamps too. */
  stamp: boolean;
  first: { name: string; lines: [string, string][] }; second: { name: string; lines: [string, string, boolean?][] };
  details: [string, string][];
  services?: { items: DocItem[]; discount: number; taxRate?: number; schedule: { label: string; percent: number }[] };
  clauses: { title: string; body: string }[];
};

/** A blank line separates clauses; the first line is the clause's title. */
export const clausesOf = (text: string) => text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).map((s) => {
  const [title, ...rest] = s.split("\n");
  const body = rest.join("\n").trim();
  return body ? { title: title.trim(), body } : { title: "", body: title.trim() };
});

/** `blank`: the empty form, to print and fill in by hand. */
export function toContract(f: ContractForm, number: string, settings: DocSettings | null, blank = false): ContractData {
  const x = TEMPLATE[f.template], l = f.lang, cur = CURRENCIES[f.currency]?.[l] ?? f.currency;
  const label = (k: FieldKey) => fieldLabel(f.template, k, l);
  const value = (k: FieldKey) => {
    const v = f.fields[k]?.trim() ?? "";
    if (k === "end" && !v && f.template === "employment" && !blank) return "غير محدد المدة";
    if (!v) return "";
    return FIELDS[k].type === "date" ? longDate(v, l) : FIELDS[k].type === "money" ? (safe(v) ? `${money(safe(v))} ${cur}` : "") : v;
  };
  const must = new Set(x.need);
  const rows = (keys: FieldKey[]) => keys.filter((k) => blank || value(k) || must.has(k));
  const items = docItems(f);
  return {
    kind: "contract", lang: l, number, title: x.title[l], date: blank ? "" : f.date, currency: cur, copies: x.copies[l], stamp: x.party === "client",
    first: { name: "Ambrand Studio", lines: [[FIELDS.rep[l], f.studioRep.trim()], ...(settings?.tax_number ? [[FIELDS.taxNumber[l], settings.tax_number] as [string, string]] : [])] },
    second: { name: f.name.trim(), lines: rows(x.second).map((k) => [label(k), value(k), FIELDS[k].type === "ltr"]) },
    details: rows(x.details).map((k) => [label(k), value(k) || (FIELDS[k].type === "area" ? "\n\n\n" : "")]), // room to write a list by hand
    services: x.services ? { items: blank ? Array.from({ length: 3 }, () => ({ title: "", quantity: 0, unitPrice: 0 })) : items, discount: safe(f.discount), taxRate: f.tax && !blank ? safe(f.taxRate) : undefined,
      schedule: blank ? Array.from({ length: 3 }, () => ({ label: "", percent: 0 })) : f.schedule.filter((p) => p.label.trim()).map((p) => ({ label: p.label.trim(), percent: safe(p.percent) })) } : undefined,
    clauses: clausesOf(f.clauses),
  };
}
