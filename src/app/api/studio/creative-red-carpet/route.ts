import { NextResponse } from "next/server";

/** Closed unless a local fixture flag is set. Ordinary sessions cannot start a mocked production. */
export async function POST() {
  if (process.env.HC_LOCAL_CREATIVE_FIXTURE !== "1") {
    return NextResponse.json({ error: "Niet beschikbaar." }, { status: 404 });
  }
  return NextResponse.json(
    {
      error: "De lokale proef draait via de bevestigde productiefunction, niet via deze losse knop.",
    },
    { status: 409 }
  );
}
