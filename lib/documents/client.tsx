import { createClient } from "@/lib/supabase/client";
import type { ContractData } from "./contract";
import type { DocSettings } from "./form";
import type { ReceiptData } from "./payments";
import type { DocData } from "./types";

export const STATIONERY_BUCKET = "stationery";
export const LETTERHEAD_PATH = "letterhead.pdf";
export const DOC_COLS = "id,kind,number,lang,status,issue_date,until_date,client_name,currency,total,quotation_id,client_id,data";

let letterhead: Promise<ArrayBuffer | null> | null = null;
/** The official letterhead from private storage, or null when none is uploaded yet. */
export function getLetterhead() {
  letterhead ??= (async () => {
    const store = createClient().storage.from(STATIONERY_BUCKET);
    const { data: files, error: listError } = await store.list("", { search: LETTERHEAD_PATH });
    if (listError) throw new Error(listError.message);
    if (!files?.some((f) => f.name === LETTERHEAD_PATH)) return null;
    const { data, error } = await store.download(LETTERHEAD_PATH);
    if (error) throw new Error(error.message);
    return data.arrayBuffer();
  })();
  letterhead.catch(() => { letterhead = null; });
  return letterhead;
}

/** Checks that the file is one the documents can sit on, then replaces the stored letterhead. */
export async function saveLetterhead(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new Error("The letterhead must be a PDF under 5 MB.");
  const bytes = await file.arrayBuffer();
  const { PDFDocument } = await import("pdf-lib");
  let size: { width: number; height: number };
  try { size = (await PDFDocument.load(bytes)).getPage(0).getSize(); } catch { throw new Error("This file isn't a PDF we can read."); }
  if (Math.abs(size.width - 595.28) > 2 || Math.abs(size.height - 841.89) > 2) throw new Error("The letterhead must be A4, portrait.");
  const { error } = await createClient().storage.from(STATIONERY_BUCKET).upload(LETTERHEAD_PATH, file, { contentType: "application/pdf", upsert: true, cacheControl: "0" });
  if (error) throw new Error(error.message);
  letterhead = null;
}

export async function getDocSettings(): Promise<DocSettings> {
  const { data, error } = await createClient().from("document_settings").select("account_name,bank,account_number,instapay,tax_number,tax_rate,contract_ar,contract_en").single();
  if (error) throw new Error(error.message);
  return data as DocSettings;
}

let fontsReady = false;
/** Builds the PDF in the browser. Without a letterhead it returns the content on a blank page, for preview only. */
export async function buildPdf(data: DocData | ReceiptData | ContractData, sheet: ArrayBuffer | null): Promise<Uint8Array<ArrayBuffer>> {
  const [{ pdf }, doc, { ReceiptDocument }, { ContractDocument }, { placeOnLetterhead }] = await Promise.all([
    import("@react-pdf/renderer"), import("@/components/documents/CommercialDocument"), import("@/components/documents/ReceiptDocument"), import("@/components/documents/ContractDocument"), import("./letterhead"),
  ]);
  if (!fontsReady) { doc.registerDocumentFonts("/fonts"); fontsReady = true; }
  const page = data.kind === "receipt" ? <ReceiptDocument data={data} /> : data.kind === "contract" ? <ContractDocument data={data} /> : <doc.CommercialDocument data={data} />;
  const content = await (await pdf(page).toBlob()).arrayBuffer();
  return sheet ? new Uint8Array(await placeOnLetterhead(content, sheet)) : new Uint8Array(content);
}

export function downloadPdf(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
