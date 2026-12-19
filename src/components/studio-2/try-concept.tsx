"use client";

import { useRouter } from "next/navigation";
import { STUDIO_FILM_CONCEPT_KEY } from "@/lib/studio-film-concept";

export function TryConceptButton({ conceptId, label }: { conceptId: string; label: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        window.sessionStorage.setItem(STUDIO_FILM_CONCEPT_KEY, conceptId);
        router.push(`/studio/app?concept=${conceptId}`);
      }}
    >
      {label}
    </button>
  );
}
