import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { GeminiTrialReview } from "@/components/studio/gemini-trial-review";
import { comparisonBudget, PREPARED_EDITS } from "@/lib/studio-2-image-providers";
import { PREPARED_LATER_GEMINI_TESTS } from "@/lib/studio-2-masked-edit";

const ORIGINAL: Record<string, string> = {
  "scene-garden-water-repair": "/api/studio/customer-image-order?result=scene-garden-water-repair",
  "scene-garden-meet-repair": "/api/studio/customer-image-order?result=scene-garden-meet-repair",
  "scene-group-products": "/api/studio/customer-image-order?result=scene-group-products",
};

const HISTORICAL: Record<string, string> = {
  hair: "/api/studio/customer-image-order?result=scene-garden-water-repair",
  plants: "/api/studio/customer-image-order?result=scene-garden-water-repair",
  meeting: "/api/studio/customer-image-order?result=scene-garden-meet-repair",
  product: "/api/studio/customer-image-order?result=scene-group-products",
  shoes: "/api/studio/customer-image-order?result=scene-garden-water-repair",
};

export default function ComparisonPage() {
  const budget = comparisonBudget();
  const trial = path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f22-hair");
  const ready = existsSync(path.join(trial, "raw.png"));
  const report = existsSync(path.join(trial, "record.json")) ? readFileSync(path.join(trial, "record.json"), "utf8") : "";
  const difference = existsSync(path.join(trial, "difference-report.json")) ? readFileSync(path.join(trial, "difference-report.json"), "utf8") : "";
  return (
    <main style={{ padding: 24, maxWidth: 1100 }}>
      <h1>Beeldvergelijking</h1>
      <h2>Lokale opstelling, niet gegenereerd</h2>
      <p>Vier planten staan achteraan en één ervoor. Dit is geen Gemini-foto. <a href="/studio/app/compositie">Bekijk de opstelling</a>.</p>
      <a href="/api/studio/local-composition?file=concept.png"><img src="/api/studio/local-composition?file=concept.png" alt="Lokale opstelling" style={{ width: "min(100%, 360px)" }} /></a>
      <h2>Vijf versies van de opening</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <a href="/api/studio/customer-image-order?result=scene-garden-water-repair"><img src="/api/studio/customer-image-order?result=scene-garden-water-repair" alt="Oorspronkelijke waterplaat" style={{ width: "100%" }} /><span>Oorspronkelijk</span></a>
        <a href="/api/studio/gemini-edit?file=improved-feather.png"><img src="/api/studio/gemini-edit?file=improved-feather.png" alt="Haarcorrectie" style={{ width: "100%" }} /><span>Haarcorrectie</span></a>
        <a href="/api/studio/gemini-plant?file=composite-water.png"><img src="/api/studio/gemini-plant?file=composite-water.png" alt="Afgekeurde samenstelling" style={{ width: "100%" }} /><span>Afgekeurde samenstelling</span></a>
        <a href="/api/studio/gemini-scene?file=scene.png"><img src="/api/studio/gemini-scene?file=scene.png" alt="Eerste volledige opening" style={{ width: "100%" }} /><span>Eerste volledige opening, afgekeurd</span></a>
        {existsSync(path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "scene.png")) ? (
          <a href="/api/studio/gemini-opening?file=scene.png"><img src="/api/studio/gemini-opening?file=scene.png" alt="Opening met vier plus één" style={{ width: "100%" }} /><span>Vier plus één</span></a>
        ) : <p>De opening met vier plus één is nog niet ontvangen.</p>}
        {existsSync(path.join(process.cwd(), ".local-media", "orders", "gemini-trials", "phase-51f26-garden", "composition-sketch.png")) ? (
          <>
            <a href="/api/studio/gemini-opening?file=composition-sketch.png"><img src="/api/studio/gemini-opening?file=composition-sketch.png" alt="Compositieschets" style={{ width: "100%" }} /><span>Schets, niet meegestuurd</span></a>
            <a href="/api/studio/gemini-opening?file=count-check.png"><img src="/api/studio/gemini-opening?file=count-check.png" alt="Onbetrouwbare potmarkering" style={{ width: "100%" }} /><span>Potmarkering, lage zekerheid</span></a>
            <a href="/api/studio/gemini-opening?file=height-check.png"><img src="/api/studio/gemini-opening?file=height-check.png" alt="Hoogtecontrole" style={{ width: "100%" }} /><span>Hoogte, visueel</span></a>
          </>
        ) : null}
      </div>
      <details>
        <summary>Gebruikte referenties</summary>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
          <a href="/api/studio/gemini-scene?file=references/rasta-identity.jpg"><img src="/api/studio/gemini-scene?file=references/rasta-identity.jpg" alt="Rasta" style={{ width: "100%" }} /></a>
          <a href="/api/studio/gemini-scene?file=references/rasta-hair.jpg"><img src="/api/studio/gemini-scene?file=references/rasta-hair.jpg" alt="Haar" style={{ width: "100%" }} /></a>
          <a href="/api/studio/gemini-scene?file=references/cheff-identity.jpg"><img src="/api/studio/gemini-scene?file=references/cheff-identity.jpg" alt="CHEFF" style={{ width: "100%" }} /></a>
          <a href="/api/studio/gemini-scene?file=references/garden-environment.jpg"><img src="/api/studio/gemini-scene?file=references/garden-environment.jpg" alt="Tuin" style={{ width: "100%" }} /></a>
          <a href="/api/studio/gemini-opening?file=references/rasta-face.jpg"><img src="/api/studio/gemini-opening?file=references/rasta-face.jpg" alt="Rasta gezicht" style={{ width: "100%" }} /></a>
          <a href="/api/studio/gemini-opening?file=references/cheff-light.jpg"><img src="/api/studio/gemini-opening?file=references/cheff-light.jpg" alt="CHEFF licht" style={{ width: "100%" }} /></a>
        </div>
      </details>
      <p><a href="/studio/app/kandidaat">Kandidaat met geluid</a> · <a href="/studio/app/testlaag">Testconcept</a></p>
      <h2>Vijf planten</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <a href="/api/studio/gemini-edit?file=improved-feather.png"><img src="/api/studio/gemini-edit?file=improved-feather.png" alt="Waterplaat met verbeterd haar" style={{ width: "100%" }} /></a>
        <a href="/api/studio/image-comparison?asset=plants-height-preview"><img src="/api/studio/image-comparison?asset=plants-height-preview" alt="Beoogde hoogte" style={{ width: "100%" }} /></a>
        <a href="/api/studio/gemini-plant?file=raw.png"><img src="/api/studio/gemini-plant?file=raw.png" alt="Ontvangen plantenlaag" style={{ width: "100%", background: "#111" }} /></a>
        <a href="/api/studio/gemini-plant?file=composite-water.png"><img src="/api/studio/gemini-plant?file=composite-water.png" alt="Samengestelde waterplaat" style={{ width: "100%" }} /></a>
      </div>
      <h2>Haarmasker, nog voor de proef</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <figure>
          <a href="/api/studio/customer-image-order?result=scene-garden-water-repair"><img src="/api/studio/customer-image-order?result=scene-garden-water-repair" alt="Origineel" style={{ width: "100%" }} /></a>
          <figcaption>A. Origineel</figcaption>
        </figure>
        <figure>
          <a href="/api/studio/image-comparison?asset=hair-mask"><img src="/api/studio/image-comparison?asset=hair-mask" alt="Masker" style={{ width: "100%", background: "#111" }} /></a>
          <figcaption>B. Masker, wit mag veranderen</figcaption>
        </figure>
        <figure>
          <a href="/api/studio/image-comparison?asset=hair-overlay"><img src="/api/studio/image-comparison?asset=hair-overlay" alt="Masker op het origineel" style={{ width: "100%" }} /></a>
          <figcaption>C. Origineel met maskermarkering</figcaption>
        </figure>
        <figure>
          <a href="/api/studio/image-comparison?asset=hair-crop"><img src="/api/studio/image-comparison?asset=hair-crop" alt="Uitsnede" style={{ width: "100%" }} /></a>
          <figcaption>D. Uitsnede van het te wijzigen gebied</figcaption>
        </figure>
      </div>
      {ready ? (
        <section>
          <h2>Eerste Gemini-proef</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            <figure>
              <a href="/api/studio/gemini-edit?file=original.png"><img src="/api/studio/gemini-edit?file=original.png" alt="Origineel" style={{ width: "100%" }} /></a>
              <figcaption>Origineel</figcaption>
            </figure>
            <figure>
              <a href="/api/studio/gemini-edit?file=raw.png"><img src="/api/studio/gemini-edit?file=raw.png" alt="Gemini rechtstreeks" style={{ width: "100%" }} /></a>
              <figcaption>Gemini rechtstreeks</figcaption>
            </figure>
            <figure>
              <a href="/api/studio/gemini-edit?file=protected.png"><img src="/api/studio/gemini-edit?file=protected.png" alt="Eerste beschermde compositie" style={{ width: "100%" }} /></a>
              <figcaption>Eerste beschermde compositie</figcaption>
            </figure>
            <figure>
              <a href="/api/studio/gemini-edit?file=improved-feather.png"><img src="/api/studio/gemini-edit?file=improved-feather.png" alt="Verbeterde compositie" style={{ width: "100%" }} /></a>
              <figcaption>Verbeterde compositie</figcaption>
            </figure>
            <figure>
              <a href="/api/studio/gemini-edit?file=mask.png"><img src="/api/studio/gemini-edit?file=mask.png" alt="Oorspronkelijk masker" style={{ width: "100%", background: "#111" }} /></a>
              <figcaption>Oorspronkelijk masker</figcaption>
            </figure>
            <figure>
              <a href="/api/studio/gemini-edit?file=improved-mask.png"><img src="/api/studio/gemini-edit?file=improved-mask.png" alt="Verbeterd masker" style={{ width: "100%", background: "#111" }} /></a>
              <figcaption>Verbeterd masker</figcaption>
            </figure>
            <figure>
              <a href="/api/studio/gemini-edit?file=difference.png"><img src="/api/studio/gemini-edit?file=difference.png" alt="Verschilkaart" style={{ width: "100%", background: "#111" }} /></a>
              <figcaption>Verschilkaart</figcaption>
            </figure>
          </div>
          <h3>Haar, vergroot</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
            <a href="/api/studio/gemini-edit?file=crop-original.png"><img src="/api/studio/gemini-edit?file=crop-original.png" alt="Haar vooraf" style={{ width: "100%" }} /></a>
            <a href="/api/studio/gemini-edit?file=crop-raw.png"><img src="/api/studio/gemini-edit?file=crop-raw.png" alt="Haar Gemini" style={{ width: "100%" }} /></a>
            <a href="/api/studio/gemini-edit?file=crop-protected.png"><img src="/api/studio/gemini-edit?file=crop-protected.png" alt="Haar eerste bescherming" style={{ width: "100%" }} /></a>
            <a href="/api/studio/gemini-edit?file=crop-feather.png"><img src="/api/studio/gemini-edit?file=crop-feather.png" alt="Haar verbeterd" style={{ width: "100%" }} /></a>
            <a href="/api/studio/gemini-edit?file=crop-hair-context.png"><img src="/api/studio/gemini-edit?file=crop-hair-context.png" alt="Haar in context" style={{ width: "100%" }} /></a>
          </div>
          <details>
            <summary>Technische meting</summary>
            <pre>{report}</pre>
            <pre>{difference}</pre>
            <pre>{existsSync(path.join(trial, "improved-report.json")) ? readFileSync(path.join(trial, "improved-report.json"), "utf8") : ""}</pre>
          </details>
        </section>
      ) : null}
      <GeminiTrialReview ready={ready} />
      <p>{ready ? "De haarproef is uitgevoerd. De plantenlaag is daarna één keer gemaakt. Een model keurt zijn eigen beeld niet goed." : "De maskers staan klaar. De overige proeven zijn niet besteld."}</p>
      <h2>Plantenlaag, één keer gemaakt</h2>
      <p>De aparte laag is ontvangen en staat hierboven, samen met de waterplaat. De oude kleine planten blijven deels zichtbaar. Er is geen tweede aanvraag gedaan.</p>
      <a href="/api/studio/image-comparison?asset=plants-future-zone"><img src="/api/studio/image-comparison?asset=plants-future-zone" alt="Toekomstig plantengebied" style={{ width: "100%", maxWidth: 420 }} /></a>
      <h2>Overige proeven, niet verzonden</h2>
      <ul>
        {PREPARED_LATER_GEMINI_TESTS.filter((item) => item.id !== "plants").map((item) => (
          <li key={item.id}>{item.id}: {item.method} Verwacht {item.estimateUsd}. Risico: {item.risk}</li>
        ))}
      </ul>
      <p>De plantenlaag en daarna één volledige opening zijn al gemaakt. Deze pagina bestelt niets nieuws. Eerdere begroting: één proef ${budget.geminiOneUsd.toFixed(4)} tot ${budget.geminiOneCeilingUsd.toFixed(4)}. Drie tuinbewerkingen ${budget.geminiThreeGardenUsd.toFixed(4)} tot ${budget.geminiThreeGardenCeilingUsd.toFixed(4)}. Vijf proeven ${budget.geminiFiveUsd.toFixed(4)} tot ${budget.geminiFiveCeilingUsd.toFixed(4)}.</p>
      {PREPARED_EDITS.map((edit) => (
        <section key={edit.id} style={{ marginTop: 28 }}>
          <h2>{edit.customerLine}</h2>
          <p>Bron {edit.source}. Masker {edit.mask}. Verandert {edit.changes.join(", ")}. Blijft {edit.keeps.join(", ")}.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            <figure>
              <img src={ORIGINAL[edit.source]} alt="Origineel" style={{ width: "100%" }} />
              <figcaption>Origineel</figcaption>
            </figure>
            <figure>
              <img src={`/api/studio/image-comparison?asset=${edit.mask}-mask`} alt="Masker" style={{ width: "100%", background: "#111" }} />
              <figcaption>Masker, wit mag veranderen</figcaption>
            </figure>
            <figure>
              <img src={HISTORICAL[edit.id]} alt="Bestaand OpenAI-beeld" style={{ width: "100%" }} />
              <figcaption>Bestaand OpenAI-beeld, geen nieuwe bestelling</figcaption>
            </figure>
            <figure>
              <p>{edit.id === "hair" && ready ? "De uitgevoerde proef staat hierboven." : edit.id === "plants" ? "De aparte laag staat hierboven. Dit is geen nieuwe bestelling." : "Gemini: niet gegenereerd."}</p>
              <figcaption>Gemini</figcaption>
            </figure>
          </div>
        </section>
      ))}
      <p>
        <a href="/api/studio/image-comparison?asset=pixel-proof">Pixelbewijs</a>
        {" · "}
        <a href="/studio/app/proposal">Klantinterface</a>
      </p>
    </main>
  );
}
