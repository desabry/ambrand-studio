import { CURRENCIES, formTotals, fromRow, type DocRow } from "./form";
import { longDate, money } from "./text";

export type SendKind = "sent" | "reminder";
export type Channel = "whatsapp" | "email" | "share";
export const CHANNEL_LABEL: Record<Channel, string> = { whatsapp: "WhatsApp", email: "Email", share: "Shared file" };
export type SentMessage = { id: string; document_id: string; kind: SendKind; channel: Channel; created_at: string };

/** The message that goes with a document, in the document's own language. The person can change it before sending. */
export function messageFor(r: DocRow, kind: SendKind, today: string) {
  const f = fromRow(r), sums = formTotals(f), no = r.number;
  const amount = (n: number) => `${money(n)} ${CURRENCIES[r.currency]?.[r.lang] ?? r.currency}`;
  const date = longDate(r.until_date, r.lang), who = f.client.contact.trim() || f.client.name.trim(), work = f.project.trim();
  const late = r.until_date < today;
  const invoice = r.kind === "invoice";
  if (r.lang === "ar") {
    const about = work ? ` الخاص بـ «${work}»` : "", bill = work ? ` الخاصة بـ «${work}»` : "";
    const body = invoice
      ? kind === "sent" ? `مرفق الفاتورة رقم ${no}${bill}.\nالمبلغ المستحق: ${amount(sums.due)}\nتاريخ الاستحقاق: ${date}`
        : `نود تذكيركم بالفاتورة رقم ${no}${bill}.\nالمبلغ المتبقي: ${amount(sums.due)}\n${late ? "كان موعد السداد" : "موعد السداد"}: ${date}\nإذا تم السداد بالفعل، برجاء إرسال صورة التحويل.`
      : kind === "sent" ? `مرفق عرض السعر رقم ${no}${about}.\nالإجمالي: ${amount(sums.total)}\nساري حتى: ${date}\nيسعدنا الرد على أي استفسار.`
        : `نود متابعة عرض السعر رقم ${no}${about}.\n${late ? "كان ساريًا حتى" : "ساري حتى"}: ${date}\nهل لديكم أي استفسار أو تعديل؟`;
    return { subject: `${invoice ? "فاتورة" : "عرض سعر"} ${no} من Ambrand Studio`, text: `أهلًا ${who}،\n${body}\n\nAmbrand Studio` };
  }
  const about = work ? ` for ${work}` : "";
  const body = invoice
    ? kind === "sent" ? `Please find attached invoice ${no}${about}.\nAmount due: ${amount(sums.due)}\nDue date: ${date}`
      : `This is a reminder about invoice ${no}${about}.\nAmount left: ${amount(sums.due)}\n${late ? "It was due on" : "Due on"}: ${date}\nIf you have already paid, please send us the transfer receipt.`
    : kind === "sent" ? `Please find attached quotation ${no}${about}.\nTotal: ${amount(sums.total)}\nValid until: ${date}\nWe are happy to answer any questions.`
      : `We are following up on quotation ${no}${about}.\n${late ? "It was valid until" : "Valid until"}: ${date}\nDo you have any questions or changes?`;
  return { subject: `${invoice ? "Invoice" : "Quotation"} ${no} from Ambrand Studio`, text: `Hello ${who},\n${body}\n\nAmbrand Studio` };
}
