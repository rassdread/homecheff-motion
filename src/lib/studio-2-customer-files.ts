/**
 * File meaning in the customer chat.
 * Images, video and audio go through the existing library.
 * Documents are read locally when they are plain text. Nothing here calls a vision model.
 */

export type FileSupport = {
  extension: string;
  upload: "library" | "local-text" | "refused";
  preview: boolean;
  readable: boolean;
  analysis: "none" | "local-text" | "metadata";
  production: "reference" | "text" | "no";
};

const SUPPORT: FileSupport[] = [
  { extension: "jpg", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "jpeg", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "png", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "webp", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "gif", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "mp4", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "mov", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "webm", upload: "library", preview: true, readable: false, analysis: "metadata", production: "reference" },
  { extension: "mp3", upload: "library", preview: false, readable: false, analysis: "metadata", production: "reference" },
  { extension: "wav", upload: "library", preview: false, readable: false, analysis: "metadata", production: "reference" },
  { extension: "m4a", upload: "library", preview: false, readable: false, analysis: "metadata", production: "reference" },
  { extension: "ogg", upload: "library", preview: false, readable: false, analysis: "metadata", production: "reference" },
  { extension: "txt", upload: "local-text", preview: false, readable: true, analysis: "local-text", production: "text" },
  { extension: "md", upload: "local-text", preview: false, readable: true, analysis: "local-text", production: "text" },
  { extension: "csv", upload: "local-text", preview: false, readable: true, analysis: "local-text", production: "text" },
  { extension: "pdf", upload: "refused", preview: false, readable: false, analysis: "none", production: "no" },
  { extension: "docx", upload: "refused", preview: false, readable: false, analysis: "none", production: "no" },
  { extension: "xlsx", upload: "refused", preview: false, readable: false, analysis: "none", production: "no" },
  { extension: "pptx", upload: "refused", preview: false, readable: false, analysis: "none", production: "no" },
  { extension: "heic", upload: "refused", preview: false, readable: false, analysis: "none", production: "no" },
  { extension: "svg", upload: "refused", preview: false, readable: false, analysis: "none", production: "no" },
];

export function fileSupport(fileName: string): FileSupport {
  const extension = fileName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
  return SUPPORT.find((item) => item.extension === extension) ?? {
    extension,
    upload: "refused",
    preview: false,
    readable: false,
    analysis: "none",
    production: "no",
  };
}

export type FileRole = "product" | "character" | "clothing" | "place" | "logo" | "style" | "voice" | "music" | "instruction" | "problem" | "scenario" | "unknown";

export function inferFileRole(message: string, fileName: string): { role: FileRole; certain: boolean } {
  const name = fileName.toLocaleLowerCase("nl");
  const support = fileSupport(fileName);
  if (support.readable || support.extension === "csv") return { role: /prijs|brochure|scenario/.test(name) ? "scenario" : "instruction", certain: false };
  if (["mp3", "wav", "m4a", "ogg"].includes(support.extension)) {
    if (/(stem|voice|inspreken)/.test(message)) return { role: "voice", certain: false };
    if (/(muziek|music)/.test(message) || /(muziek|music)/.test(name)) return { role: "music", certain: true };
    return { role: "unknown", certain: false };
  }
  const text = `${message} ${name}`;
  if (/(logo|huisstijl)/.test(text)) return { role: "logo", certain: true };
  if (/(stem|voice|inspreken)/.test(text) && !/(opdracht|zegt)/.test(text)) return { role: "voice", certain: false };
  if (/(muziek|music)/.test(text)) return { role: "music", certain: /muziek/.test(text) };
  if (/(broek|kleding|outfit)/.test(text)) return { role: "clothing", certain: true };
  if (/(screenshot|hier verandert|probleem)/.test(text)) return { role: "problem", certain: true };
  if (/(zoiets|sfeer|voorbeeldvideo|stijl)/.test(text)) return { role: "style", certain: false };
  if (/(personage|van mij|mijn gezicht)/.test(text)) return { role: "character", certain: /van mij|mijn gezicht/.test(text) };
  if (/(product|boomp|foto)/.test(text)) return { role: "product", certain: /product|boomp/.test(text) };
  if (/(brochure|pdf|prijslijst|scenario)/.test(text)) return { role: "scenario", certain: false };
  return { role: "unknown", certain: false };
}

const ROLE_LABELS: Record<FileRole, { nl: string; en: string }> = {
  product: { nl: "Product", en: "Product" },
  character: { nl: "Personage", en: "Character" },
  clothing: { nl: "Kleding", en: "Clothing" },
  place: { nl: "Locatie", en: "Location" },
  logo: { nl: "Logo", en: "Logo" },
  style: { nl: "Stijl", en: "Style" },
  voice: { nl: "Stem", en: "Voice" },
  music: { nl: "Muziek", en: "Music" },
  instruction: { nl: "Tekst", en: "Text" },
  problem: { nl: "Probleem", en: "Problem" },
  scenario: { nl: "Scenario", en: "Scenario" },
  unknown: { nl: "Bijlage", en: "Attachment" },
};

export function customerRoleLabel(role: FileRole, locale: "nl" | "en" = "nl"): string {
  return ROLE_LABELS[role][locale];
}

export function productRetentionNote(role: FileRole): string | null {
  if (role !== "product") return null;
  return "Het originele productbeeld blijft de bron. Een gegenereerde variant wacht op controle.";
}

export type ChatAttachment = {
  id: string;
  name: string;
  role: FileRole;
  support: FileSupport["upload"];
  text: string | null;
  libraryId: string | null;
  progress?: number;
  error?: string;
};

export function attachmentFromName(name: string, message: string, text: string | null = null): ChatAttachment {
  const support = fileSupport(name);
  return {
    id: `${name}-${text?.length ?? 0}`,
    name,
    role: inferFileRole(message, name).role,
    support: support.upload,
    text: support.readable ? text : null,
    libraryId: null,
  };
}
