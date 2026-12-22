import test from "node:test";
import assert from "node:assert/strict";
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
