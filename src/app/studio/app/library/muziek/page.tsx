"use client";

import Link from "next/link";
import { StudioMusicLibrary } from "@/components/studio-2/studio-music-library";

export default function MusicLibraryPage() {
  return (
    <main>
      <h1>Muziek</h1>
      <p className="s2-muted">Beluister, vergelijk en kies muziek. Afspelen start geen nieuwe generatie.</p>
      <StudioMusicLibrary />
      <p><Link href="/studio/app/library">Terug naar de bibliotheek</Link></p>
    </main>
  );
}
