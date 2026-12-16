"use client";

import { useParams } from "next/navigation";
import { CharacterDetail } from "@/components/studio-2/character-studio";
import { CharacterPreparationPanel } from "@/components/studio-2/character-preparation-panel";

export default function CharacterDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <>
      <CharacterPreparationPanel id={params.id} />
      <CharacterDetail id={params.id} />
    </>
  );
}