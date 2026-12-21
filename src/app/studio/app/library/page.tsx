"use client";

import Link from "next/link";
import { LibraryExperience } from "@/components/studio-2/library-view";

export default function LibraryPage() {
  return (
    <>
      <p style={{ padding: "12px 16px 0" }}>
        <Link href="/studio/app/projects">Mijn producties</Link>
        {" · "}
        <Link href="/studio/app/series">Mijn series</Link>
        {" · "}
        <Link href="/studio/app/episodes">Mijn afleveringen</Link>
        {" · "}
        <Link href="/studio/app/library/personages">Mijn personages</Link>
        {" · "}
        <Link href="/studio/app/library/audio">Mijn stemmen</Link>
        {" · "}
        <Link href="/studio/app/library/muziek">Mijn muziek</Link>
        {" · "}
        <Link href="/studio/app/library/media">Mijn afbeeldingen</Link>
        {" · "}
        <Link href="/studio/app/wardrobe">Mijn kledingkast</Link>
        {" · "}
        <Link href="/studio/app/downloads">Mijn downloads</Link>
        {" · "}
        <Link href="/studio/app/versions">Mijn versies</Link>
        {" · "}
        <Link href="/studio/app/library/muziek">Muziek beluisteren en kiezen</Link>
      </p>
      <LibraryExperience />
    </>
  );
}
