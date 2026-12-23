import type { SessionUser } from "@/server/auth/session";
import { canAccessAdmin } from "@/server/auth/permissions";
import { HOMECHEFF_SERIES_CHARACTER_IDS, isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";

export type CharacterOwnerRow = {
  ownerId: string;
  id?: string;
};

export function studioCharacterViewerCanView(
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null },
  character: CharacterOwnerRow
): boolean {
  if (character.ownerId === viewer.id || canAccessAdmin(viewer)) {
    return true;
  }
  return Boolean(
    character.id &&
      isHomeCheffOwnerEmail(viewer.email) &&
      (HOMECHEFF_SERIES_CHARACTER_IDS as readonly string[]).includes(character.id)
  );
}

/** Only the owner may edit or delete (admins may view all, not mutate others' assets). */
export function studioCharacterViewerCanModify(
  viewer: Pick<SessionUser, "id">,
  character: CharacterOwnerRow
): boolean {
  return character.ownerId === viewer.id;
}
