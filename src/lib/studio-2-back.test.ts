import assert from "node:assert/strict";
import test from "node:test";
import { studioBackTarget } from "@/lib/studio-2-back";

test("secondary screens return to their parent, not always home", () => {
  assert.equal(studioBackTarget("/studio/app"), null);
  assert.equal(studioBackTarget("/studio/app/projects/abc")?.href, "/studio/app/projects");
  assert.equal(studioBackTarget("/studio/app/library/media/asset/edit")?.nl, "Mijn media");
  assert.equal(studioBackTarget("/studio/app/library/media/asset")?.href, "/studio/app/library/media");
  assert.equal(studioBackTarget("/studio/app/library/personages/rasta")?.href, "/studio/app/library/personages");
  assert.equal(studioBackTarget("/studio/app/presets", "?group=fun")?.href, "/studio/app/presets");
  assert.equal(studioBackTarget("/studio/creative", "?group=sport")?.href, "/studio/app/presets?group=sport");
  assert.equal(studioBackTarget("/studio/creative", "?preset=red_carpet_moment")?.href, "/studio/app/presets?group=glamour");
  assert.equal(studioBackTarget("/studio/creative", "?preset=score_goal")?.href, "/studio/app/presets?group=sport");
  assert.equal(studioBackTarget("/studio/characters/abc")?.href, "/studio/app/library/personages");
  assert.equal(studioBackTarget("/studio/app/account/preferences")?.nl, "Account");
  assert.equal(studioBackTarget("/videos/cmxjiihvr0001p20292yody8e")?.href, "/studio/app/projects");
  assert.equal(studioBackTarget("/videos/cmxjiihvr0001p20292yody8e/versions")?.href, "/videos/cmxjiihvr0001p20292yody8e");
});
