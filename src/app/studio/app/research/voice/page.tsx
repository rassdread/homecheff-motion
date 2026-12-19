import { notFound } from "next/navigation";
import { ComedyVoiceRecorder } from "@/components/studio/comedy-voice-recorder";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

export const dynamic = "force-dynamic";

export default function VoiceResearchPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Nederlandse stemopname</h1>
      <p className="text-sm text-zinc-600">
        Dit is de trainingsopname voor één Nederlandse stemkloon. De comedyzin zit niet in het script.
      </p>
      <ComedyVoiceRecorder />
      <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">Bewaarde opname</h2>
        <p>
          Het browserconcept van 16 december 2026, 23:48, is deze opname. Het origineel is ongewijzigd uit die browser gehaald: 158,9 seconden, audio/ogg.
        </p>
        <audio controls src="/api/studio/acceptance-media/sergio-nl-original.ogg" className="w-full" />
        <p>
          <a href="/api/studio/acceptance-media/sergio-nl-original.ogg" download="sergio-nl-origineel.ogg">Download het origineel</a>
        </p>
        <h2 className="font-semibold">Lokale niveau-aanpassing</h2>
        <p>
          Alleen stiller gezet, tot een piek van −1 dBFS. Pauzes, accent, ritme en intonatie zijn niet bewerkt. De korte vlakke piek rond 1:34 is niet teruggetekend. Dit is geen herstel van wat de compressie al heeft weggegooid.
        </p>
        <audio controls src="/api/studio/acceptance-media/sergio-nl-improved.wav" className="w-full" />
        <p>
          <a href="/api/studio/acceptance-media/sergio-nl-improved.wav" download="sergio-nl-lokaal-niveau.wav">Download de lokale kopie</a>
        </p>
      </section>
      <section id="takes" className="space-y-3 rounded-xl border border-violet-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">Drie echte uitvoeringen</h2>
        <p>
          Eén Instant Voice Clone, Sergio – Nederlands, privé. De trainingsfile is de niveau-gecorrigeerde opname, eenmaal als mp3 meegestuurd. De zin stond niet in de training. De woorden zijn overal dezelfde.
        </p>
        <h3 className="font-semibold">Trainingsopname die is verstuurd</h3>
        <audio controls preload="none" src="/api/studio/acceptance-media/sergio-nl-training.mp3" className="w-full" />
        <p><a href="/api/studio/acceptance-media/sergio-nl-training.mp3" download>Download de trainingsfile</a></p>
        <h3 className="font-semibold">A — droog</h3>
        <p>Rustig, alsof de constatering vanzelf spreekt. Extra nadruk op “regels”.</p>
        <audio controls preload="none" src="/api/studio/acceptance-media/sergio-line-a-droog.mp3" className="w-full" />
        <p><a href="/api/studio/acceptance-media/sergio-line-a-droog.mp3" download>Download A</a></p>
        <h3 className="font-semibold">B — geamuseerd</h3>
        <p>Een kleine glimlach in de stem, alsof hij Rasta wel begrijpt.</p>
        <audio controls preload="none" src="/api/studio/acceptance-media/sergio-line-b-geamuseerd.mp3" className="w-full" />
        <p><a href="/api/studio/acceptance-media/sergio-line-b-geamuseerd.mp3" download>Download B</a></p>
        <h3 className="font-semibold">C — licht sarcastisch</h3>
        <p>Korte aarzeling, speelse nadruk op “ik”. Controleer of er geen regiewoord wordt uitgesproken.</p>
        <audio controls preload="none" src="/api/studio/acceptance-media/sergio-line-c-sarcastisch.mp3" className="w-full" />
        <p><a href="/api/studio/acceptance-media/sergio-line-c-sarcastisch.mp3" download>Download C</a></p>
      </section>
      <p id="later" className="text-sm text-zinc-600">
        Het Surinaamse accent komt later. Dezelfde tekst blijft dan de vergelijking. Er is nu geen tweede opnamepagina en geen tweede kloon.
      </p>
      <p className="text-sm">
        <a href="/studio/app/research/comedy">Productieoverzicht</a>
        {" · "}
        <a href="/studio/app/research/sergio">Sergio-foto’s</a>
        {" · "}
        <a href="/studio/app/research/face">Gezichtsvergelijking</a>
      </p>
    </main>
  );
}
