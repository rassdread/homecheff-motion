"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { CharacterDetail } from "@/components/studio-2/character-studio";
import { CharacterPreparationPanel } from "@/components/studio-2/character-preparation-panel";

export default function CharacterDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <>
      <p><Link href="/studio/app/wardrobe">Bekijk de digitale kledingkast</Link></p>
      <CharacterPreparationPanel id={params.id} />
      <CharacterDetail id={params.id} />
    </>
  );
}