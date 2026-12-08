import { PDFParse } from "pdf-parse";
import { fromBuffer } from "yauzl";
import { SaxesParser } from "saxes";

export type DocumentFormat = "pdf" | "docx";
export const uploadLimit = 4 * 1024 * 1024;
const xmlLimit = 2 * 1024 * 1024;
const textLimit = 24_000;
const minimumTextLength = 30;
const ocrImageLimit = 12 * 1024 * 1024;
const ocrFailure =
  "The OCR service could not read this scan. Try uploading the file again.";

export class DocumentError extends Error {}

export function detectDocument(name: string, file: Buffer): DocumentFormat {
  if (/\.pdf$/i.test(name) && file.subarray(0, 5).toString("ascii") === "%PDF-")
    return "pdf";
  if (
    /\.docx$/i.test(name) &&
    file.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]))
  )
    return "docx";
  throw new DocumentError("Choose a valid PDF or DOCX file.");
}

function unpackDocument(file: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    fromBuffer(
      file,
      { lazyEntries: true, validateEntrySizes: true },
      (error, zip) => {
        if (error || !zip) {
          reject(new DocumentError("The DOCX file could not be opened."));
          return;
        }
        const fail = () => {
          zip.close();
          reject(
            new DocumentError(
              "The DOCX document is invalid or exceeds the extraction limits.",
            ),
          );
        };
        if (zip.entryCount > 400) {
          fail();
          return;
        }
        zip.on("error", fail);
        zip.on("end", fail);
        zip.on("entry", (entry) => {
          if (entry.fileName !== "word/document.xml") {
            zip.readEntry();
            return;
          }
          if (
            entry.uncompressedSize > xmlLimit ||
            entry.generalPurposeBitFlag & 1
          ) {
            fail();
            return;
          }
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) {
              fail();
              return;
            }
            const parts: Buffer[] = [];
            let length = 0;
            stream.on("error", fail);
            stream.on("data", (part: Buffer) => {
              length += part.length;
              if (length > xmlLimit) {
                stream.destroy();
                fail();
                return;
              }
              parts.push(part);
            });
            stream.on("end", () => {
              zip.removeListener("end", fail);
              zip.close();
              resolve(Buffer.concat(parts).toString("utf8"));
            });
          });
        });
        zip.readEntry();
      },
    );
  });
}

function extractDocx(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const wordNamespace =
    "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const parts: string[] = [];
  let inText = false;
  parser.on("doctype", () => {
    throw new DocumentError("Document type declarations are unsupported.");
  });
  parser.on("opentag", (tag) => {
    if (tag.uri !== wordNamespace) return;
    if (tag.local === "t") inText = true;
    if (tag.local === "tab") parts.push(" ");
    if (tag.local === "br") parts.push("\n");
  });
  parser.on("text", (value) => {
    if (inText) parts.push(value);
  });
  parser.on("closetag", (tag) => {
    if (tag.uri !== wordNamespace) return;
    if (tag.local === "t") inText = false;
    if (tag.local === "p") parts.push("\n");
  });
  parser.write(xml).close();
  return parts.join("");
}

function normalizeText(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim();
}

async function recognizePage(
  url: string,
  data: Uint8Array,
  deadline: AbortSignal,
) {
  if (!data.length)
    throw new DocumentError("A scanned page could not be rendered.");
  if (data.length > ocrImageLimit)
    throw new DocumentError("A scanned page exceeds the OCR image size limit.");
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: Buffer.from(data),
      redirect: "error",
      signal: AbortSignal.any([deadline, AbortSignal.timeout(20_000)]),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("OCR request failed");
    }
    const result = await response.json();
    if (typeof result?.text !== "string" || result.text.length > 8_000)
      throw new Error("Invalid OCR response");
    return result.text;
  } catch {
    throw new DocumentError(ocrFailure);
  }
}

export async function extractDocument(
  file: Buffer,
  format: DocumentFormat,
  ocrUrl?: string,
) {
  let raw: string;
  if (format === "docx") raw = extractDocx(await unpackDocument(file));
  else {
    const parser = new PDFParse({
      data: new Uint8Array(file),
      stopAtErrors: true,
      isEvalSupported: false,
    });
    try {
      const document = await parser.getInfo();
      if (document.total > 20)
        throw new DocumentError("Use a resume of 20 pages or fewer.");
      const extracted = await parser.getText({ pageJoiner: "\n" });
      raw = extracted.text;
      if (ocrUrl) {
        const hasReadableText = normalizeText(raw).length >= minimumTextLength;
        const scannedPages = extracted.pages
          .filter(({ text }) => {
            const length = normalizeText(text).length;
            return hasReadableText ? length === 0 : length < minimumTextLength;
          })
          .map(({ num }) => num);
        if (scannedPages.length) {
          const { pages } = await parser.getInfo({
            parsePageInfo: true,
            partial: scannedPages,
          });
          const deadline = AbortSignal.timeout(90_000);
          for (const { pageNumber, width, height } of pages) {
            const scale = Math.min(3, 2000 / Math.max(width, height));
            if (!(Math.min(width, height) * scale >= 1))
              throw new DocumentError("A scanned page has invalid dimensions.");
            if (deadline.aborted) throw new DocumentError(ocrFailure);
            const image = await parser.getScreenshot({
              partial: [pageNumber],
              scale,
              imageDataUrl: false,
            });
            const page = extracted.pages[pageNumber - 1];
            const text = await recognizePage(
              ocrUrl,
              image.pages[0].data,
              deadline,
            );
            if (normalizeText(text).length > normalizeText(page.text).length)
              page.text = text;
          }
          raw = extracted.pages.map(({ text }) => text).join("\n\n\n\n");
        }
      }
    } finally {
      await parser.destroy();
    }
  }
  const text = normalizeText(raw);
  if (text.length < minimumTextLength)
    throw new DocumentError(
      "No readable resume text was found. Scanned images need OCR before upload.",
    );
  if (text.length > textLimit)
    throw new DocumentError("The extracted text exceeds 24,000 characters.");
  return text;
}
