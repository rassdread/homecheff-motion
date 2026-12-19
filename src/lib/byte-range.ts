/** One byte range, as video players send it. A missing header means the whole file. */

export type ByteRange = { start: number; end: number };

export function byteRange(header: string | null, size: number): ByteRange | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d+)-(\d*)$/.exec(header.trim());
  if (!match || size < 1) return "unsatisfiable";
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end >= size) {
    return "unsatisfiable";
  }
  return { start, end };
}
