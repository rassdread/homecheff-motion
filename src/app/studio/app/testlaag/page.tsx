"use client";

import { useEffect, useState } from "react";
import { readContinuityRequest } from "@/lib/studio-2-continuity";

const KEY = "hc-testlaag-v1";
const CAST = [{ name: "Rasta", kind: "man" as const }, { name: "DESIGNER", kind: "woman" as const }, { name: "CHEFF", kind: "mascot" as const }];
const BEFORE = "/api/studio/customer-image-order?result=scene-garden-water-repair";
const AFTER = "/api/studio/local-composition?file=concept.png";

type View = {
  image: "before" | "after";
  scale: number;
  hidden: boolean;
  leftBack: boolean;
  scene: "deze" | "dame";
  music: string;
  note: string;
  focus: "alle" | "voorste" | "achter";
  backScale: number;
  beside: boolean;
};

type Store = { current: View; past: View[]; future: View[]; messages: string[] };

const START: View = { image: "before", scale: 1, hidden: false, leftBack: false, scene: "deze", music: "Reggae", note: "Testconcept. Er is niets besteld.", focus: "alle", backScale: 1, beside: false };

function apply(view: View, message: string): View {
  const reading = readContinuityRequest(message, CAST, []);
  const next = { ...view, note: reading?.summary ?? "Dat heb ik niet als beeldwijziging begrepen." };
  if (/gebruik deze/.test(message.toLocaleLowerCase("nl"))) next.image = "after";
  if (/kleine planten/.test(message.toLocaleLowerCase("nl")) && /weg/.test(message.toLocaleLowerCase("nl"))) next.hidden = true;
  if (/iets groter/.test(message.toLocaleLowerCase("nl")) && !/achterste/.test(message.toLocaleLowerCase("nl"))) next.scale = Math.round(view.scale * 1.15 * 100) / 100;
  if (/linker/.test(message.toLocaleLowerCase("nl")) && /achteren/.test(message.toLocaleLowerCase("nl"))) next.leftBack = true;
  if (/bij deze/.test(message.toLocaleLowerCase("nl"))) next.scene = "deze";
  if (/dezelfde vijf/.test(message.toLocaleLowerCase("nl"))) next.scene = "dame";
  if (/alleen de muziek/.test(message.toLocaleLowerCase("nl"))) next.music = "Alleen muziek, beelden blijven";
  if (/vorige maar staan/.test(message.toLocaleLowerCase("nl"))) next.image = "before";
  if (/voorste bedoel ik|alleen die ene/.test(message.toLocaleLowerCase("nl"))) next.focus = "voorste";
  if (/vier achteraan/.test(message.toLocaleLowerCase("nl"))) next.focus = "achter";
  if (/achterste iets groter/.test(message.toLocaleLowerCase("nl"))) next.backScale = Math.round(((view.backScale ?? 1) || 1) * 1.15 * 100) / 100;
  if (/naast die voorste/.test(message.toLocaleLowerCase("nl"))) next.beside = true;
  return next;
}

export default function TestLayerPage() {
  const [store, setStore] = useState<Store>({ current: START, past: [], future: [], messages: [] });
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const saved = window.localStorage.getItem(KEY);
    queueMicrotask(() => {
      if (saved) setStore(JSON.parse(saved) as Store);
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) window.localStorage.setItem(KEY, JSON.stringify(store));
  }, [store, ready]);
  function commit(next: View, message?: string) {
    setStore((current) => ({
      current: next,
      past: [...current.past, current.current],
      future: [],
      messages: message ? [...current.messages, message] : current.messages,
    }));
  }
  function send(message: string) {
    const clean = message.trim();
    if (!clean) return;
    const lower = clean.toLocaleLowerCase("nl");
    if (/ongedaan/.test(lower) || /zo was het beter/.test(lower) || /liever de vorige/.test(lower)) {
      setStore((current) => {
        const previous = current.past[current.past.length - 1];
        if (!previous) return { ...current, messages: [...current.messages, clean] };
        return { current: previous, past: current.past.slice(0, -1), future: [current.current, ...current.future], messages: [...current.messages, clean] };
      });
      setText("");
      return;
    }
    if (/toch maar weer/.test(lower) || /doe die nieuwe/.test(lower)) {
      setStore((current) => {
        const restored = current.future[0];
        if (!restored) return { ...current, messages: [...current.messages, clean] };
        return { current: restored, past: [...current.past, current.current], future: current.future.slice(1), messages: [...current.messages, clean] };
      });
      setText("");
      return;
    }
    commit(apply(store.current, clean), clean);
    setText("");
  }
  const view = store.current;
  return (
    <main style={{ padding: 16, maxWidth: 880 }}>
      <h1>Testconcept</h1>
      <p>{view.note}</p>
      <img src={view.image === "after" ? AFTER : BEFORE} alt={view.image === "after" ? "Gekozen haarcorrectie" : "Vorige plaat"} style={{ width: "100%", maxWidth: 360 }} />
      <p>{view.image === "after" ? "Het voorbeeld is een lokale opstelling, geen gegenereerde foto." : "Storyboard toont de vorige plaat."}</p>
      <div style={{ display: "flex", gap: 8, alignItems: "end", minHeight: 140 }}>
        {view.hidden ? <p>De kleine planten zijn weg.</p> : <p>Kleine planten zichtbaar.</p>}
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} style={{ width: 28 * view.scale, height: (index === 0 && view.leftBack ? 48 : 72) * view.scale, background: "#2f7d32", opacity: index === 0 && view.leftBack ? 0.45 : 1 }} />
        ))}
      </div>
      <p>Scène: {view.scene === "dame" ? "ook bij DESIGNER" : "alleen deze scène"}. Muziek: {view.music}. Schaal {view.scale}. Focus {view.focus ?? "alle"}. Achterste schaal {Number.isFinite(view.backScale) ? view.backScale : 1}. {view.beside ? "Het object staat naast de voorste." : "Geen extra verplaatsing."} Er is geen provideropdracht en geen HC-afschrijving.</p>
      <form onSubmit={(event) => { event.preventDefault(); send(text); }}>
        <input aria-label="Bericht" value={text} onChange={(event) => setText(event.target.value)} style={{ width: "100%" }} />
        <button type="submit">Verstuur</button>
      </form>
      <p>
        <button type="button" onClick={() => commit({ ...view, image: "after" })}>Deze gebruiken</button>
        {" "}
        <button type="button" onClick={() => send("Maak mijn laatste wijziging ongedaan.")}>Vorige behouden</button>
        {" "}
        <button type="button" onClick={() => send("Nog iets aanpassen")}>Nog iets aanpassen</button>
        {" "}
        <button type="button" onClick={() => send("Gebruik dezelfde vijf ook bij die dame.")}>Bekijk de andere scènes</button>
      </p>
      <ul>{store.messages.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}</ul>
    </main>
  );
}
