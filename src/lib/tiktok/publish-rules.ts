export type PrivacyLevel = "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";

export type CommercialKind = "none" | "own_brand" | "branded_content" | "both";

export type DirectPostDraft = {
  title: string;
  hashtags: string;
  privacyLevel: PrivacyLevel | "";
  allowComment: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  commercialToggle: boolean;
  ownBrand: boolean;
  brandedContent: boolean;
  isAigc: boolean;
  musicSoundId: string | null;
  confirmed: boolean;
};

export type CreatorInfoView = {
  nickname: string;
  username: string | null;
  avatarUrl: string | null;
  privacyLevelOptions: PrivacyLevel[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number | null;
  canPost: boolean;
  blockReason: string | null;
};

export function commercialKind(draft: Pick<DirectPostDraft, "commercialToggle" | "ownBrand" | "brandedContent">): CommercialKind {
  if (!draft.commercialToggle) return "none";
  if (draft.ownBrand && draft.brandedContent) return "both";
  if (draft.brandedContent) return "branded_content";
  if (draft.ownBrand) return "own_brand";
  return "none";
}

export function brandedContentBlocksPrivate(kind: CommercialKind, privacy: PrivacyLevel | ""): boolean {
  return (kind === "branded_content" || kind === "both") && privacy === "SELF_ONLY";
}

export function declarationText(kind: CommercialKind): string {
  if (kind === "branded_content" || kind === "both") {
    return "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation";
  }
  return "By posting, you agree to TikTok's Music Usage Confirmation";
}

export function commercialPrompt(kind: CommercialKind): string | null {
  if (kind === "own_brand") return "Your photo/video will be labeled as 'Promotional content'";
  if (kind === "branded_content" || kind === "both") return "Your photo/video will be labeled as 'Paid partnership'";
  return null;
}

export function validateDirectPost(input: {
  draft: DirectPostDraft;
  creator: CreatorInfoView;
  videoDurationSec: number | null;
}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.creator.canPost) errors.push(input.creator.blockReason || "creator_cannot_post");
  if (!input.draft.privacyLevel) errors.push("privacy_required");
  if (input.draft.privacyLevel && !input.creator.privacyLevelOptions.includes(input.draft.privacyLevel)) {
    errors.push("privacy_level_option_mismatch");
  }
  if (input.draft.commercialToggle && !input.draft.ownBrand && !input.draft.brandedContent) {
    errors.push("commercial_choice_required");
  }
  if (brandedContentBlocksPrivate(commercialKind(input.draft), input.draft.privacyLevel)) {
    errors.push("branded_content_cannot_be_private");
  }
  if (input.draft.allowComment && input.creator.commentDisabled) errors.push("comment_disabled");
  if (input.draft.allowDuet && input.creator.duetDisabled) errors.push("duet_disabled");
  if (input.draft.allowStitch && input.creator.stitchDisabled) errors.push("stitch_disabled");
  if (
    input.videoDurationSec != null &&
    input.creator.maxVideoPostDurationSec != null &&
    input.videoDurationSec > input.creator.maxVideoPostDurationSec
  ) {
    errors.push("video_too_long");
  }
  if (!input.draft.confirmed) errors.push("explicit_confirmation_required");
  return { ok: errors.length === 0, errors };
}

export function defaultDirectPostDraft(): DirectPostDraft {
  return {
    title: "",
    hashtags: "",
    privacyLevel: "",
    allowComment: false,
    allowDuet: false,
    allowStitch: false,
    commercialToggle: false,
    ownBrand: false,
    brandedContent: false,
    isAigc: false,
    musicSoundId: null,
    confirmed: false,
  };
}

export function unauditedPrivacyOptions(options: PrivacyLevel[]): PrivacyLevel[] {
  return options.filter((option) => option === "SELF_ONLY");
}

export function captionWithHashtags(title: string, hashtags: string): string {
  const tags = hashtags.trim();
  if (!tags) return title.trim();
  return `${title.trim()} ${tags}`.trim();
}
