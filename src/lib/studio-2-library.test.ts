import assert from "node:assert/strict";
import test from "node:test";
import {
  assignLibraryPick,
  categoryForLibraryAsset,
  favoriteTarget,
  isPersistedLibraryId,
  itemFitsRole,
  LIBRARY_CATEGORIES,
  pageWindow,
  pickForSlot,
  selectionReference,
  type LibraryItem,
  type LibraryPick,
} from "@/lib/studio-2-library";

function item(partial: Partial<LibraryItem> & Pick<LibraryItem, "kind" | "id" | "categoryId">): LibraryItem {
  return {
    key: `${partial.kind}:${partial.id}`,
    name: partial.name ?? partial.id,
    previewUrl: partial.previewUrl ?? null,
    ...partial,
  };
}

test("the library home has six categories and does not list shared music", () => {
  assert.equal(LIBRARY_CATEGORIES.length, 6);
  assert.deepEqual(
    LIBRARY_CATEGORIES.map((row) => row.id),
    ["personages", "media", "audio", "plaatsen", "merk", "presets"]
  );
  assert.equal(categoryForLibraryAsset({ family: "music" }), "audio");
  assert.equal(categoryForLibraryAsset({ family: "upload", mimeType: "audio/wav" }), "audio");
  assert.equal(categoryForLibraryAsset({ family: "upload", mimeType: "image/png" }), "media");
  assert.equal(categoryForLibraryAsset({ family: "subtitle" }), null);
});

test("a character cannot fill a place, and a place does not replace the person", () => {
  const person = item({ kind: "character", id: "person-a", categoryId: "personages", name: "Personage A" });
  const place = item({ kind: "image", id: "stadium", categoryId: "media", name: "Stadion A" });
  assert.equal(itemFitsRole(person, "ENVIRONMENT_REFERENCE"), false);
  assert.equal(itemFitsRole(place, "PRIMARY_CHARACTER"), true);
  assert.equal(itemFitsRole(place, "ENVIRONMENT_REFERENCE"), true);
  assert.equal(itemFitsRole(place, "START_FRAME"), true);

  const personPick: LibraryPick = { slotId: "primary", role: "PRIMARY_CHARACTER", item: person };
  const placed = assignLibraryPick([personPick], {
    slotId: "place",
    role: "ENVIRONMENT_REFERENCE",
    item: place,
  });
  assert.ok(placed);
  assert.equal(pickForSlot(placed, "primary")?.item.id, "person-a");
  assert.equal(pickForSlot(placed, "place")?.item.id, "stadium");
  assert.equal(assignLibraryPick([personPick], { slotId: "place", role: "ENVIRONMENT_REFERENCE", item: person }), null);
});

test("frame roles stay separate and selection does not create a new id", () => {
  const start = item({ kind: "image", id: "start", categoryId: "media" });
  const end = item({ kind: "image", id: "end", categoryId: "media" });
  const picks = assignLibraryPick(
    [{ slotId: "start", role: "START_FRAME", item: start }],
    { slotId: "end", role: "END_FRAME", item: end }
  );
  assert.ok(picks);
  assert.equal(pickForSlot(picks, "start")?.item.id, "start");
  assert.equal(pickForSlot(picks, "end")?.item.id, "end");
  assert.deepEqual(selectionReference(picks[0]!), { kind: "image", id: "start", role: "START_FRAME" });
  assert.equal(isPersistedLibraryId("local:place"), false);
  assert.equal(isPersistedLibraryId("asset-1"), true);
});

test("favorites follow the existing account targets", () => {
  const photo = item({ kind: "image", id: "asset-1", categoryId: "media" });
  const place = item({ kind: "location", id: "place-1", categoryId: "plaatsen" });
  assert.deepEqual(favoriteTarget(photo), { targetKind: "asset", targetId: "asset-1" });
  assert.equal(favoriteTarget(place), null);
  assert.equal(favoriteTarget(item({ kind: "image", id: "local:1", categoryId: "media" })), null);
});

test("library pages stay bounded", () => {
  assert.deepEqual(pageWindow(1000, 0, 40), { offset: 0, limit: 40, hasMore: true });
  assert.deepEqual(pageWindow(1000, 960, 80), { offset: 960, limit: 40, hasMore: false });
  assert.equal(pageWindow(10, 0, 40).hasMore, false);
});
