"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { CharacterOverview } from "@/components/studio-2/character-studio";
import { LibraryExperience, libraryCategoryFromParam } from "@/components/studio-2/library-view";
import { useTikTokInternalAccess } from "@/components/studio-2/use-tiktok-internal-access";

export default function LibraryCategoryPage() {
  const params = useParams<{ category: string }>();
  const tiktokAllowed = useTikTokInternalAccess();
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
  if (category === "audio") {
    return (
      <>
        {tiktokAllowed ? (
          <p style={{ padding: "12px 16px" }}>
            <Link href="/studio/app/tiktok/music">TikTok-muziekbibliotheek</Link>
          </p>
        ) : null}
        <LibraryExperience category={category} />
      </>
    );
  }
  return <LibraryExperience category={category} />;
}
