"use client";

import { useState } from "react";

export function GeminiTrialReview({ ready }: { ready: boolean }) {
  const [position, setPosition] = useState(50);
  const [choice, setChoice] = useState("");
  async function choose(next: "use" | "keep-original" | "propose-other") {
    const response = await fetch("/api/studio/gemini-edit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ choice: next }),
    });
    if (response.ok) setChoice(next);
  }
  return (
    <section>
      <h2>Voor en na</h2>
      {ready ? (
        <div style={{ position: "relative", maxWidth: 420 }}>
          <img src="/api/studio/gemini-edit?file=original.png" alt="Origineel" style={{ width: "100%" }} />
          <img src="/api/studio/gemini-edit?file=improved-feather.png" alt="Na" style={{ position: "absolute", inset: 0, width: "100%", clipPath: `inset(0 ${100 - position}% 0 0)` }} />
          <input type="range" min={0} max={100} value={position} onChange={(event) => setPosition(Number(event.target.value))} aria-label="Voor en na" style={{ width: "100%" }} />
        </div>
      ) : <p>Het resultaat staat hier zodra de ene proef terug is.</p>}
      <p>
        <button type="button" onClick={() => void choose("use")}>Deze gebruiken</button>
        {" "}
        <button type="button" onClick={() => void choose("keep-original")}>Vorige behouden</button>
        {" "}
        <button type="button" onClick={() => void choose("propose-other")}>Nog iets aanpassen</button>
      </p>
      {choice ? <p>Keuze opgeslagen: {choice}. Er is niets bijbesteld.</p> : null}
    </section>
  );
}
