import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { POST } from "../src/app/api/parse-resume/route";

// A minimal Word file with one line of text, kept inline so the repo holds no binaries.
const DOCX = Buffer.from(
  "UEsDBBQAAAAIADWyll1AE3eN3gAAAJwBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbH1QS07DMBC9iuUtiid0gRBK0gWUJbAoB7DsSWLhnzxuKb" +
  "dn0pYuUNXlzPvqdetD8GKPhVyKvbxXrRQYTbIuTr383L42j3I9dNufjCSYGqmXc635CYDMjEGTShkjI2MqQVc+ywRZmy89Iaza9gFMihVjberi" +
  "IYfuBUe981VsDvw+xbJciucTb4nqpc7ZO6Mrw7CgcFVX0NMN4T7af+2aczPFyiOHZpfp7pzwzjsUZ1F86FLfdGA7+E7Fgk1mFzhC3S56JS+Noz" +
  "N40S9uuSSDRDxw8OqCBO3iXw84zj38AlBLAwQUAAAACAA1spZdqQzPO6EAAAAWAQAACwAAAF9yZWxzLy5yZWxzjc87DsIwDAbgq0TeqVsGhFDT" +
  "LgiJFZUDRImbRjQPJeF1ezIwUMTAaPv3Z7ntH3ZmN4rJeMehqWpg5KRXxmkO5+Gw2kLftSeaRS6JNJmQWFlxicOUc9ghJjmRFanygVyZjD5akU" +
  "sZNQYhL0ITrut6g/HTgKXJjopDbIANz0D/yH4cjaS9l1dLLv848JUosoiaMoe7jwrVu10VFrBrcfFg9wJQSwMEFAAAAAgANbKWXaETY2S9AAAA" +
  "+QAAABEAAAB3b3JkL2RvY3VtZW50LnhtbEWPzU7DMAyAX8XKGZrCAaGq7YQ07cRh/D1ASEwT0diRE9bt7UnGgctnW7Y+2+PuHFc4oeTANKm7rl" +
  "eAZNkFWib18X64fVS7edwGx/YnIhWo85SHbVK+lDRona3HaHLHCan2vliiKbWURW8sLglbzLnq4qrv+/5BRxNINeUnu0uLqUEayvyUvYFXwzdw" +
  "vBTPBA5PuFa3wBaKhz3b75obcnDkXBbBt5dnwHMdCPVu7EbdNI1yZbryb5X+f2P+BVBLAQIUABQAAAAIADWyll1AE3eN3gAAAJwBAAATAAAAAA" +
  "AAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQAFAAAAAgANbKWXakMzzuhAAAAFgEAAAsAAAAAAAAAAAAAAIABDwEAAF9yZWxz" +
  "Ly5yZWxzUEsBAhQAFAAAAAgANbKWXaETY2S9AAAA+QAAABEAAAAAAAAAAAAAAIAB2QEAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAADAAMAuQ" +
  "AAAMUCAAAAAA==",
  "base64",
);

function upload(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<Response> {
  const form = new FormData();
  form.append("file", new File([bytes], name));
  return POST(new Request("http://localhost/api/parse-resume", { method: "POST", body: form }));
}

test("parse-resume: reads the text of a Word file", async () => {
  const res = await upload("resume.docx", new Uint8Array(DOCX));
  const body = await res.json();
  assert.equal(res.status, 200, body.error);
  assert.equal(body.text, "Asha Rao, Python developer with Docker and PostgreSQL experience.");
});

test("parse-resume: a broken Word file gets a clear 422", async () => {
  const res = await upload("resume.docx", new Uint8Array([1, 2, 3]));
  assert.equal(res.status, 422);
});

/** A zip with one entry that holds `content` but claims to unpack to `claimed` bytes. */
function zipBomb(content: Buffer, claimed: number): Uint8Array<ArrayBuffer> {
  const name = Buffer.from("word/document.xml");
  const packed = deflateRawSync(content);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(claimed, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(claimed, 24);
  central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + packed.length, 16);
  return new Uint8Array(Buffer.concat([local, name, packed, central, name, end]));
}

test("parse-resume: a small Word file that unpacks to a huge one is refused, even if it lies about its size", async () => {
  const spaces = Buffer.alloc(50 * 1024 * 1024, " ");
  const tags = Buffer.from("<w:p></w:p>".repeat(60_000)); // under 1 MB, but too much memory once parsed
  for (const [content, claimed] of [[spaces, spaces.length], [spaces, 100], [tags, tags.length]] as const) {
    const bytes = zipBomb(content, claimed);
    assert.ok(bytes.length < 100_000);
    const res = await upload("resume.docx", bytes);
    assert.equal(res.status, 413);
    assert.match((await res.json()).error, /too large once unpacked/);
  }
});

/** A plain PDF with one line of text per page. */
function pdf(pageCount: number): Uint8Array<ArrayBuffer> {
  const kids = Array.from({ length: pageCount }, (_, i) => `${4 + i * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (let i = 0; i < pageCount; i++) {
    const content = `BT /F1 12 Tf 20 100 Td (Resume line on page ${i + 1}.) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  }
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

test("parse-resume: reads a short PDF in full", async () => {
  const body = await (await upload("resume.pdf", pdf(2))).json();
  assert.equal(body.pages, 2);
  assert.match(body.text, /page 1\.[\s\S]*page 2\./);
});

test("parse-resume: only the first 20 pages of a long PDF are read", async () => {
  await upload("warm-up.pdf", pdf(1)); // load the PDF library before timing
  const shortStart = performance.now();
  await upload("resume.pdf", pdf(20));
  const shortMs = performance.now() - shortStart;
  const longStart = performance.now();
  const body = await (await upload("resume.pdf", pdf(3000))).json();
  const longMs = performance.now() - longStart;
  assert.equal(body.pages, 3000);
  assert.match(body.text, /page 20\./);
  assert.doesNotMatch(body.text, /page 21\./);
  console.log(`20 pages: ${Math.round(shortMs)} ms, 3000 pages: ${Math.round(longMs)} ms`);
});

test("parse-resume: uploads over the limit get 429, counted apart from analyses", async () => {
  const g = globalThis as Record<symbol, unknown>;
  const context = Symbol.for("__cloudflare-context__");
  const keys: string[] = [];
  const limit = async ({ key }: { key: string }) => ({ success: keys.push(key) <= 10 });
  g[context] = { env: { ANALYZE_LIMIT: { limit } }, cf: {}, ctx: {} };
  try {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await upload("resume.docx", new Uint8Array(DOCX))).status);
    assert.deepEqual(statuses, [...Array(10).fill(200), 429]);
    assert.ok(keys.every((k) => k.startsWith("parse:")));
  } finally {
    delete g[context];
  }
});
