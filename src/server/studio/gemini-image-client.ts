/**
 * Server-only Gemini access.
 * The key is GEMINI_API_KEY. GOOGLE_API_KEY is not read.
 * Listing models is the only request this module may send.
 */

export function geminiCredentialStatus(env: Record<string, string | undefined> = process.env): {
  present: boolean;
  variable: "GEMINI_API_KEY";
  usesGoogleApiKey: false;
  clientExposed: false;
} {
  return {
    present: Boolean(env.GEMINI_API_KEY?.trim()) && !env.GEMINI_API_KEY?.trim().startsWith("NEXT_PUBLIC_"),
    variable: "GEMINI_API_KEY",
    usesGoogleApiKey: false,
    clientExposed: false,
  };
}

export async function listGeminiModels(env: Record<string, string | undefined> = process.env): Promise<{
  ok: boolean;
  status: number;
  imageModels: string[];
}> {
  const key = env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, status: 0, imageModels: [] };
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
    headers: { "x-goog-api-key": key },
  });
  if (!response.ok) return { ok: false, status: response.status, imageModels: [] };
  const body = await response.json() as { models?: Array<{ name?: string }> };
  const imageModels = (body.models ?? [])
    .map((model) => (model.name ?? "").replace(/^models\//, ""))
    .filter((name) => /image|banana|imagen/i.test(name));
  return { ok: true, status: response.status, imageModels };
}

/** A paid image call is refused until a later approval sets this exact flag. */
export function geminiImageGenerationAllowed(approved: boolean): false {
  if (approved) return false;
  return false;
}
