"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { CharacterOverview } from "@/components/studio-2/character-studio";
import { LibraryExperience, libraryCategoryFromParam } from "@/components/studio-2/library-view";

export default function LibraryCategoryPage() {
  const params = useParams<{ category: string }>();
  const category = libraryCategoryFromParam(params.category ?? "");
  if (!category) {
    return (
      <main>
        <h1>Deze groep bestaat niet</h1>
        <Link href="/studio/app/library">Terug naar de bibliotheek</Link>
      </main>
    );
  }
  if (category === "personages") return <CharacterOverview />;
  return <LibraryExperience category={category} />;
}
