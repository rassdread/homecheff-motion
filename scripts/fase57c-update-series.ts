import { homecheffSeriesIdentity } from "../src/lib/studio-series-identity";
import { loadSeriesLibrary, saveSeriesLibrary } from "../src/server/studio/live-series-store";
import { HOMECHEFF_LIVING_ROOM, HOMECHEFF_OUTDOOR_STALL, HOMECHEFF_PRODUCT_CLOSEUP } from "../src/lib/studio-live-scale";

async function main() {
  const ownerId = "cmsnergcy0000ih04f3fl6ljp";
  const stored = await loadSeriesLibrary(ownerId, "homecheff-comedy-series");
  if (!stored) throw new Error("SERIES_MISSING");
  const fresh = homecheffSeriesIdentity(ownerId);
  stored.identity.corrections = fresh.corrections;
  stored.identity.locations = [
    { id: HOMECHEFF_LIVING_ROOM.id, name: HOMECHEFF_LIVING_ROOM.name, referenceIds: HOMECHEFF_LIVING_ROOM.referenceIds },
    { id: HOMECHEFF_OUTDOOR_STALL.id, name: HOMECHEFF_OUTDOOR_STALL.name, referenceIds: HOMECHEFF_OUTDOOR_STALL.referenceIds },
    { id: HOMECHEFF_PRODUCT_CLOSEUP.id, name: HOMECHEFF_PRODUCT_CLOSEUP.name, referenceIds: HOMECHEFF_PRODUCT_CLOSEUP.referenceIds },
  ];
  stored.texts = fresh.corrections;
  stored.finalPose = fresh.finalPose;
  await saveSeriesLibrary(stored);
  console.log(JSON.stringify({ seriesId: stored.seriesId, characters: stored.identity.characters.map((item) => item.name), locations: stored.identity.locations.map((item) => item.id), corrections: stored.identity.corrections.length }));
}

void main();
