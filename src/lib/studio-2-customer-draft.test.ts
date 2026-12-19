import assert from "node:assert/strict";
import test from "node:test";
import { composeCustomerMessage, draftKey, parseDraft } from "@/lib/studio-2-customer-draft";

test("a project draft does not open as another project's text", () => {
  const saved = JSON.stringify({ projectId: "a", prompt: "maak de muziek zachter", spoken: "hallo", subtitle: "hoi", notes: {} });
  const other = parseDraft(saved, "b", null, 1);
  assert.equal(other.prompt, "");
  assert.equal(other.spoken, "");
  assert.notEqual(draftKey("a", "v1"), draftKey("b", "v1"));
  assert.notEqual(draftKey("a", "v1"), draftKey(null, null));
});

test("spoken text and subtitles stay separate in one message", () => {
  const message = composeCustomerMessage({
    title: "Tuin",
    versionNumber: 2,
    prompt: "Zet mijn logo linksboven",
    timecode: 65,
    spoken: "Ik maak die regels niet",
    subtitle: "regels niet",
    onscreen: "HomeCheff",
    notes: { Muziek: "zachter" },
  });
  assert.match(message, /Tijdcode: 1:05/);
  assert.match(message, /Gesproken tekst: Ik maak die regels niet/);
  assert.match(message, /Ondertiteling: regels niet/);
  assert.match(message, /Tekst in beeld: HomeCheff/);
  assert.match(message, /Zet mijn logo linksboven/);
});
