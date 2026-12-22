import { fromRow, toDocData, type DocRow, type DocSettings } from "./form";
import type { DocData, DocLang } from "./types";

/** What a quotation keeps about its contract. Everything else comes from the quotation itself. */
export type ContractForm = { date: string; duration: string; clientRep: string; studioRep: string; clauses: string };
export type ContractData = Omit<DocData, "kind"> & { kind: "contract"; date: string; duration?: string; clientRep?: string; studioRep?: string; clauses: { title: string; body: string }[] };

/** A starting text, not legal advice: the page asks for a lawyer's review. A blank line separates clauses; the first line is the clause's title. */
export const DEFAULT_CLAUSES: Record<DocLang, string> = {
  ar: `نطاق العمل
يلتزم الطرف الأول بتنفيذ الخدمات الموضحة في الجدول أعلاه فقط. أي عمل إضافي يُتفق عليه كتابةً ويُسعَّر بشكل منفصل.

بدء العمل ومدته
تبدأ مدة التنفيذ بعد استلام الدفعة المقدمة وجميع المواد المطلوبة من الطرف الثاني. أي تأخير في إرسال المواد أو الرد على التصميمات يُضاف إلى المدة.

المقابل والسداد
يسدد الطرف الثاني المقابل حسب المبلغ والدفعات الموضحة أعلاه. للطرف الأول إيقاف العمل إذا تأخر سداد أي دفعة، حتى يتم السداد.

التعديلات
يشمل المقابل جولتين من التعديلات لكل بند. تُحسب الجولات الإضافية، وأي تغيير في الفكرة بعد اعتمادها، بشكل منفصل.

المواد المقدمة من الطرف الثاني
الطرف الثاني مسؤول عن صحة النصوص والبيانات والصور التي يقدمها، وعن حقه في استخدامها.

الملكية الفكرية
تنتقل ملكية التصميمات النهائية المعتمدة إلى الطرف الثاني بعد سداد كامل المقابل. تظل الأفكار والتصميمات غير المعتمدة ملكًا للطرف الأول.

عرض العمل
للطرف الأول عرض العمل النهائي ضمن أعماله بعد نشره أو تسليمه، ما لم يطلب الطرف الثاني غير ذلك كتابةً.

السرية
يحافظ كل طرف على سرية معلومات الطرف الآخر، ولا يشاركها إلا لغرض تنفيذ هذا العقد.

الإلغاء
لأي طرف إنهاء العقد بإخطار مكتوب. يسدد الطرف الثاني مقابل ما تم تنفيذه حتى تاريخ الإخطار، ولا تُرد الدفعة المقدمة إذا بدأ العمل.

القانون والخلافات
يخضع هذا العقد لقوانين جمهورية مصر العربية. يسعى الطرفان إلى حل أي خلاف وديًا أولًا، ثم تختص به المحاكم المصرية.`,
  en: `Scope of work
The First Party delivers only the services listed in the table above. Any extra work is agreed in writing and priced separately.

Start and duration
The work period starts once the deposit and all required materials from the Second Party are received. Delays in sending materials or feedback are added to it.

Fees and payment
The Second Party pays the fees as stated above. The First Party may pause the work while any payment is late.

Changes
The fees include two rounds of changes for each item. Further rounds, and any change of direction after approval, are priced separately.

Materials from the Second Party
The Second Party is responsible for the accuracy of the texts, data and images it provides, and for its right to use them.

Intellectual property
Ownership of the approved final designs passes to the Second Party once the full fees are paid. Ideas and designs that were not approved stay with the First Party.

Showing the work
The First Party may show the final work in its portfolio after it is published or delivered, unless the Second Party asks otherwise in writing.

Confidentiality
Each party keeps the other's information confidential and shares it only as needed to carry out this contract.

Cancellation
Either party may end this contract by written notice. The Second Party pays for the work done up to the date of the notice, and the deposit is not refunded once work has started.

Law and disputes
This contract is governed by the laws of the Arab Republic of Egypt. The parties try to settle any dispute amicably first, after which the Egyptian courts have jurisdiction.`,
};

export const contractNumber = (quotation: string) => quotation.replace(/^QT-/, "CT-");

export const clausesOf = (text: string) => text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).map((s) => {
  const [title, ...rest] = s.split("\n");
  const body = rest.join("\n").trim();
  return body ? { title: title.trim(), body } : { title: "", body: title.trim() };
});

export function toContract(r: DocRow, c: ContractForm, settings: DocSettings | null, number: string): ContractData {
  const line = (s: string) => s.trim() || undefined;
  return { ...toDocData(fromRow(r), contractNumber(number), settings), kind: "contract", reference: number, date: c.date, duration: line(c.duration), clientRep: line(c.clientRep), studioRep: line(c.studioRep), clauses: clausesOf(c.clauses) };
}
