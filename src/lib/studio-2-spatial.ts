/**
 * A phrase such as "between his legs" is only true when the selected pixels
 * sit in the opening between both sides.
 */

export type Bounds = { n: number; minX: number; maxX: number; minY: number; maxY: number };

export function visibleBetween(input: {
  subject: Uint8Array;
  left: Uint8Array;
  right: Uint8Array;
  width: number;
  height: number;
  maxGap: number;
}): { accepted: Uint8Array; inside: number; outside: number } {
  const accepted = new Uint8Array(input.subject.length);
  let inside = 0;
  let outside = 0;
  for (let y = 0; y < input.height; y += 1) {
    for (let x = 0; x < input.width; x += 1) {
      const index = y * input.width + x;
      if (!input.subject[index]) continue;
      let leftDistance = 0;
      for (let dx = 1; dx <= input.maxGap; dx += 1) {
        if (x - dx < 0) break;
        if (input.left[index - dx]) { leftDistance = dx; break; }
      }
      let rightDistance = 0;
      for (let dx = 1; dx <= input.maxGap; dx += 1) {
        if (x + dx >= input.width) break;
        if (input.right[index + dx]) { rightDistance = dx; break; }
      }
      const between = leftDistance > 0 && rightDistance > 0 && leftDistance + rightDistance <= input.maxGap;
      if (!between) { outside += 1; continue; }
      accepted[index] = 1;
      inside += 1;
    }
  }
  return { accepted, inside, outside };
}

export function componentBounds(selected: Uint8Array, width: number, height: number): Bounds[] {
  const seen = new Uint8Array(selected.length);
  const parts: Bounds[] = [];
  for (let index = 0; index < selected.length; index += 1) {
    if (!selected[index] || seen[index]) continue;
    const stack = [index];
    seen[index] = 1;
    const part: Bounds = { n: 0, minX: width, maxX: 0, minY: height, maxY: 0 };
    while (stack.length > 0) {
      const current = stack.pop() ?? 0;
      part.n += 1;
      const x = current % width;
      const y = Math.floor(current / width);
      if (x < part.minX) part.minX = x;
      if (x > part.maxX) part.maxX = x;
      if (y < part.minY) part.minY = y;
      if (y > part.maxY) part.maxY = y;
      for (const next of [current + 1, current - 1, current + width, current - width]) {
        if (next < 0 || next >= selected.length || !selected[next] || seen[next]) continue;
        if (next === current + 1 && x === width - 1) continue;
        if (next === current - 1 && x === 0) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    parts.push(part);
  }
  return parts.sort((left, right) => right.n - left.n);
}

/** Keep the main cluster and pieces in the same column. A pot beside the body drops out. */
export function dominantColumn(selected: Uint8Array, width: number, height: number): Uint8Array {
  const parts = componentBounds(selected, width, height);
  const main = parts[0];
  const kept = new Uint8Array(selected.length);
  if (!main) return kept;
  const columns = parts.filter((part) => part.maxX >= main.minX - 4 && part.minX <= main.maxX + 4);
  const seen = new Uint8Array(selected.length);
  for (let index = 0; index < selected.length; index += 1) {
    if (!selected[index] || seen[index]) continue;
    const stack = [index];
    seen[index] = 1;
    const members = [index];
    let minX = width;
    let maxX = 0;
    while (stack.length > 0) {
      const current = stack.pop() ?? 0;
      const x = current % width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      for (const next of [current + 1, current - 1, current + width, current - width]) {
        if (next < 0 || next >= selected.length || !selected[next] || seen[next]) continue;
        if (next === current + 1 && current % width === width - 1) continue;
        if (next === current - 1 && current % width === 0) continue;
        seen[next] = 1;
        stack.push(next);
        members.push(next);
      }
    }
    if (!columns.some((part) => part.minX === minX && part.maxX === maxX)) continue;
    for (const member of members) kept[member] = 1;
  }
  return kept;
}
