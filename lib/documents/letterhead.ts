import { PDFDocument } from "pdf-lib";

/**
 * Measurements of the official letterhead (page 1 of the PDF),
 * in PDF points from the top left of an A4 page (595.28 x 841.89).
 * The PDF itself is not in this repo: the repo is public and a blank letterhead can be misused.
 * Logo ends at y 92.3. Footer text runs y 785.5 to 808.4. Its side margins are 35.6 and 35.2.
 */
export const LETTERHEAD = {
  top: 110,
  bottom: 841.89 - 757,
  left: 35.6,
  right: 35.2,
  /** Page number line, between the content and the letterhead's footer. */
  pageLineTop: 764,
} as const;

/**
 * Puts the official letterhead, untouched and still vector, under every page of a document
 * that was rendered with a transparent background.
 */
export async function placeOnLetterhead(content: Uint8Array | ArrayBuffer, letterhead: Uint8Array | ArrayBuffer) {
  const out = await PDFDocument.create();
  const source = await PDFDocument.load(content);
  const [sheet] = await out.embedPdf(letterhead, [0]);
  const pages = await out.embedPages(source.getPages());
  for (const page of pages) {
    const p = out.addPage([sheet.width, sheet.height]);
    p.drawPage(sheet);
    p.drawPage(page, { x: 0, y: sheet.height - page.height });
  }
  const title = source.getTitle();
  if (title) out.setTitle(title, { showInWindowTitleBar: true });
  out.setAuthor("Ambrand Studio");
  return out.save();
}
