/**
 * Studio chat multimedia. Reuses library upload, local probe and existing montage.
 * Technical analysis is local. Paid generation does not start here.
 */

export const CHAT_ADD_KINDS = [
  { id: "photos", nl: "Foto's", en: "Photos", accept: "image/jpeg,image/png,image/webp,image/gif" },
  { id: "videos", nl: "Video's om te bewerken", en: "Videos to edit", accept: "video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm" },
  { id: "video-reference", nl: "Videoreferenties", en: "Video references", accept: "video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm" },
  { id: "audio", nl: "Audio", en: "Audio", accept: "audio/*" },
  { id: "characters", nl: "Personages", en: "Characters", accept: "" },
  { id: "library", nl: "Bibliotheek", en: "Library", accept: "" },
  { id: "brand", nl: "Producten en merkassets", en: "Products and brand assets", accept: "image/jpeg,image/png,image/webp" },
] as const;

export type ChatMediaCard = {
  assetId: string;
  fileName: string;
  kind: import("@/lib/studio-2-library").LibraryItemKind;
  mimeType: string | null;
  durationSeconds: number | null;
  previewUrl: string | null;
  progress: number;
  role?: "edit" | "reference" | "product" | "outfit" | "start" | "middle" | "end";
  segment?: number;
  variantId?: string;
  state?: "uploading" | "processing" | "ready" | "error";
  error?: string;
};

export function readChatMedia(storage: Pick<Storage, "getItem">, key: string): ChatMediaCard[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(key) ?? "null");
    return Array.isArray(saved) ? saved.filter((item) => item?.assetId && item.progress === 100) : [];
  } catch {
    return [];
  }
}

export function writeChatMedia(storage: Pick<Storage, "setItem">, key: string, cards: ChatMediaCard[]) {
  storage.setItem(key, JSON.stringify(cards.filter((item) => item.progress === 100)));
}

export function chatMediaKind(mimeType: string | null | undefined, fileName = ""): ChatMediaCard["kind"] {
  const mime = (mimeType ?? "").toLowerCase();
  const name = fileName.toLowerCase();
  if (mime.startsWith("video/") || /\.(mp4|mov|webm)$/.test(name)) return "video";
  if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|ogg)$/.test(name)) return "audio";
  return "image";
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "";
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return minutes > 0 ? `${minutes}:${String(rest).padStart(2, "0")}` : `${rest}s`;
}

export type LocalVideoAnalysis = {
  assetId: string;
  fileName: string;
  durationSeconds: number | null;
  aspectRatio: string | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
  subtitleStreams: number;
  shots: Array<{ start: number; end: number }>;
  labels: string[];
  chargedHc: 0;
  semanticStatus: "not_offered";
};

export function localVideoAnalysisReply(items: LocalVideoAnalysis[]): string {
  if (!items.length) return "Er is nog geen geautoriseerde video om te analyseren.";
  const lines = items.map((item) => {
    const duration = item.durationSeconds == null ? "duur onbekend" : `${item.durationSeconds.toFixed(1)} seconden`;
    const aspect = item.aspectRatio || (item.width && item.height ? `${item.width}x${item.height}` : "beeldverhouding onbekend");
    const scenes = item.shots.length > 1 ? `${item.shots.length} lokale scènes` : "één doorlopend fragment";
    const audio = item.hasAudio ? "er is een audiospoor" : "geen audiospoor gemeten";
    const subs = item.subtitleStreams > 0 ? `${item.subtitleStreams} ondertitelspoor` : "geen ondertitelspoor";
    const labels = item.labels.length ? ` Lokale beeldlabels: ${item.labels.slice(0, 6).join(", ")}.` : "";
    return `${item.fileName}: ${duration}, ${aspect}, ${scenes}, ${audio}, ${subs}.${labels}`;
  });
  return [
    "Lokale videoanalyse, 0 HC. Inhoudelijke AI-analyse start niet vanzelf.",
    ...lines,
    "Wat wil je behouden, veranderen of opnieuw produceren? Gebruik alleen materiaal dat je bezit of waarvoor je toestemming hebt.",
  ].join(" ");
}

export function requestsSemanticVideoAnalysis(text: string): boolean {
  return /inhoudelijk|wat gebeurt er|zelfde concept|opnieuw maken met|analyseer.*(verhaal|inhoud)|semantisch/i.test(text);
}

export function requestsLocalMontage(text: string): boolean {
  const value = text.toLocaleLowerCase("nl");
  return (
    /samenvoeg|monteren|montage|knip|orden|overgang|voice-over|ondertitel|eindkaart|volume|exporteer|export/.test(value) &&
    /fragment|video|clip|audio|muziek|bestaande/.test(value)
  );
}

export function montageCostNote(): string {
  return "Lokale montage hergebruikt bestaande fragmenten en de bestaande montageworker. Dat is 0 HC. Analyse is lokaal 0 HC. Nieuwe AI-videogeneratie start niet wanneer montage volstaat. Betaalde generatie start alleen na toestemming.";
}
