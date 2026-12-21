/**
 * Calm customer progress labels. Internal QC language stays out of the customer UI.
 */

export type CustomerProgressStage =
  | "preparing"
  | "making_images"
  | "bringing_to_life"
  | "sound"
  | "checking"
  | "finishing"
  | "needs_review"
  | "delivered";

export function customerProgressText(stage: CustomerProgressStage, locale: "nl" | "en" = "nl"): string {
  const nl: Record<CustomerProgressStage, string> = {
    preparing: "We bereiden je video voor.",
    making_images: "We maken de beelden.",
    bringing_to_life: "We brengen je verhaal tot leven.",
    sound: "We verfijnen het geluid.",
    checking: "We controleren je video.",
    finishing: "We leggen de laatste hand aan je video.",
    needs_review: "We kijken je video nog even intern na.",
    delivered: "Je video staat klaar.",
  };
  const en: Record<CustomerProgressStage, string> = {
    preparing: "We are preparing your video.",
    making_images: "We are making the pictures.",
    bringing_to_life: "We are bringing your story to life.",
    sound: "We are finishing the sound.",
    checking: "We are checking your video.",
    finishing: "We are putting the last touches on your video.",
    needs_review: "We are reviewing your video internally.",
    delivered: "Your video is ready.",
  };
  return locale === "en" ? en[stage] : nl[stage];
}
