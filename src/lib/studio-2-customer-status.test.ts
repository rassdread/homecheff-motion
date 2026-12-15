import assert from "node:assert/strict";
import test from "node:test";
import { customerProjectStatus } from "@/lib/studio-2-customer-status";
import { studioThemeFromStorage } from "@/components/studio-2/use-studio-theme";

test("a saved dark choice stays dark and an empty choice stays light", () => {
  assert.equal(studioThemeFromStorage(null, null), "light");
  assert.equal(studioThemeFromStorage("light", null), "light");
  assert.equal(studioThemeFromStorage("dark", null), "dark");
  assert.equal(studioThemeFromStorage(null, "dark"), "dark");
  assert.equal(studioThemeFromStorage("dark", "light"), "light");
});

test("project statuses use customer language", () => {
  assert.equal(customerProjectStatus({ status: "generating" }), "Wordt gemaakt");
  assert.equal(customerProjectStatus({ status: "needs_action" }), "Actie nodig");
  assert.equal(customerProjectStatus({ status: "completed" }), "Klaar");
  assert.equal(customerProjectStatus({ status: "failed", locale: "en" }), "Failed");
  assert.equal(customerProjectStatus({ status: "completed", sceneDecision: "pending" }), "Controleer je scène");
  assert.equal(customerProjectStatus({ status: "provider_job_9f" }), "Bezig");
});
