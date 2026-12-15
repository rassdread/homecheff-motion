/**
 * Rights classes for sound that a production may reuse.
 * The synthetic fixtures below are test tones, not a licensed catalog.
 */

export type AudioRights =
  | "PLATFORM_OWNED"
  | "PLATFORM_LICENSED"
  | "CUSTOMER_OWNED"
  | "PROJECT_SPECIFIC"
  | "REUSE_PROHIBITED"
  | "RIGHTS_UNKNOWN";

export type ReusableAudioAsset = {
  id: string;
  category: string;
  description: string;
  durationSeconds: number;
  format: "m4a";
  rights: AudioRights;
  commercialReuse: boolean;
  customerRestricted: boolean;
};

/** No shipped shutter, stadium or event file was found with a verified commercial license. */
export const VERIFIED_COMMERCIAL_AUDIO: ReusableAudioAsset[] = [];

export const STANDARD_AUDIO_GAPS = [
  "stadium ambience",
  "cheering audience",
  "football impact",
  "goal net",
  "whistle",
  "camera shutter",
  "event crowd",
  "footsteps",
  "garden birds",
  "restaurant room",
  "comedic sting",
] as const;

/** Local test tones. They may be reused inside this isolated test. They are not a customer library. */
export const SYNTHETIC_TEST_CUES: ReusableAudioAsset[] = [
  {
    id: "fixture-event-ambience",
    category: "red_carpet",
    description: "Synthetic room tone for the local red-carpet test.",
    durationSeconds: 5,
    format: "m4a",
    rights: "PLATFORM_OWNED",
    commercialReuse: false,
    customerRestricted: true,
  },
  {
    id: "fixture-camera-shutter",
    category: "red_carpet",
    description: "Synthetic click for the local red-carpet test.",
    durationSeconds: 0.3,
    format: "m4a",
    rights: "PLATFORM_OWNED",
    commercialReuse: false,
    customerRestricted: true,
  },
];

export function selectReusableCue(id: string): ReusableAudioAsset | null {
  const cue = SYNTHETIC_TEST_CUES.find((row) => row.id === id) ?? null;
  if (!cue || cue.rights === "REUSE_PROHIBITED" || cue.rights === "RIGHTS_UNKNOWN") return null;
  if (cue.rights === "CUSTOMER_OWNED" || cue.customerRestricted) return cue;
  return cue.commercialReuse ? cue : null;
}
