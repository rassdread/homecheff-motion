import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  studioCharacterViewerCanModify,
  studioCharacterViewerCanView,
} from "@/server/studio/studio-character-access";

describe("studio character access", () => {
  const owner = { id: "user-1", role: "user" as const };
  const other = { id: "user-2", role: "user" as const };
  const admin = { id: "admin-1", role: "admin" as const };
  const row = { ownerId: "user-1" };

  it("owner can view and modify", () => {
    assert.equal(studioCharacterViewerCanView(owner, row), true);
    assert.equal(studioCharacterViewerCanModify(owner, row), true);
  });

  it("other user cannot view or modify", () => {
    assert.equal(studioCharacterViewerCanView(other, row), false);
    assert.equal(studioCharacterViewerCanModify(other, row), false);
  });

  it("admin can view but not modify others", () => {
    assert.equal(studioCharacterViewerCanView(admin, row), true);
    assert.equal(studioCharacterViewerCanModify(admin, row), false);
  });

  it("HomeCheff owner can view official series characters without owning them", () => {
    const ownerEmail = { id: "homecheff-owner", role: "user" as const, email: "admin@homecheff.eu" };
    const series = { id: "cmxgs7c7h000xkw08txg58duk", ownerId: "steve" };
    const foreign = { id: "other-character", ownerId: "steve" };
    assert.equal(studioCharacterViewerCanView(ownerEmail, series), true);
    assert.equal(studioCharacterViewerCanView(ownerEmail, foreign), false);
    assert.equal(studioCharacterViewerCanModify(ownerEmail, series), false);
  });

  it("unrelated customers cannot view official series characters", () => {
    const customer = { id: "customer-1", role: "user" as const, email: "klant@example.com" };
    const series = { id: "cmxgs7c7h000xkw08txg58duk", ownerId: "steve" };
    assert.equal(studioCharacterViewerCanView(customer, series), false);
  });
});
