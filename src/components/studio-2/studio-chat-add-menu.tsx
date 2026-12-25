"use client";

import { useState } from "react";
import { LibraryPicker } from "@/components/studio-2/library-view";
import { CHAT_ADD_KINDS, chatMediaKind, formatDuration, type ChatMediaCard } from "@/lib/studio-chat-media";
import type { LibraryItem, StudioAssetRole } from "@/lib/studio-2-library";

export function StudioChatAddMenu({
  en,
  items,
  onItems,
  onNote,
}: {
  en: boolean;
  items: ChatMediaCard[];
  onItems: (items: ChatMediaCard[]) => void;
  onNote: (note: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<StudioAssetRole | null>(null);

  async function browserDuration(file: File): Promise<number | null> {
    if (!file.type.startsWith("video/") && !file.type.startsWith("audio/")) return null;
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const media = document.createElement(file.type.startsWith("audio/") ? "audio" : "video");
      media.preload = "metadata";
      media.onloadedmetadata = () => {
        const duration = Number.isFinite(media.duration) ? media.duration : null;
        URL.revokeObjectURL(url);
        resolve(duration);
      };
      media.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      media.src = url;
    });
  }

  async function uploadFiles(files: File[], kindHint?: ChatMediaCard["kind"]) {
    const next = [...items];
    for (const file of files) {
      const localDuration = await browserDuration(file);
      const card: ChatMediaCard = {
        assetId: `pending-${file.name}-${file.size}`,
        fileName: file.name,
        kind: kindHint ?? chatMediaKind(file.type, file.name),
        mimeType: file.type || null,
        durationSeconds: localDuration,
        previewUrl: file.type.startsWith("image/") || file.type.startsWith("video/") ? URL.createObjectURL(file) : null,
        progress: 8,
      };
      next.push(card);
      onItems([...next]);
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/studio/library/media", { method: "POST", body });
      const payload = await response.json().catch(() => null) as { asset?: { id: string; mimeType?: string | null; durationSeconds?: number | null; previewUrl?: string | null; title?: string } } | null;
      const index = next.findIndex((item) => item.assetId === card.assetId);
      if (!response.ok || !payload?.asset) {
        if (index >= 0) next.splice(index, 1);
        onItems([...next]);
        onNote(en ? "The file was not saved." : "Het bestand is niet opgeslagen.");
        continue;
      }
      if (index >= 0) {
        next[index] = {
          assetId: payload.asset.id,
          fileName: payload.asset.title || file.name,
          kind: kindHint ?? chatMediaKind(payload.asset.mimeType, file.name),
          mimeType: payload.asset.mimeType ?? file.type,
          durationSeconds: payload.asset.durationSeconds ?? localDuration,
          previewUrl: payload.asset.previewUrl ?? card.previewUrl,
          progress: 100,
        };
      }
      onItems([...next]);
    }
    onNote(en ? "Files stay private in your library." : "Bestanden blijven privé in je bibliotheek.");
  }

  function addLibraryItem(item: LibraryItem, kind: ChatMediaCard["kind"]) {
    onItems([
      ...items,
      {
        assetId: item.id,
        fileName: item.name,
        kind,
        mimeType: item.mimeType ?? null,
        durationSeconds: item.durationSeconds ?? null,
        previewUrl: item.previewUrl,
        progress: 100,
      },
    ]);
    setPicking(null);
    setOpen(false);
  }

  return (
    <div className="s2-chat-add">
      <button className="s2-quiet" type="button" onClick={() => setOpen(true)}>{en ? "Add" : "Toevoegen"}</button>
      {items.length ? (
        <ul className="s2-chat-media-list">
          {items.map((item) => (
            <li key={item.assetId}>
              {item.previewUrl && item.kind === "video" ? (
                <video src={item.previewUrl} width={48} height={48} muted playsInline preload="metadata" />
              ) : item.previewUrl && item.kind !== "audio" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.previewUrl} alt="" width={48} height={48} />
              ) : <span className="s2-chat-media-kind">{item.kind}</span>}
              <span>
                <strong>{item.fileName}</strong>
                <small>{item.kind}{item.durationSeconds != null ? ` · ${formatDuration(item.durationSeconds)}` : ""}{item.progress < 100 ? ` · ${item.progress}%` : ""}</small>
              </span>
              <button type="button" className="s2-quiet" onClick={() => onItems(items.filter((row) => row.assetId !== item.assetId))}>{en ? "Remove" : "Verwijderen"}</button>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <div className="s2-sheet-back" role="presentation" onClick={() => setOpen(false)}>
          <div className="s2-sheet" role="dialog" aria-modal="true" aria-label={en ? "Add" : "Toevoegen"} onClick={(event) => event.stopPropagation()}>
            <div className="s2-handle" />
            <div className="s2-stack">
              {CHAT_ADD_KINDS.map((kind) => (
                kind.accept ? (
                  <label key={kind.id} className="s2-row">
                    <span>{en ? kind.en : kind.nl}</span>
                    <input
                      type="file"
                      multiple
                      accept={kind.accept}
                      hidden
                      onChange={(event) => {
                        const files = [...(event.target.files ?? [])];
                        event.target.value = "";
                        setOpen(false);
                        void uploadFiles(files, kind.id === "brand" ? "brand" : undefined);
                      }}
                    />
                  </label>
                ) : (
                  <button
                    key={kind.id}
                    type="button"
                    className="s2-row"
                    onClick={() => {
                      setOpen(false);
                      setPicking(kind.id === "characters" ? "PRIMARY_CHARACTER" : "REFERENCE_ONLY");
                    }}
                  >
                    <span>{en ? kind.en : kind.nl}</span>
                  </button>
                )
              ))}
            </div>
            <button type="button" className="s2-quiet" onClick={() => setOpen(false)}>{en ? "Cancel" : "Annuleren"}</button>
          </div>
        </div>
      ) : null}
      {picking ? (
        <LibraryPicker
          role={picking}
          locale={en ? "en" : "nl"}
          onClose={() => setPicking(null)}
          onUse={(item) => addLibraryItem(item, picking === "PRIMARY_CHARACTER" ? "character" : picking === "BRAND_REFERENCE" ? "brand" : chatMediaKind(item.mimeType, item.name))}
        />
      ) : null}
    </div>
  );
}
