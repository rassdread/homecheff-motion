"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { LibraryPicker } from "@/components/studio-2/library-view";
import { CHAT_ADD_KINDS, chatMediaKind, formatDuration, type ChatMediaCard } from "@/lib/studio-chat-media";
import type { LibraryItem } from "@/lib/studio-2-library";
import { uploadStudioLibraryMedia } from "@/lib/studio-chat-upload";

export function StudioChatAddMenu({
  en,
  items,
  onItems,
  onNote,
  preferredImageRole,
}: {
  en: boolean;
  items: ChatMediaCard[];
  onItems: Dispatch<SetStateAction<ChatMediaCard[]>>;
  onNote: (note: string) => void;
  preferredImageRole?: ChatMediaCard["role"];
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<"characters" | "all" | "edit" | "reference" | null>(null);
  const retries = useRef(new Map<string, { file: File; role: ChatMediaCard["role"] }>());

  async function uploadFile(file: File, role?: ChatMediaCard["role"], assetId = `pending-${crypto.randomUUID()}`) {
    const card: ChatMediaCard = {
      assetId, role, fileName: file.name, kind: chatMediaKind(file.type, file.name), mimeType: file.type || null,
      durationSeconds: null, previewUrl: null, progress: 0, state: "uploading",
    };
    const update = (patch: Partial<ChatMediaCard>) => onItems((current) => current.map((item) => item.assetId === assetId ? { ...item, ...patch } : item));
    retries.current.set(assetId, { file, role });
    onItems((current) => current.some((item) => item.assetId === assetId)
      ? current.map((item) => item.assetId === assetId ? card : item) : [...current, card]);
    try {
      const asset = await uploadStudioLibraryMedia(file, (progress) => {
        update({ progress: Math.min(99, progress), state: progress >= 100 ? "processing" : "uploading" });
      }, en);
      retries.current.delete(assetId);
      onItems((current) => {
        if (current.some((item) => item.assetId === asset.id && item.role === role)) return current.filter((item) => item.assetId !== assetId);
        return current.map((item) => item.assetId !== assetId ? item : {
          ...item, assetId: asset.id, fileName: asset.title || file.name,
          mimeType: asset.mimeType ?? file.type, durationSeconds: asset.durationSeconds ?? null,
          previewUrl: asset.previewUrl ?? null, progress: 100, state: "ready",
        });
      });
      onNote(en ? "Saved privately in your library." : "Privé opgeslagen in je bibliotheek.");
    } catch (error) {
      update({ state: "error", error: error instanceof Error ? error.message : (en ? "The file was not saved." : "Het bestand is niet opgeslagen.") });
    }
  }

  function addLibraryItem(item: LibraryItem) {
    const role = item.kind === "video" ? (picking === "edit" ? "edit" : "reference") : item.kind === "image" ? preferredImageRole : undefined;
    onItems((current) => current.some((row) => row.assetId === item.id && row.role === role)
      ? current.filter((row) => row.assetId !== item.id || row.role !== role)
      : [...current, {
        assetId: item.id,
        fileName: item.name,
        kind: item.kind,
        role,
        mimeType: item.mimeType ?? null,
        durationSeconds: item.durationSeconds ?? null,
        previewUrl: item.previewUrl,
        progress: 100,
        state: "ready",
      }]);
  }

  return (
    <div className="s2-chat-add">
      <button className="s2-quiet" type="button" onClick={() => setOpen(true)}>{en ? "Add" : "Toevoegen"}</button>
      {items.length ? (
        <ul className="s2-chat-media-list">
          {items.map((item) => (
            <li key={`${item.assetId}:${item.role ?? ""}:${item.variantId ?? ""}`}>
              {item.previewUrl && item.kind === "video" ? (
                <video src={item.previewUrl} width={48} height={48} muted playsInline preload="none" />
              ) : item.previewUrl && item.kind !== "audio" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.previewUrl} alt="" width={48} height={48} loading="lazy" decoding="async" />
              ) : <span className="s2-chat-media-kind">{item.kind}</span>}
              <span>
                <strong>{item.fileName}</strong>
                <small role="status">{[
                  item.durationSeconds != null ? formatDuration(item.durationSeconds) : "",
                  item.state === "error" ? item.error :
                    item.state === "processing" ? (en ? "Uploaded · saving and checking" : "Geüpload · opslaan en controleren") :
                    item.progress < 100 ? `${en ? "Uploading" : "Uploaden"} · ${Math.round(item.progress)}%` : (en ? "Saved · available" : "Opgeslagen · beschikbaar"),
                ].filter(Boolean).join(" · ")}</small>
                {item.state === "error" ? <button type="button" className="s2-quiet" onClick={() => {
                  const retry = retries.current.get(item.assetId);
                  if (retry) void uploadFile(retry.file, retry.role, item.assetId);
                }}>{en ? "Retry upload" : "Upload opnieuw"}</button> : null}
                {item.progress === 100 && (item.kind === "image" || item.kind === "video") ? (
                  <label>
                    <span>{en ? "Use as" : "Gebruik als"}</span>
                    <select value={item.role ?? "reference"} onChange={(event) => {
                      const role = event.target.value as ChatMediaCard["role"];
                      onItems((current) => current.map((row) => row === item ? { ...row, role } : row));
                    }}>
                      <option value="reference">{en ? "Reference" : "Referentie"}</option>
                      {item.kind === "video" ? <option value="edit">{en ? "Video to edit" : "Video om te bewerken"}</option> : <>
                        <option value="product">{en ? "Product" : "Product"}</option>
                        <option value="outfit">{en ? "Outfit" : "Outfit"}</option>
                      </>}
                      <option value="start">{en ? "Start frame" : "Startbeeld"}</option>
                      <option value="middle">{en ? "Intermediate frame" : "Tussenbeeld"}</option>
                      <option value="end">{en ? "End frame" : "Eindbeeld"}</option>
                    </select>
                  </label>
                ) : null}
                {item.role === "start" || item.role === "middle" || item.role === "end" ? (
                  <label>{en ? "Scene" : "Scène"} <input type="number" min={1} max={99} value={item.segment ?? 1}
                    onChange={(event) => {
                      const segment = Math.min(99, Math.max(1, Number(event.target.value) || 1));
                      onItems((current) => current.map((row) => row === item ? { ...row, segment } : row));
                    }} /></label>
                ) : null}
              </span>
              <button type="button" className="s2-quiet" onClick={() => {
                retries.current.delete(item.assetId);
                onItems((current) => current.filter((row) => row !== item));
              }}>{en ? "Remove" : "Verwijderen"}</button>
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
                        const role = kind.id === "brand" ? "product" : kind.id === "videos" ? "edit" : kind.id === "video-reference" ? "reference" : undefined;
                        for (const file of files) void uploadFile(file, role);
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
                      setPicking(kind.id === "characters" ? "characters" : "all");
                    }}
                  >
                    <span>{en ? kind.en : kind.nl}</span>
                  </button>
                )
              ))}
              <button type="button" className="s2-row" onClick={() => { setOpen(false); setPicking("edit"); }}>{en ? "Edit video from library" : "Video uit bibliotheek bewerken"}</button>
            </div>
            <button type="button" className="s2-quiet" onClick={() => setOpen(false)}>{en ? "Cancel" : "Annuleren"}</button>
          </div>
        </div>
      ) : null}
      {picking ? (
        <LibraryPicker
          role="REFERENCE_ONLY"
          locale={en ? "en" : "nl"}
          onClose={() => setPicking(null)}
          onUse={addLibraryItem}
          acceptItem={(item) => picking === "characters" ? item.kind === "character" && Boolean(item.previewUrl) : picking === "edit" ? item.kind === "video" : item.kind !== "preset" && item.kind !== "character"}
          selectedIds={items.filter((item) => item.kind !== "video" || item.role === (picking === "edit" ? "edit" : "reference")).map((item) => item.assetId)}
        />
      ) : null}
    </div>
  );
}
