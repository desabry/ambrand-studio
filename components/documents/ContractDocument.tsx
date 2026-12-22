import type { ReactNode } from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ContractData } from "@/lib/documents/contract";
import { docTotals, lineTotal, splitTotal } from "@/lib/documents/totals";
import { longDate, money } from "@/lib/documents/text";
import { makeStyles } from "./CommercialDocument";

const COPY = {
  en: {
    title: "Service contract", number: "Number", date: "Date", quotation: "Quotation", taxNumber: "Tax number", first: "First Party", second: "Second Party", rep: "Represented by",
    project: "Project", duration: "Duration", work: "Services", qty: "Qty", amount: "Amount", subtotal: "Subtotal", discount: "Discount", tax: "VAT", total: "Total fees",
    schedule: "Payments", clauses: "Terms of the contract", signatures: "Signatures", copies: "This contract is made in two copies, one for each party.", name: "Name", signature: "Signature and stamp",
    page: (n: number, t: number) => `Page ${n} of ${t}`,
  },
  ar: {
    title: "عقد تقديم خدمات", number: "الرقم", date: "التاريخ", quotation: "عرض السعر", taxNumber: "الرقم الضريبي", first: "الطرف الأول", second: "الطرف الثاني", rep: "يمثله",
    project: "المشروع", duration: "مدة التنفيذ", work: "الخدمات", qty: "الكمية", amount: "الإجمالي", subtotal: "الإجمالي الفرعي", discount: "الخصم", tax: "ضريبة القيمة المضافة", total: "إجمالي المقابل",
    schedule: "الدفعات", clauses: "بنود العقد", signatures: "التوقيعات", copies: "حُرر هذا العقد من نسختين، بيد كل طرف نسخة.", name: "الاسم", signature: "التوقيع والختم",
    page: (n: number, t: number) => `صفحة ${n} من ${t}`,
  },
} as const;

/** The contract that follows a quotation, laid out on the letterhead like the quotation itself. */
export function ContractDocument({ data }: { data: ContractData }) {
  const t = COPY[data.lang];
  const s = makeStyles(data.lang);
  const sums = docTotals({ ...data, paid: 0 });
  const cur = (n: number) => `${money(n)} ${data.currency}`;
  const parts = splitTotal(sums.total, (data.schedule ?? []).map((p) => p.percent));
  const meta: [string, string][] = [[t.number, data.number], [t.date, longDate(data.date, data.lang)]];
  if (data.reference) meta.push([t.quotation, data.reference]);

  const party = (label: string, name: string, rep?: string, tax?: string, lines: (string | undefined)[] = [], ltr: (string | undefined)[] = []) => (
    <View style={s.party}>
      <Text style={[s.start, s.label]}>{label}</Text>
      <Text style={[s.start, s.lead]}>{name}</Text>
      {rep ? <View style={s.sumLabel}><Text style={[s.start, s.muted]}>{t.rep}</Text><Text style={s.start}>{rep}</Text></View> : null}
      {lines.filter(Boolean).map((x) => <Text key={x} style={s.start}>{x}</Text>)}
      {ltr.filter(Boolean).map((x) => <Text key={x} style={s.ltrAtStart}>{x}</Text>)}
      {tax ? <View style={s.sumLabel}><Text style={[s.start, s.muted]}>{t.taxNumber}</Text><Text style={s.ltrAtStart}>{tax}</Text></View> : null}
    </View>
  );
  const row = (label: string, value: string, percent?: number) => (
    <View style={s.totalRow}>
      <View style={s.sumLabel}><Text style={[s.start, s.muted]}>{label}</Text>{percent ? <Text style={s.muted}>{`${percent}%`}</Text> : null}</View>
      <Text style={s.end}>{value}</Text>
    </View>
  );
  // A heading never stays alone at the foot of a page.
  const section = (heading: string, rows: ReactNode[]) => (
    <View style={s.section}>
      <View wrap={false}><Text style={[s.start, s.heading]}>{heading}</Text>{rows[0]}</View>
      {rows.slice(1)}
    </View>
  );

  return (
    <Document title={`${t.title} ${data.number}`} author="Ambrand Studio" language={data.lang}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={[s.start, s.title]}>{t.title}</Text>
          <View style={s.meta}>
            {meta.map(([label, value]) => <View key={label} style={s.metaRow}><Text style={[s.start, s.label]}>{label}</Text><Text style={[s.end, s.metaValue]}>{value}</Text></View>)}
          </View>
        </View>

        <View style={s.parties}>
          {party(t.first, "Ambrand Studio", data.studioRep, data.taxNumber)}
          {party(t.second, data.client.name, data.clientRep, data.client.taxNumber, [data.client.address], [data.client.phone, data.client.email])}
        </View>

        {data.project || data.duration ? (
          <View style={{ marginBottom: 14 }}>
            {([[t.project, data.project], [t.duration, data.duration]] as const).filter(([, v]) => v).map(([label, value]) => (
              <View key={label} style={s.detail}><Text style={[s.start, s.detailLabel]}>{label}</Text><Text style={[s.start, s.grow, s.bold]}>{value}</Text></View>
            ))}
          </View>
        ) : null}

        <View>
          <View style={s.tableHead}>
            <Text style={[s.start, s.cItem, s.flat, s.columnHead]}>{t.work}</Text>
            <Text style={[s.end, s.cQty, s.flat, s.columnHead]}>{t.qty}</Text>
            <Text style={[s.end, s.cAmount, s.flat, s.columnHead]}>{t.amount}</Text>
          </View>
          {data.items.map((item, i) => (
            <View key={i} style={s.tableRow} wrap={false}>
              <View style={s.cItem}><Text style={[s.start, s.lead]}>{item.title}</Text>{item.description ? <Text style={[s.start, s.note]}>{item.description}</Text> : null}</View>
              <Text style={[s.end, s.cQty]}>{String(item.quantity)}</Text>
              <Text style={[s.end, s.cAmount, s.bold]}>{money(lineTotal(item.quantity, item.unitPrice))}</Text>
            </View>
          ))}
        </View>
        <View style={s.summary} wrap={false}>
          <View style={s.grow} />
          <View style={s.totals}>
            {sums.discount || data.taxRate ? row(t.subtotal, cur(sums.subtotal)) : null}
            {sums.discount ? row(t.discount, cur(sums.discount)) : null}
            {data.taxRate ? row(t.tax, cur(sums.tax), data.taxRate) : null}
            <View style={s.grand}><Text style={[s.start, s.lead]}>{t.total}</Text><Text style={[s.end, s.grandValue]}>{cur(sums.total)}</Text></View>
          </View>
        </View>

        {data.schedule?.length ? section(t.schedule, data.schedule.map((p, i) => (
          <View key={i} style={s.detail} wrap={false}>
            <Text style={[s.start, s.grow]}>{p.label}</Text>
            <Text style={[s.end, s.pct, s.muted]}>{`${p.percent}%`}</Text>
            <Text style={[s.end, s.cAmount, s.flat, s.bold]}>{cur(parts[i])}</Text>
          </View>
        ))) : null}

        {data.clauses.length ? section(t.clauses, data.clauses.map((c, i) => (
          <View key={i} style={[s.term, { marginBottom: 8 }]} wrap={false}>
            <Text style={[s.start, s.termNo]}>{String(i + 1)}</Text>
            <View style={s.grow}>
              {c.title ? <Text style={[s.start, s.bold]}>{c.title}</Text> : null}
              <Text style={s.start}>{c.body}</Text>
            </View>
          </View>
        ))) : null}

        <View style={s.section} wrap={false}>
          <Text style={[s.start, s.heading]}>{t.signatures}</Text>
          <Text style={s.start}>{t.copies}</Text>
          <View style={[s.sign, { marginTop: 14 }]}>
            {[[t.first, "Ambrand Studio"], [t.second, data.client.name]].map(([label, name]) => (
              <View key={label} style={s.grow}>
                <Text style={[s.start, s.label]}>{label}</Text>
                <Text style={[s.start, s.lead]}>{name}</Text>
                {[t.name, t.signature].map((x) => <View key={x} style={[s.signBox, { flex: 0, marginTop: 34 }]}><Text style={[s.start, s.muted]}>{x}</Text></View>)}
              </View>
            ))}
          </View>
        </View>

        <View style={s.pageLine} fixed>
          <Text style={s.start}>{`${t.title} ${data.number}`}</Text>
          <Text style={s.end} render={({ pageNumber, totalPages }) => t.page(pageNumber, totalPages)} />
        </View>
      </Page>
    </Document>
  );
}
