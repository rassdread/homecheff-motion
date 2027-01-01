import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import {
  createStudioCharacter,
  listStudioCharacters,
} from "@/server/studio/studio-character-service";
import type {
  StudioCharacterDetailResponse,
  StudioCharacterListResponse,
} from "@/types/studio-api";
import type { StudioCharacterCreateInput } from "@/lib/studio-character-validation";
import { customerFacingCharacter } from "@/lib/studio-customer-facing-media";

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const usableOnly = new URL(request.url).searchParams.get("scope") === "usable";
  const characters = (await listStudioCharacters(user, { usableOnly })).map(customerFacingCharacter);
  const body: StudioCharacterListResponse = { characters };
  return NextResponse.json(body, { status: 200 });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  let body: StudioCharacterCreateInput;
  try {
    body = (await request.json()) as StudioCharacterCreateInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body.", code: "INVALID_BODY" }, { status: 400 });
  }

  const result = await createStudioCharacter(user.id, body);
  if ("error" in result) {
    return NextResponse.json(
      { error: result.error.message, code: result.error.code },
      { status: result.error.httpStatus }
    );
  }

  const response: StudioCharacterDetailResponse = { character: customerFacingCharacter(result.character) };
  return NextResponse.json(response, { status: 201 });
}
