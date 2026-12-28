/** Keep internal montage logs and private media URLs off customer review pages. */

export function customerSafeLiveError(error?: string | null): string | null {
  const value = error?.trim() ?? "";
  if (!value) return error ?? null;
  if (/blob\.vercel-storage|ffmpeg version|HTTP error 40[13]|Server returned 40[13]/i.test(value)) {
    return "De montage is gestopt. Een intern mediabestand was niet bereikbaar.";
  }
  if (value.length > 280) return "De productie is gestopt. De technische foutmelding is intern bewaard.";
  return value;
}
