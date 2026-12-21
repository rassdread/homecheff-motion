/**
 * Owner-approved outdoor location master.
 * Street View stays local. The approved reconstruction may be used as background pixels.
 */

export const LOCATION_MASTER_ID = "location-master-owner-approved";
export const LOCATION_MASTER_FILE = "location-master-owner-approved.jpg";
export const LOCATION_MASTER_PROVENANCE = "Door de eigenaar goedgekeurde AI-reconstructie van de locatie in Vlaardingen.";

export const LOCATION_MASTER_LAYOUT = {
  left: "Sweet & Salt",
  center: "houten oliebollenkraam",
  rightBackground: "Praxis",
  parkingMarksPerDivider: 4,
  stallOnRoad: false,
} as const;

export function locationMasterMayEnterVideo(): true {
  return true;
}

export function streetViewMayEnterVideoFromMaster(): false {
  return false;
}

export function locationCropPlan() {
  return {
    source: LOCATION_MASTER_FILE,
    portraitCrops: ["location-9x16-left", "location-9x16-center", "location-9x16-right"],
    panWhenLandscape: true,
    shrinkBuildings: false,
    inventParking: false,
  };
}
