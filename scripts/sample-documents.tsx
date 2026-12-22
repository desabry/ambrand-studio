// Writes sample quotations and invoices on the official letterhead.
// Run from the repo root: npx tsx scripts/sample-documents.tsx <letterhead.pdf> <output folder>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { CommercialDocument, registerDocumentFonts } from "@/components/documents/CommercialDocument";
import { placeOnLetterhead } from "@/lib/documents/letterhead";
import type { DocData, DocItem } from "@/lib/documents/types";

const [letterheadPath, out = "out-samples"] = process.argv.slice(2);
if (!letterheadPath) throw new Error("Pass the path of the letterhead PDF.");
registerDocumentFonts(path.resolve("fonts"));
const letterhead = readFileSync(letterheadPath);

const itemsAr: DocItem[] = [
  { title: "استراتيجية العلامة التجارية", description: "دراسة السوق والمنافسين، وتحديد الجمهور المستهدف، وصياغة رسالة العلامة ونبرة الصوت.", quantity: 1, unitPrice: 12000 },
  { title: "تصميم الشعار", description: "ثلاثة اتجاهات مبدئية، ثم تطوير الاتجاه المختار مع جولتين من التعديلات. التسليم بصيغ AI وSVG وPDF وPNG.", quantity: 1, unitPrice: 15000 },
  { title: "دليل الهوية البصرية", description: "الألوان والخطوط والمساحات الآمنة وقواعد الاستخدام الصحيح والخاطئ، في ملف PDF باللغتين العربية والإنجليزية.", quantity: 1, unitPrice: 10000 },
  { title: "المطبوعات المكتبية", description: "كارت شخصي، ورق رسمي A4، ظرف DL، وملف أوراق، جاهزة للطباعة.", quantity: 4, unitPrice: 1250 },
  { title: "تصميم التغليف", description: "تصميم عبوات المنتجات مع ملفات القص والطي (Die-cut) ونماذج ثلاثية الأبعاد للعرض.", quantity: 3, unitPrice: 3500 },
  { title: "تصميم وتطوير الموقع الإلكتروني", description: "موقع تعريفي حتى 6 صفحات باللغتين العربية والإنجليزية، متوافق مع الموبايل، مع لوحة تحكم لإدارة المحتوى.", quantity: 1, unitPrice: 28000 },
  { title: "قوالب السوشيال ميديا", description: "قوالب قابلة للتعديل لمنشورات وستوري Instagram وFacebook.", quantity: 12, unitPrice: 450.5 },
  { title: "فيديو موشن جرافيك", description: "فيديو تعريفي مدته 45 ثانية، يشمل السيناريو والتحريك والمؤثرات الصوتية.", quantity: 1, unitPrice: 9000 },
];
const itemsEn: DocItem[] = [
  { title: "Brand strategy", description: "Market and competitor review, target audience, brand message and tone of voice.", quantity: 1, unitPrice: 12000 },
  { title: "Logo design", description: "Three initial directions, then the chosen one developed with two rounds of changes. Delivered as AI, SVG, PDF and PNG.", quantity: 1, unitPrice: 15000 },
  { title: "Visual identity guidelines", description: "Colours, typefaces, clear space, and correct and incorrect usage, in one PDF in Arabic and English.", quantity: 1, unitPrice: 10000 },
  { title: "Stationery", description: "Business card, A4 letterhead, DL envelope and folder, ready for print.", quantity: 4, unitPrice: 1250 },
  { title: "Packaging design", description: "Product packs with die-cut and fold files, plus 3D mockups for presentation.", quantity: 3, unitPrice: 3500 },
  { title: "Website design and development", description: "Company website of up to 6 pages in Arabic and English, mobile friendly, with a dashboard for managing content.", quantity: 1, unitPrice: 28000 },
  { title: "Social media templates", description: "Editable post and story templates for Instagram and Facebook.", quantity: 12, unitPrice: 450.5 },
  { title: "Motion graphics video", description: "A 45 second introduction video, including script, animation and sound effects.", quantity: 1, unitPrice: 9000 },
];

const clientAr = { name: "شركة العميل التجريبي للتجارة", contact: "الأستاذ / اسم المسؤول", address: "القاهرة، مصر", phone: "+20 100 000 0000", email: "client@example.com" };
const clientEn = { name: "Sample Client Trading Co.", contact: "Contact name", address: "Cairo, Egypt", phone: "+20 100 000 0000", email: "client@example.com" };

const samples: Record<string, DocData> = {
  "quotation-ar": {
    kind: "quotation", lang: "ar", number: "QT-2026-0001", issueDate: "2026-12-22", untilDate: "2027-01-21",
    client: clientAr, project: "هوية بصرية متكاملة وموقع إلكتروني", currency: "ج.م", items: itemsAr, discount: 5000, taxRate: 14,
    schedule: [{ label: "دفعة مقدمة عند الموافقة", percent: 50 }, { label: "عند اعتماد التصميمات", percent: 30 }, { label: "قبل تسليم الملفات النهائية", percent: 20 }],
    terms: [
      "الأسعار سارية حتى التاريخ الموضح أعلاه.",
      "يبدأ العمل بعد استلام الدفعة المقدمة وجميع المواد المطلوبة من العميل.",
      "يشمل السعر جولتين من التعديلات لكل بند، وأي تعديلات إضافية تُحسب بشكل منفصل.",
      "تنتقل ملكية التصميمات النهائية إلى العميل بعد سداد كامل المبلغ.",
      "لا يشمل السعر تكاليف الطباعة أو الاستضافة أو شراء الصور والخطوط المدفوعة.",
    ],
    acceptance: true,
  },
  "invoice-ar": {
    kind: "invoice", lang: "ar", number: "INV-2026-0001", issueDate: "2026-12-22", untilDate: "2027-01-05", reference: "QT-2026-0001",
    client: clientAr, project: "هوية بصرية متكاملة", currency: "ج.م", items: itemsAr.slice(0, 4), taxRate: 14, paid: 20000,
    paymentDetails: [{ label: "اسم الحساب", value: "[يُضاف اسم الحساب]" }, { label: "البنك", value: "[يُضاف اسم البنك]" }, { label: "رقم الحساب / IBAN", value: "[يُضاف رقم الحساب]" }],
    terms: ["برجاء ذكر رقم الفاتورة INV-2026-0001 عند التحويل."],
  },
  "quotation-en": {
    kind: "quotation", lang: "en", number: "QT-2026-0001", issueDate: "2026-12-22", untilDate: "2027-01-21",
    client: clientEn, project: "Full visual identity and website", currency: "EGP", items: itemsEn, discount: 5000, taxRate: 14,
    schedule: [{ label: "Deposit on approval", percent: 50 }, { label: "On design sign-off", percent: 30 }, { label: "Before final files are delivered", percent: 20 }],
    terms: [
      "Prices are valid until the date shown above.",
      "Work starts once the deposit and all required client materials are received.",
      "Each item includes two rounds of changes. Further changes are quoted separately.",
      "Ownership of the final designs passes to the client once the full amount is paid.",
      "Printing, hosting, and paid photos or typefaces are not included.",
    ],
    acceptance: true,
  },
  "invoice-en": {
    kind: "invoice", lang: "en", number: "INV-2026-0001", issueDate: "2026-12-22", untilDate: "2027-01-05", reference: "QT-2026-0001",
    client: clientEn, project: "Full visual identity", currency: "EGP", items: itemsEn.slice(0, 4), taxRate: 14, paid: 20000,
    paymentDetails: [{ label: "Account name", value: "[add account name]" }, { label: "Bank", value: "[add bank name]" }, { label: "Account no. / IBAN", value: "[add account number]" }],
    terms: ["Please quote invoice number INV-2026-0001 with your transfer."],
  },
};

async function main() {
  mkdirSync(out, { recursive: true });
  for (const [name, data] of Object.entries(samples)) {
    const pdf = await placeOnLetterhead(await renderToBuffer(<CommercialDocument data={data} />), letterhead);
    writeFileSync(path.join(out, `sample-${name}.pdf`), pdf);
    console.log(name, `${Math.round(pdf.length / 1024)} KB`);
  }
}
main();
