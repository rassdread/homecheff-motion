"use client";

import { useEffect, useRef, useState } from "react";
import { handleLine, sceneSvg, type Scene, type Session } from "@/lib/studio-2-scene";

const KEY = "hc-bewerken-v1";
const CAST = [{ name: "Rasta" }, { name: "CHEFF" }, { name: "DESIGNER" }];
const OPENING = "Zet vier grote planten naast elkaar en de vijfde iets ervoor. Rasta geeft alleen die ene water. Laat CHEFF erbij staan.";

export default function EditScenePage() {
  const [session, setSession] = useState<Session>({ scene: null, past: [], future: [] });
  const [text, setText] = useState("");
  const [note, setNote] = useState("Testconcept. Er is niets besteld.");
  const [ready, setReady] = useState(false);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  useEffect(() => {
    const saved = window.localStorage.getItem(KEY);
    queueMicrotask(() => {
      if (saved) {
        const parsed = JSON.parse(saved) as Session;
        setSession(parsed);
        if (parsed.scene) setNote("Opgeslagen opstelling geladen.");
      } else {
        const fresh: Session = { scene: null, past: [], future: [] };
        const first = handleLine(fresh, OPENING, CAST);
        setSession(fresh);
        setNote(first.summary);
      }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) window.localStorage.setItem(KEY, JSON.stringify(session));
  }, [ready, session]);
  function send(message: string) {
    const clean = message.trim();
    if (!clean) return;
    const current = sessionRef.current;
    const result = handleLine(current, clean, CAST);
    const next = { scene: result.scene, past: current.past, future: current.future, baseline: current.baseline };
    sessionRef.current = next;
    setSession(next);
    setNote(result.visualChange ? result.summary : `${result.summary} Het beeld is niet veranderd.`);
    setText("");
  }
  async function save() {
    if (!session.scene) return;
    await fetch("/api/studio/scene-edit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scene: session.scene }) });
    setNote("Opgeslagen. Er is niets besteld.");
  }
  async function reopen() {
    const response = await fetch("/api/studio/scene-edit");
    const body = await response.json() as { scene?: Scene | null };
    if (!body.scene) return;
    setSession({ scene: body.scene, past: [], future: [], baseline: body.scene });
    setNote("Opnieuw geopend. De planten staan nog apart.");
  }
  const svg = session.scene ? sceneSvg(session.scene, false) : "";
  return (
    <main style={{ padding: 16, maxWidth: 720 }}>
      <h1>Testconcept</h1>
      <p>{note}</p>
      {svg ? <img alt="Bewerkbare opstelling" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} style={{ width: "min(100%, 360px)" }} /> : null}
      <form onSubmit={(event) => { event.preventDefault(); send(text); }}>
        <input aria-label="Bericht" value={text} onChange={(event) => setText(event.target.value)} style={{ width: "100%" }} />
        <button type="submit">Verstuur</button>
      </form>
      <p>
        <button type="button" onClick={() => send("ongedaan")}>Ongedaan</button>
        {" "}
        <button type="button" onClick={() => send("voer opnieuw uit")}>Opnieuw</button>
        {" "}
        <button type="button" onClick={() => void save()}>Bewaar</button>
        {" "}
        <button type="button" onClick={() => void reopen()}>Opnieuw openen</button>
      </p>
      <p>Planten: {session.scene?.objects.filter((item) => item.objectType === "plant").length ?? 0}. Personages: {session.scene?.objects.filter((item) => item.role === "character").map((item) => item.continuityId).join(", ") || "geen"}. Achtergrond: {session.scene?.location ?? "geen"}.</p>
    </main>
  );
}
