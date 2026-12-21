/**
 * Chat edits for text, subtitles, branding and series finish.
 * These stay on overlay layers and do not start picture, motion or lipsync generation.
 */

export type StyleEdit = {
  local: true;
  pictureRegen: false;
  speechRegen: false;
  lipsyncRegen: false;
  summary: string;
  subtitleScale?: number;
  logoCorner?: "top-left" | "top-right";
  reusePreviousStyle?: boolean;
  holdBrandLonger?: boolean;
};

export function isStyleInstruction(message: string): boolean {
  const text = message.toLocaleLowerCase("nl");
  return /(ondertitel|tekststijl|logo|huisstijl|afsluiting|bedrijfsnaam|zelfde stijl|zelfde ondertiteling)/.test(text);
}

export function parseStyleInstruction(message: string): StyleEdit | null {
  const text = message.toLocaleLowerCase("nl");
  if (!isStyleInstruction(message)) return null;
  const edit: StyleEdit = {
    local: true,
    pictureRegen: false,
    speechRegen: false,
    lipsyncRegen: false,
    summary: "Alleen de tekst- of merklagen veranderen. Beeld, beweging en stemmen blijven staan.",
  };
  if (/ondertitel/.test(text) && /groter/.test(text)) edit.subtitleScale = 1.12;
  if (/logo/.test(text) && /(linksboven|links boven)/.test(text)) edit.logoCorner = "top-left";
  if (/zelfde (tekst)?stijl|zelfde ondertiteling|vorige video|huisstijl/.test(text)) edit.reusePreviousStyle = true;
  if (/bedrijfsnaam/.test(text) && /langer/.test(text)) edit.holdBrandLonger = true;
  if (/voortaan deze afsluiting/.test(text)) edit.reusePreviousStyle = true;
  return edit;
}
