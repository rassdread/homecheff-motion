"use client";

import Link from "next/link";
import { LibraryExperience } from "@/components/studio-2/library-view";

const LINKS = [
  { href: "/studio/app/projects", label: "Producties" },
  { href: "/studio/app/series", label: "Series" },
  { href: "/studio/app/episodes", label: "Afleveringen" },
  { href: "/studio/app/library/personages", label: "Personages" },
  { href: "/studio/app/library/audio", label: "Stemmen" },
  { href: "/studio/app/library/muziek", label: "Muziek" },
  { href: "/studio/app/library/media", label: "Afbeeldingen" },
  { href: "/studio/app/wardrobe", label: "Kledingkast" },
  { href: "/studio/app/downloads", label: "Downloads" },
  { href: "/studio/app/versions", label: "Versies" },
] as const;

export default function LibraryPage() {
  return (
    <>
      <nav className="s2-lib-nav" aria-label="Bibliotheekonderdelen">
        {LINKS.map((item) => (
          <Link key={item.href} href={item.href}>{item.label}</Link>
        ))}
      </nav>
      <LibraryExperience />
    </>
  );
}
