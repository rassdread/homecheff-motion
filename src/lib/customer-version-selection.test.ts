import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMotionVersionCatalogForProject } from "@/lib/motion-version-catalog";
import { resolveDetailCatalogSelection } from "@/lib/project-detail-bundle-selection";

function catalog() {
  return buildMotionVersionCatalogForProject({
    projectId: "comedy",
    exportOutputUrl: "https://cdn.example/v5.mp4",
    exportStatus: "completed",
    projectStatus: "completed",
    projectCleanUrl: null,
    durationSeconds: 0,
    renderVersions: [
      { id: "v1", renderVersionNumber: 1, status: "completed", isDefault: false, versionNote: "NL V1", finalVideoUrl: "https://cdn.example/v1.mp4", cleanVideoUrl: null, createdAt: "2026-12-13T00:00:00.000Z" },
      { id: "v2", renderVersionNumber: 2, status: "completed", isDefault: true, versionNote: "Montage v2", finalVideoUrl: "https://cdn.example/v2.mp4", cleanVideoUrl: "https://cdn.example/v2-clean.mp4", createdAt: "2026-12-13T12:00:00.000Z" },
      { id: "v5", renderVersionNumber: 5, status: "completed", isDefault: false, versionNote: "Voice lead 0.50s", finalVideoUrl: "https://cdn.example/v5.mp4", cleanVideoUrl: null, createdAt: "2026-12-14T20:00:00.000Z" },
    ],
    languageExports: [],
  });
}

describe("customer version selection", () => {
  it("keeps the persisted version when the page has no query", () => {
    const selected = resolveDetailCatalogSelection({
      catalog: catalog(),
      langFromUrl: null,
      versionFromUrl: null,
      selFromUrl: null,
    });
    assert.equal(selected.selectedCatalogSlot?.versionNote, "Montage v2");
    assert.equal(selected.selectedCatalogSlot?.isDefault, true);
  });

  it("opens an explicit historical render without making it active", () => {
    const selected = resolveDetailCatalogSelection({
      catalog: catalog(),
      langFromUrl: null,
      versionFromUrl: null,
      selFromUrl: null,
      renderVersionIdFromUrl: "v5",
    });
    assert.equal(selected.selectedCatalogSlot?.versionNote, "Voice lead 0.50s");
    assert.equal(selected.selectedCatalogSlot?.isDefault, false);
  });

  it("does not treat a zero image estimate as a real duration", () => {
    const slots = catalog().slotsByLanguage.nl ?? [];
    assert.ok(slots.every((slot) => slot.durationSeconds == null));
  });
});
