/**
 * Choose the latest approved affiliate review stills.
 * A later correction of the start or end plate replaces the earlier version for production reuse.
 */

import type { StoredLook } from "@/lib/studio-2-character";

export type ApprovedAffiliatePlates = {
  walkUrl: string;
  smokeUrl: string;
  revealUrl: string;
};

function latestLook(looks: StoredLook[], match: (look: StoredLook) => boolean): StoredLook | null {
  return looks
    .filter((look) => Boolean(look.imageUrl) && match(look))
    .sort((left, right) => (left.createdAt ?? "").localeCompare(right.createdAt ?? ""))
    .at(-1) ?? null;
}

export function selectApprovedAffiliateLooks(looks: StoredLook[]): { walk: StoredLook | null; smoke: StoredLook | null; reveal: StoredLook | null } {
  return {
    walk: latestLook(looks, (look) => /startplaat|affiliate-plate-walk/i.test(`${look.id} ${look.name}`)),
    smoke: latestLook(looks, (look) => look.id === "affiliate-plate-smoke" || /rookbedekking/i.test(look.name)),
    reveal: latestLook(looks, (look) => /eindplaat|affiliate-plate-reveal/i.test(`${look.id} ${look.name}`)),
  };
}

export function applyApprovedAffiliatePlates<T extends {
  id: string;
  plateUrl?: string;
  endPlateUrl?: string;
  plateApproved?: boolean;
  endPlateApproved?: boolean;
  plateReuseFrom?: string;
}>(shots: T[], plates: ApprovedAffiliatePlates): T[] {
  return shots.map((shot) => {
    if (shot.id === "affiliate-walk-smoke") {
      return {
        ...shot,
        plateUrl: shot.plateUrl || (shot.plateReuseFrom ? undefined : plates.walkUrl),
        endPlateUrl: shot.endPlateUrl || plates.smokeUrl,
        plateApproved: shot.plateReuseFrom ? shot.plateApproved : true,
        endPlateApproved: true,
      };
    }
    if (shot.id === "affiliate-smoke-reveal") {
      return {
        ...shot,
        plateUrl: shot.plateUrl || plates.smokeUrl,
        endPlateUrl: shot.endPlateUrl || plates.revealUrl,
        plateApproved: true,
        endPlateApproved: true,
      };
    }
    if (shot.id === "affiliate-dialogue") {
      return {
        ...shot,
        plateUrl: shot.plateUrl || plates.revealUrl,
        plateApproved: true,
      };
    }
    if (shot.id === "affiliate-eva-website") {
      return {
        ...shot,
        plateUrl: shot.plateUrl || "/studio/affiliate-website/start.png",
        plateApproved: true,
      };
    }
    return shot;
  });
}
