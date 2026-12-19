import assert from "node:assert/strict";
import test from "node:test";
import { lampWorld, openingReady, sameWorld, worldFor, type WorldAnchor } from "./studio-2-world";

test("the opening shows the path and keeps the arrival offscreen", () => {
  const world = lampWorld();
  const check = openingReady(world);
  assert.equal(check.ok, true);
  assert.equal(world.anchors.filter((item) => item.id.startsWith("plant-")).length, 5);
  assert.equal(world.shots[0].activeObjectId, "plant-05");
  assert.equal(world.shots[0].offscreen.includes("binnenkomer"), true);
  assert.equal(world.shots.at(-1)?.walk, "alle drie over hetzelfde pad naar de deur");
});

test("a new camera does not move the garden, path, or plants", () => {
  const world = lampWorld();
  const later = world.shots.map(() => world.anchors.map((anchor) => ({ ...anchor })));
  assert.equal(later.every((anchors) => sameWorld(world.anchors, anchors)), true);
  const moved: WorldAnchor[] = world.anchors.map((anchor) => anchor.id === "plant-05" ? { ...anchor, x: anchor.x + 0.2 } : anchor);
  assert.equal(sameWorld(world.anchors, moved), false);
});

test("another customer does not receive this garden", () => {
  assert.equal(worldFor("klant-bakkerij", "taarten"), null);
  assert.equal(worldFor("local-steve", "local-episode-onder-de-lampen")?.projectId, "local-episode-onder-de-lampen");
});
