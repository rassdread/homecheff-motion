"use client";

import { useMemo, useState } from "react";
import { planObjectComposition } from "@/lib/studio-2-composition";
import { GENERIC_SCENARIOS, selectReferences, type ReferenceRecord } from "@/lib/studio-2-references";
import { handleLine, sceneSvg, type Session } from "@/lib/studio-2-scene";

export default function ScenarioPage() {
  const [active, setActive] = useState(GENERIC_SCENARIOS[0].id);
  const scenario = GENERIC_SCENARIOS.find((item) => item.id === active) ?? GENERIC_SCENARIOS[0];
  const planned = planObjectComposition(scenario.sentence);
  const library: ReferenceRecord[] = GENERIC_SCENARIOS.flatMap((item) => {
    const plan = planObjectComposition(item.sentence);
    if (!plan) return [];
    return [{
      assetId: item.id,
      ownerId: item.ownerId,
      projectId: item.id,
      assetType: "object" as const,
      identityId: plan.objectIdentity,
      previewUrl: null,
      sourceFile: `${item.id}.png`,
      contentHash: item.id,
      approvalStatus: "approved" as const,
      allowedUsage: ["object"],
      commercialUsage: "project-only" as const,
      reusable: true,
      status: "AVAILABLE_APPROVED" as const,
      note: "",
    }];
  });
  const selection = planned ? selectReferences({
    ownerId: scenario.ownerId,
    library,
    needs: [{ identityId: planned.objectIdentity, assetType: "object", copies: planned.totalObjectCount, identical: true }],
  }) : null;
  const svg = useMemo(() => {
    const session: Session = { scene: null, past: [], future: [] };
    const result = handleLine(session, scenario.sentence, []);
    return result.scene ? sceneSvg(result.scene, false) : "";
  }, [scenario.sentence]);
  return (
    <main style={{ padding: 16, maxWidth: 720 }}>
      <h1>Andere klanten</h1>
      <p>Elke klant ziet alleen het eigen bronbestand. Eén bron wordt meerdere keren geplaatst. Er wordt niets besteld.</p>
      <p>
        {GENERIC_SCENARIOS.map((item) => (
          <button key={item.id} type="button" onClick={() => setActive(item.id)}>{item.id}</button>
        ))}
      </p>
      <p>{scenario.sentence}</p>
      <p>Aantal: {planned?.totalObjectCount ?? "niet gelezen"}. Nieuwe generaties: {selection?.newGenerations ?? "onbekend"}. Gekozen eigenaar: {selection?.chosen[0]?.ownerId ?? "geen"}.</p>
      {svg ? <img alt="Lokale opstelling" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} style={{ width: "min(100%, 360px)" }} /> : <p>Deze zin maakt nog geen opstelling.</p>}
    </main>
  );
}
