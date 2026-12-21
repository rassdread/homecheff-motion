import assert from "node:assert/strict";
import test from "node:test";
import { customerPlanLabel, customerProjectCard, customerProjectStatus } from "@/lib/studio-2-customer-status";
import { studioThemeFromStorage } from "@/components/studio-2/use-studio-theme";

test("a saved dark choice stays dark and an empty choice stays light", () => {
  assert.equal(studioThemeFromStorage(null, null), "light");
  assert.equal(studioThemeFromStorage("light", null), "light");
  assert.equal(studioThemeFromStorage("dark", null), "dark");
  assert.equal(studioThemeFromStorage(null, "dark"), "dark");
  assert.equal(studioThemeFromStorage("dark", "light"), "light");
});

test("project statuses use customer language", () => {
  assert.equal(customerProjectStatus({ status: "generating" }), "We maken de beelden.");
  assert.equal(customerProjectStatus({ status: "needs_action" }), "Actie nodig");
  assert.equal(customerProjectStatus({ status: "completed" }), "Klaar");
  assert.equal(customerProjectStatus({ status: "failed", locale: "en" }), "Failed");
  assert.equal(customerProjectStatus({ status: "completed", sceneDecision: "pending" }), "Controleer je scène");
  assert.equal(customerProjectStatus({ status: "provider_job_9f" }), "Bezig");
});

test("a finished later version becomes the card the customer opens", () => {
  const parent = { id: "parent", status: "generating", sceneDecision: "approved", previewKind: "image" as const, previewUrl: "/scene.png" };
  const done = { id: "done", status: "completed", sourceProjectId: "parent", previewKind: "video" as const, previewUrl: "/video.mp4" };
  const card = customerProjectCard(parent, [parent, done]);
  assert.equal(card.hrefId, "done");
  assert.equal(card.status, "completed");
  assert.equal(card.sceneDecision, null);
  assert.equal(card.previewUrl, "/video.mp4");
  assert.equal(card.laterCount, 1);
  assert.equal(customerPlanLabel("free", "none", "nl"), "Gratis");
  assert.equal(customerPlanLabel("free", "active", "en"), "Free · Active");
});
