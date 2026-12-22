import type { ReactNode } from "react";
import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DocData, DocLang } from "@/lib/documents/types";
import { LETTERHEAD } from "@/lib/documents/letterhead";
import { docTotals, lineTotal, splitTotal } from "@/lib/documents/totals";

const RED = "#DA1F26";
const INK = "#010101";
const GRAY = "#545759";
const LINE = "#A5A4A7";

const COPY = {
  en: {
    quotation: "Quotation", invoice: "Invoice", number: "Number", date: "Date",
    validUntil: "Valid until", dueDate: "Due date", reference: "Quotation",
    preparedFor: "Prepared for", billTo: "Bill to", taxNumber: "Tax number", project: "Project",
    item: "Service", qty: "Qty", price: "Unit price", amount: "Amount",
    subtotal: "Subtotal", discount: "Discount", tax: "VAT", total: "Total", paid: "Paid", due: "Amount due",
    schedule: "Payment schedule", payment: "Payment details", terms: "Terms",
    acceptance: "Client acceptance", acceptanceText: "I accept this quotation and its terms.",
    name: "Name", signature: "Signature", page: (n: number, t: number) => `Page ${n} of ${t}`,
  },
  ar: {
    quotation: "عرض سعر", invoice: "فاتورة", number: "الرقم", date: "التاريخ",
    validUntil: "ساري حتى", dueDate: "تاريخ الاستحقاق", reference: "عرض السعر",
    preparedFor: "مقدم إلى", billTo: "فاتورة إلى", taxNumber: "الرقم الضريبي", project: "المشروع",
    item: "الخدمة", qty: "الكمية", price: "سعر الوحدة", amount: "الإجمالي",
    subtotal: "الإجمالي الفرعي", discount: "الخصم", tax: "ضريبة القيمة المضافة", total: "الإجمالي", paid: "المدفوع", due: "المبلغ المستحق",
    schedule: "جدول الدفعات", payment: "بيانات الدفع", terms: "الشروط",
    acceptance: "موافقة العميل", acceptanceText: "أوافق على عرض السعر والشروط الواردة فيه.",
    name: "الاسم", signature: "التوقيع", page: (n: number, t: number) => `صفحة ${n} من ${t}`,
  },
} as const;

/** `base` is where the fonts live: a URL in the browser, a folder path in Node. */
export function registerDocumentFonts(base: string) {
  const weights = { Medium: 500, Bold: 700 } as const;
  for (const [name, fontWeight] of Object.entries(weights)) {
    Font.register({ family: "Stara", src: `${base}/stara/Stara-${name}.otf`, fontWeight });
    Font.register({ family: "Tajawal", src: `${base}/tajawal/Tajawal-${name}.ttf`, fontWeight });
  }
  // Never break words with a hyphen: wrong for Arabic, unwanted for names.
  Font.registerHyphenationCallback((word) => [word]);
}

export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function longDate(iso: string, lang: DocLang) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Type sizes in points. Arabic runs half a point larger: Tajawal looks smaller than Stara at the same size. */
const SIZES = {
  en: { title: 28, total: 14, strong: 8.5, body: 8, meta: 7.5, small: 7, page: 6.5 },
  ar: { title: 30, total: 14, strong: 9, body: 8.5, meta: 8, small: 7.5, page: 7 },
} as const;

export function makeStyles(lang: DocLang) {
  const rtl = lang === "ar";
  const size = SIZES[lang];
  const row = rtl ? ("row-reverse" as const) : ("row" as const);
  const start = rtl ? ("right" as const) : ("left" as const);
  const end = rtl ? ("left" as const) : ("right" as const);
  // Tajawal sits high in its line box, so Arabic rows need less space below than above.
  const pad = (n: number) => (rtl ? { paddingTop: n + 2, paddingBottom: Math.max(n - 3, 0) } : { paddingVertical: n });
  const cell = pad(6);
  return StyleSheet.create({
    page: {
      paddingTop: LETTERHEAD.top, paddingBottom: LETTERHEAD.bottom,
      paddingLeft: LETTERHEAD.left, paddingRight: LETTERHEAD.right,
      fontFamily: rtl ? ["Tajawal", "Stara"] : ["Stara", "Tajawal"],
      fontWeight: 500, fontSize: size.body, lineHeight: rtl ? 1.5 : 1.45, color: INK,
    },
    start: { textAlign: start, direction: rtl ? "rtl" : "ltr" },
    end: { textAlign: end, direction: rtl ? "rtl" : "ltr" },
    // Phone numbers and emails read left to right even in an Arabic document.
    ltrAtStart: { textAlign: start, direction: "ltr" },
    title: { fontSize: size.title, fontWeight: 700, lineHeight: 1.2, color: RED },
    bold: { fontWeight: 700 },
    muted: { color: GRAY },
    label: { color: GRAY, fontSize: size.meta },
    metaValue: { fontWeight: 700, fontSize: size.meta },
    note: { color: GRAY, fontSize: size.small },
    columnHead: { fontWeight: 700, fontSize: size.small },
    lead: { fontSize: size.strong, fontWeight: 700 },
    heading: { fontSize: size.strong, fontWeight: 700, marginBottom: 6 },
    head: { flexDirection: row, justifyContent: "space-between", marginBottom: 16 },
    meta: { width: 210 },
    metaRow: { flexDirection: row, justifyContent: "space-between", paddingVertical: 1.5 },
    parties: { flexDirection: row, gap: 24, marginBottom: 16 },
    party: { flex: 1 },
    tableHead: { flexDirection: row, borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: rtl ? 2 : 5 },
    tableRow: { flexDirection: row, borderBottomWidth: 0.5, borderBottomColor: LINE },
    cItem: { flex: 1, ...cell },
    cQty: { width: 48, ...cell },
    cPrice: { width: 88, ...cell },
    cAmount: { width: 96, ...cell },
    flat: { paddingTop: 0, paddingBottom: 0, paddingVertical: 0 },
    summary: { flexDirection: row, justifyContent: "space-between", gap: 24, marginTop: 12 },
    totals: { width: 250 },
    totalRow: { flexDirection: row, justifyContent: "space-between", paddingVertical: 3 },
    sumLabel: { flexDirection: row, gap: 4 },
    grand: { flexDirection: row, justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: INK, marginTop: 5, paddingTop: 8 },
    grandValue: { fontSize: size.total, fontWeight: 700, color: RED, lineHeight: 1.2 },
    section: { marginTop: 20 },
    detail: { flexDirection: row, borderBottomWidth: 0.5, borderBottomColor: LINE, ...pad(5) },
    detailLabel: { width: 96, color: GRAY },
    grow: { flex: 1 },
    pct: { width: 60 },
    term: { flexDirection: row, marginBottom: 4 },
    termNo: { width: 18, color: GRAY },
    sign: { flexDirection: row, gap: 24, marginTop: 30 },
    signBox: { flex: 1, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 5 },
    pageLine: {
      position: "absolute", top: LETTERHEAD.pageLineTop, left: LETTERHEAD.left, right: LETTERHEAD.right,
      flexDirection: row, justifyContent: "space-between", fontSize: size.page, color: GRAY,
    },
  });
}

/**
 * A quotation or invoice with a transparent background, laid out inside the letterhead's
 * safe area. Pass the result through placeOnLetterhead() to get the finished PDF.
 */
export function CommercialDocument({ data }: { data: DocData }) {
  const t = COPY[data.lang];
  const s = makeStyles(data.lang);
  const sums = docTotals(data);
  const invoice = data.kind === "invoice";
  const title = invoice ? t.invoice : t.quotation;
  // A paid deposit changes what the client owes, so that becomes the headline number.
  const owed = invoice && sums.paid > 0;
  const cur = (n: number) => `${money(n)} ${data.currency}`;
  const parts = splitTotal(sums.total, (data.schedule ?? []).map((p) => p.percent));

  const meta: [string, string][] = [
    [t.number, data.number],
    [t.date, longDate(data.issueDate, data.lang)],
    [invoice ? t.dueDate : t.validUntil, longDate(data.untilDate, data.lang)],
  ];
  if (data.reference) meta.push([t.reference, data.reference]);
  if (data.taxNumber) meta.push([t.taxNumber, data.taxNumber]);

  const sumRow = (label: string, value: string, percent?: number) => (
    <View style={s.totalRow}>
      {/* The percentage is its own text so "14%" is not flipped inside an Arabic label. */}
      <View style={s.sumLabel}>
        <Text style={[s.start, s.muted]}>{label}</Text>
        {percent ? <Text style={s.muted}>{`${percent}%`}</Text> : null}
      </View>
      <Text style={s.end}>{value}</Text>
    </View>
  );
  // Keeps a heading together with the first block under it.
  const section = (heading: string, first: ReactNode, rest?: ReactNode) => (
    <View style={s.section}>
      <View wrap={false}>
        <Text style={[s.start, s.heading]}>{heading}</Text>
        {first}
      </View>
      {rest}
    </View>
  );
  const listSection = (heading: string, rows: ReactNode[]) => section(heading, rows[0], rows.slice(1));

  return (
    <Document title={`${title} ${data.number}`} author="Ambrand Studio" language={data.lang}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={[s.start, s.title]}>{title}</Text>
          <View style={s.meta}>
            {meta.map(([label, value]) => (
              <View key={label} style={s.metaRow}>
                <Text style={[s.start, s.label]}>{label}</Text>
                <Text style={[s.end, s.metaValue]}>{value}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.parties}>
          <View style={s.party}>
            <Text style={[s.start, s.label]}>{invoice ? t.billTo : t.preparedFor}</Text>
            <Text style={[s.start, s.lead]}>{data.client.name}</Text>
            {[data.client.contact, data.client.address].filter(Boolean).map((line) => <Text key={line} style={s.start}>{line}</Text>)}
            {[data.client.phone, data.client.email].filter(Boolean).map((line) => <Text key={line} style={s.ltrAtStart}>{line}</Text>)}
            {data.client.taxNumber ? (
              <View style={s.sumLabel}>
                <Text style={[s.start, s.muted]}>{t.taxNumber}</Text>
                <Text style={s.ltrAtStart}>{data.client.taxNumber}</Text>
              </View>
            ) : null}
          </View>
          {data.project ? (
            <View style={s.party}>
              <Text style={[s.start, s.label]}>{t.project}</Text>
              <Text style={[s.start, s.lead]}>{data.project}</Text>
            </View>
          ) : null}
        </View>

        <View>
          {/* fixed: the column titles repeat on every page the table reaches */}
          <View style={s.tableHead} fixed>
            <Text style={[s.start, s.cItem, s.flat, s.columnHead]}>{t.item}</Text>
            <Text style={[s.end, s.cQty, s.flat, s.columnHead]}>{t.qty}</Text>
            <Text style={[s.end, s.cPrice, s.flat, s.columnHead]}>{t.price}</Text>
            <Text style={[s.end, s.cAmount, s.flat, s.columnHead]}>{t.amount}</Text>
          </View>
          {data.items.map((item, i) => (
            <View key={i} style={s.tableRow} wrap={false}>
              <View style={s.cItem}>
                <Text style={[s.start, s.lead]}>{item.title}</Text>
                {item.description ? <Text style={[s.start, s.note]}>{item.description}</Text> : null}
              </View>
              <Text style={[s.end, s.cQty]}>{String(item.quantity)}</Text>
              <Text style={[s.end, s.cPrice]}>{money(item.unitPrice)}</Text>
              <Text style={[s.end, s.cAmount, s.bold]}>{money(lineTotal(item.quantity, item.unitPrice))}</Text>
            </View>
          ))}
        </View>

        <View style={s.summary} wrap={false}>
          <View style={s.grow}>
            {data.paymentDetails?.length ? <Text style={[s.start, s.heading]}>{t.payment}</Text> : null}
            {data.paymentDetails?.map((p) => (
              <View key={p.label} style={s.detail}>
                <Text style={[s.start, s.detailLabel]}>{p.label}</Text>
                <Text style={[s.start, s.grow, s.bold]}>{p.value}</Text>
              </View>
            ))}
          </View>
          <View style={s.totals}>
            {sumRow(t.subtotal, cur(sums.subtotal))}
            {sums.discount ? sumRow(t.discount, cur(sums.discount)) : null}
            {data.taxRate ? sumRow(t.tax, cur(sums.tax), data.taxRate) : null}
            {owed ? sumRow(t.total, cur(sums.total)) : null}
            {owed ? sumRow(t.paid, cur(sums.paid)) : null}
            <View style={s.grand}>
              <Text style={[s.start, s.lead]}>{owed ? t.due : t.total}</Text>
              <Text style={[s.end, s.grandValue]}>{cur(owed ? sums.due : sums.total)}</Text>
            </View>
          </View>
        </View>

        {data.schedule?.length
          ? listSection(t.schedule, data.schedule.map((p, i) => (
              <View key={i} style={s.detail} wrap={false}>
                <Text style={[s.start, s.grow]}>{p.label}</Text>
                <Text style={[s.end, s.pct, s.muted]}>{`${p.percent}%`}</Text>
                <Text style={[s.end, s.cAmount, s.flat, s.bold]}>{cur(parts[i])}</Text>
              </View>
            )))
          : null}

        {data.terms?.length
          ? listSection(t.terms, data.terms.map((term, i) => (
              <View key={i} style={s.term} wrap={false}>
                <Text style={[s.start, s.termNo]}>{String(i + 1)}</Text>
                <Text style={[s.start, s.grow]}>{term}</Text>
              </View>
            )))
          : null}

        {data.acceptance
          ? section(t.acceptance, (
              <View>
                <Text style={s.start}>{t.acceptanceText}</Text>
                <View style={s.sign}>
                  {[t.name, t.signature, t.date].map((label) => (
                    <View key={label} style={s.signBox}><Text style={[s.start, s.muted]}>{label}</Text></View>
                  ))}
                </View>
              </View>
            ))
          : null}

        <View style={s.pageLine} fixed>
          <Text style={s.start}>{`${title} ${data.number}`}</Text>
          <Text style={s.end} render={({ pageNumber, totalPages }) => t.page(pageNumber, totalPages)} />
        </View>
      </Page>
    </Document>
  );
}
