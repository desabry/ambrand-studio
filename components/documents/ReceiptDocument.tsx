import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { Method, ReceiptData } from "@/lib/documents/payments";
import { longDate, money } from "@/lib/documents/text";
import { makeStyles } from "./CommercialDocument";

const COPY = {
  en: {
    title: "Receipt", number: "Number", date: "Payment date", invoice: "Invoice", taxNumber: "Tax number", from: "Received from", project: "Project",
    amount: "Amount received", method: "Payment method", note: "Note", total: "Invoice total", before: "Received before", left: "Left to pay",
    receiver: "Received by", signature: "Signature",
    methods: { cash: "Cash", bank: "Bank transfer", instapay: "InstaPay", wallet: "Mobile wallet", cheque: "Cheque", other: "Other" } as Record<Method, string>,
  },
  ar: {
    title: "إيصال استلام", number: "الرقم", date: "تاريخ الدفع", invoice: "الفاتورة", taxNumber: "الرقم الضريبي", from: "استلمنا من", project: "المشروع",
    amount: "المبلغ المستلم", method: "طريقة الدفع", note: "ملاحظة", total: "إجمالي الفاتورة", before: "المستلم من قبل", left: "المتبقي",
    receiver: "اسم المستلم", signature: "التوقيع",
    methods: { cash: "نقدًا", bank: "تحويل بنكي", instapay: "InstaPay", wallet: "محفظة إلكترونية", cheque: "شيك", other: "طريقة أخرى" } as Record<Method, string>,
  },
} as const;

/** A receipt for one payment, laid out on the letterhead like the invoice it belongs to. */
export function ReceiptDocument({ data }: { data: ReceiptData }) {
  const t = COPY[data.lang];
  const s = makeStyles(data.lang);
  const cur = (n: number) => `${money(n)} ${data.currency}`;
  const left = Math.round((data.total - data.before - data.amount) * 100) / 100;
  const meta: [string, string][] = [[t.number, data.number], [t.date, longDate(data.date, data.lang)], [t.invoice, data.invoice]];
  if (data.taxNumber) meta.push([t.taxNumber, data.taxNumber]);
  const details: [string, string][] = [];
  if (data.method) details.push([t.method, t.methods[data.method]]);
  if (data.note) details.push([t.note, data.note]);

  return (
    <Document title={`${t.title} ${data.number}`} author="Ambrand Studio" language={data.lang}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={[s.start, s.title]}>{t.title}</Text>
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
            <Text style={[s.start, s.label]}>{t.from}</Text>
            <Text style={[s.start, s.lead]}>{data.client.name}</Text>
            {data.client.contact ? <Text style={s.start}>{data.client.contact}</Text> : null}
            {data.client.phone ? <Text style={s.ltrAtStart}>{data.client.phone}</Text> : null}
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

        <View style={[s.grand, { paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: "#010101", marginTop: 0 }]}>
          <Text style={[s.start, s.lead]}>{t.amount}</Text>
          <Text style={[s.end, s.grandValue]}>{cur(data.amount)}</Text>
        </View>

        <View style={s.summary} wrap={false}>
          <View style={s.grow}>
            {details.map(([label, value]) => (
              <View key={label} style={s.detail}>
                <Text style={[s.start, s.detailLabel]}>{label}</Text>
                <Text style={[s.start, s.grow, s.bold]}>{value}</Text>
              </View>
            ))}
          </View>
          <View style={s.totals}>
            {([[t.total, data.total], ...(data.before ? [[t.before, data.before]] : []), [t.left, left]] as [string, number][]).map(([label, n]) => (
              <View key={label} style={s.totalRow}>
                <Text style={[s.start, s.muted]}>{label}</Text>
                <Text style={[s.end, label === t.left ? s.bold : {}]}>{cur(n)}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[s.sign, { marginTop: 72 }]}>
          {[t.receiver, t.signature].map((label) => (
            <View key={label} style={s.signBox}><Text style={[s.start, s.muted]}>{label}</Text></View>
          ))}
          <View style={s.grow} />
        </View>

        <View style={s.pageLine} fixed>
          <Text style={s.start}>{`${t.title} ${data.number}`}</Text>
        </View>
      </Page>
    </Document>
  );
}
