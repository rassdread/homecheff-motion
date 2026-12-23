import assert from "node:assert/strict";
import test from "node:test";
import { contentDispositionHeader, safeDownloadFilename } from "./content-disposition";

function headerIsByteSafe(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 255) return false;
  }
  return true;
}

test("em-dash titles stay downloadable with ASCII fallback and UTF-8 filename", () => {
  const header = contentDispositionHeader("inline", "Stem — Nederlands");
  assert.match(header, /filename="Stem _ Nederlands"/);
  assert.match(header, /filename\*=UTF-8''Stem%20%E2%80%94%20Nederlands/);
  assert.equal(headerIsByteSafe(header), true);
  assert.doesNotThrow(() => new Headers({ "Content-Disposition": header }));
});

test("accents, quotes, emoji and international characters are encoded", () => {
  const header = contentDispositionHeader("attachment", 'Café "Zeezicht" 🎬 naïve');
  assert.match(header, /filename="Caf_ -Zeezicht- __ na_ve"/);
  assert.doesNotMatch(header, /filename="[^"]*[^\x20-\x7E]/);
  assert.match(header, /filename\*=UTF-8''/);
  assert.match(header, /Caf%C3%A9/);
  assert.match(header, /%F0%9F%8E%AC/);
  assert.equal(headerIsByteSafe(header), true);
  assert.doesNotThrow(() => new Headers({ "Content-Disposition": header }));
});

test("unsafe path characters and header injection are stripped", () => {
  const header = contentDispositionHeader(
    "attachment",
    "..\\..\\secret\r\nX-Injected: yes/../file\".mp4",
  );
  assert.doesNotMatch(header, /\r|\n/);
  assert.doesNotMatch(header, /filename="[^"]*[\\/]/);
  assert.match(header, /filename="/);
  assert.equal(headerIsByteSafe(header), true);
  assert.doesNotThrow(() => new Headers({ "Content-Disposition": header }));
});

test("empty titles fall back to a safe default name", () => {
  assert.equal(safeDownloadFilename("   "), "bestand");
  assert.match(contentDispositionHeader("inline", ""), /filename="bestand"/);
});
