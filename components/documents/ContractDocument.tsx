import type { ReactNode } from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ContractData } from "@/lib/documents/contracts";
import { docTotals, lineTotal, splitTotal } from "@/lib/documents/totals";
import { longDate, money } from "@/lib/documents/text";
import { makeStyles } from "./CommercialDocument";

const COPY = {
  en: {
    number: "Number", date: "Date", first: "First Party", second: "Second Party", name: "Name",
    work: "Services", qty: "Qty", amount: "Amount", subtotal: "Subtotal", discount: "Discount", tax: "VAT", total: "Total fees",
    schedule: "Payments", clauses: "Terms", signatures: "Signatures", signature: "Signature and stamp", ownSignature: "Signature",
    page: (n: number, t: number) => `Page ${n} of ${t}`,
  },
  ar: {
    number: "الرقم", date: "التاريخ", first: "الطرف الأول", second: "الطرف الثاني", name: "الاسم",
    work: "الخدمات", qty: "الكمية", amount: "الإجمالي", subtotal: "الإجمالي الفرعي", discount: "الخصم", tax: "ضريبة القيمة المضافة", total: "إجمالي المقابل",
    schedule: "الدفعات", clauses: "البنود", signatures: "التوقيعات", signature: "التوقيع والختم", ownSignature: "التوقيع",
    page: (n: number, t: number) => `صفحة ${n} من ${t}`,
  },
} as const;

/** Any contract, laid out on the letterhead like the quotations. What is empty prints as a line to write on. */
export function ContractDocument({ data }: { data: ContractData }) {
  const t = COPY[data.lang];
  const s = makeStyles(data.lang);
  const cur = (n: number) => `${money(n)} ${data.currency}`;
  const w = data.services;
  const sums = w ? docTotals({ items: w.items, discount: w.discount, taxRate: w.taxRate, paid: 0 }) : null;
  const parts = w && sums ? splitTotal(sums.total, w.schedule.map((p) => p.percent)) : [];
  const line = <View style={{ flex: 1, height: 12, borderBottomWidth: 0.5, borderBottomColor: "#8D9092" }} />;

  const party = (label: string, name: string, lines: [string, string, boolean?][]) => (
    <View style={s.party}>
      <Text style={[s.start, s.label]}>{label}</Text>
      {name ? <Text style={[s.start, s.lead]}>{name}</Text> : <View style={[s.sumLabel, { marginTop: 3, marginBottom: 5 }]}><Text style={[s.start, s.muted]}>{t.name}</Text>{line}</View>}
      {lines.map(([k, v, ltr]) => (
        <View key={k} style={[s.sumLabel, v ? {} : { marginTop: 3, marginBottom: 5 }]}>
          <Text style={[s.start, s.muted]}>{k}</Text>
          {v ? <Text style={[ltr ? s.ltrAtStart : s.start, { flexShrink: 1 }]}>{v}</Text> : line}
        </View>
      ))}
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

  const clause = (c: ContractData["clauses"][number], i: number) => (
    <View key={i} style={[s.term, { marginBottom: 8 }]} wrap={false}>
      <Text style={[s.start, s.termNo]}>{String(i + 1)}</Text>
      <View style={s.grow}>
        {c.title ? <Text style={[s.start, s.bold]}>{c.title}</Text> : null}
        <Text style={s.start}>{c.body}</Text>
      </View>
    </View>
  );
  // The last clause stays with the signatures, so nobody signs a page that holds none of the contract.
  const last = data.clauses.length - 1;
  const together = last > 0 && data.clauses[last].body.length < 1200;
  const clauses = data.clauses.slice(0, together ? last : last + 1);

  return (
    <Document title={`${data.title} ${data.number}`.trim()} author="Ambrand Studio" language={data.lang}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={[s.start, s.title]}>{data.title}</Text>
          <View style={s.meta}>
            {[[t.number, data.number], [t.date, data.date && longDate(data.date, data.lang)]].map(([label, value]) => (
              <View key={label} style={s.metaRow}><Text style={[s.start, s.label, value ? {} : { marginHorizontal: 4 }]}>{label}</Text>{value ? <Text style={[s.end, s.metaValue]}>{value}</Text> : line}</View>
            ))}
          </View>
        </View>

        <View style={s.parties}>
          {party(t.first, data.first.name, data.first.lines)}
          {party(t.second, data.second.name, data.second.lines)}
        </View>

        {data.details.length ? (
          <View style={{ marginBottom: w ? 14 : 0 }}>
            {data.details.map(([label, value]) => (
              <View key={label} style={s.detail} wrap={false}>
                <Text style={[s.start, s.detailLabel]}>{label}</Text>
                <View style={s.grow}>{(value || " ").split("\n").map((x, i) => <Text key={i} style={[s.start, s.bold]}>{x || " "}</Text>)}</View>
              </View>
            ))}
          </View>
        ) : null}

        {w && sums ? (
          <>
            <View>
              <View style={s.tableHead}>
                <Text style={[s.start, s.cItem, s.flat, s.columnHead]}>{t.work}</Text>
                <Text style={[s.end, s.cQty, s.flat, s.columnHead]}>{t.qty}</Text>
                <Text style={[s.end, s.cAmount, s.flat, s.columnHead]}>{t.amount}</Text>
              </View>
              {w.items.map((item, i) => (
                <View key={i} style={s.tableRow} wrap={false}>
                  <View style={s.cItem}><Text style={[s.start, s.lead]}>{item.title || " "}</Text>{item.description ? <Text style={[s.start, s.note]}>{item.description}</Text> : null}</View>
                  <Text style={[s.end, s.cQty]}>{item.quantity ? String(item.quantity) : ""}</Text>
                  <Text style={[s.end, s.cAmount, s.bold]}>{item.quantity ? money(lineTotal(item.quantity, item.unitPrice)) : ""}</Text>
                </View>
              ))}
            </View>
            <View style={s.summary} wrap={false}>
              <View style={s.grow} />
              <View style={s.totals}>
                {sums.discount || w.taxRate ? row(t.subtotal, cur(sums.subtotal)) : null}
                {sums.discount ? row(t.discount, cur(sums.discount)) : null}
                {w.taxRate ? row(t.tax, cur(sums.tax), w.taxRate) : null}
                <View style={s.grand}><Text style={[s.start, s.lead]}>{t.total}</Text><Text style={[s.end, s.grandValue]}>{sums.total ? cur(sums.total) : " "}</Text></View>
              </View>
            </View>
            {w.schedule.length ? section(t.schedule, w.schedule.map((p, i) => (
              <View key={i} style={s.detail} wrap={false}>
                <Text style={[s.start, s.grow]}>{p.label || " "}</Text>
                <Text style={[s.end, s.pct, s.muted]}>{p.percent ? `${p.percent}%` : " "}</Text>
                <Text style={[s.end, s.cAmount, s.flat, s.bold]}>{p.percent ? cur(parts[i]) : " "}</Text>
              </View>
            ))) : null}
          </>
        ) : null}

        {clauses.length ? section(t.clauses, clauses.map(clause)) : null}

        <View wrap={false}>
          {together ? clause(data.clauses[last], last) : null}
          <View style={s.section}>
            <Text style={[s.start, s.heading]}>{t.signatures}</Text>
            <Text style={s.start}>{data.copies}</Text>
            <View style={[s.sign, { marginTop: 14 }]}>
              {([[t.first, data.first.name, t.signature], [t.second, data.second.name || " ", data.stamp ? t.signature : t.ownSignature]] as const).map(([label, name, sign]) => (
                <View key={label} style={s.grow}>
                  <Text style={[s.start, s.label]}>{label}</Text>
                  <Text style={[s.start, s.lead]}>{name}</Text>
                  {[t.name, sign].map((x) => <View key={x} style={[s.signBox, { flex: 0, marginTop: 30 }]}><Text style={[s.start, s.muted]}>{x}</Text></View>)}
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={s.pageLine} fixed>
          <Text style={s.start}>{`${data.title} ${data.number}`.trim()}</Text>
          <Text style={s.end} render={({ pageNumber, totalPages }) => t.page(pageNumber, totalPages)} />
        </View>
      </Page>
    </Document>
  );
}
