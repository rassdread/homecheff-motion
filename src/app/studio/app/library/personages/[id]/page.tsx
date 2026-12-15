"use client";

import { useParams } from "next/navigation";
import { CharacterDetail } from "@/components/studio-2/character-studio";

export default function CharacterDetailPage() {
  const params = useParams<{ id: string }>();
  return <CharacterDetail id={params.id} />;
}