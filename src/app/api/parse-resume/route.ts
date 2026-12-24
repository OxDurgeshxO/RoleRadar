import { NextResponse } from "next/server";
// Relative imports: the test build does not resolve the "@/" alias.
import { logFailure } from "../../../lib/log";
import { isRateLimited } from "../../../lib/rate-limit";
import { assertUnzippedSize, ZipTooLargeError } from "../../../lib/zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
const MIN_TEXT = 30;
// No resume is this long; stops a crafted PDF from tying up the function page after page.
const MAX_PDF_PAGES = 20;
// A .docx is a zip, and a tiny one can unpack to gigabytes. Photos barely shrink, so a real 5 MB file fits.
const MAX_UNZIPPED = 10 * 1024 * 1024; // 10 MB
// Measured: this much markup parses within a Worker's 128 MB of memory, 150,000 does not.
const MAX_WORD_MARKUP = 100_000;

/**
 * Extracts raw text from an uploaded resume file (PDF, DOCX, TXT/MD).
 * Returns the unprocessed text — cleaning + skill extraction happen in the
 * analysis pipeline itself.
 */
export async function POST(req: Request) {
  if (await isRateLimited(req, "parse")) {
    return NextResponse.json({ error: "Too many uploads. Please wait a minute." }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected a multipart form upload." }, { status: 400 });
  }

  const entry = form.get("file");
  if (!entry || typeof entry === "string") {
    return NextResponse.json({ error: "Attach your resume as a form field named 'file'." }, { status: 400 });
  }
  const file = entry as File;
  if (file.size === 0) return NextResponse.json({ error: "The uploaded file is empty." }, { status: 400 });
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "File is larger than 5 MB — please upload a smaller resume." }, { status: 413 });
  }

  const name = (file.name || "resume").toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  let text = "";
  let pages: number | null = null;

  try {
    if (name.endsWith(".pdf")) {
      // unpdf ships a serverless pdf.js build with no native addons, so it runs on
      // Node and on Cloudflare Workers alike.
      const { extractText } = await import("unpdf");
      const firstPages = Array.from({ length: MAX_PDF_PAGES }, (_, i) => i + 1); // unpdf skips pages past the end
      const out = await extractText(new Uint8Array(buffer), { pages: firstPages });
      text = out.text.join("");
      pages = out.totalPages;
    } else if (name.endsWith(".docx")) {
      assertUnzippedSize(buffer, MAX_UNZIPPED, MAX_WORD_MARKUP);
      const mammoth = await import("mammoth");
      const out = await mammoth.extractRawText({ buffer });
      text = out.value;
    } else if (name.endsWith(".txt") || name.endsWith(".md")) {
      text = buffer.toString("utf8");
    } else if (name.endsWith(".doc")) {
      return NextResponse.json(
        { error: "Legacy .doc files aren't supported — please save your resume as .docx or PDF." },
        { status: 415 },
      );
    } else {
      return NextResponse.json({ error: "Unsupported file type. Upload a PDF, DOCX, or TXT file." }, { status: 415 });
    }
  } catch (err) {
    if (err instanceof ZipTooLargeError) {
      return NextResponse.json(
        { error: "That Word file is too large once unpacked. Try a PDF, or copy-paste the text instead." },
        { status: 413 },
      );
    }
    logFailure(`parse-resume failed (${name.split(".").pop()})`, err);
    return NextResponse.json(
      { error: "We couldn't read that file — it may be corrupted or protected. Try copy-pasting the text instead." },
      { status: 422 },
    );
  }

  text = text.replace(/\r\n?/g, "\n").replace(/[\u00A0\u202F\u2009]/g, " ").trim();
  if (text.length < MIN_TEXT) {
    return NextResponse.json(
      { error: "We couldn't find enough text in that file — it might be a scanned image. Try copy-pasting instead." },
      { status: 422 },
    );
  }

  return NextResponse.json({
    text,
    file_name: file.name || "resume",
    chars: text.length,
    pages,
  });
}
