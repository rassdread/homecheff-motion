/**
 * Places a future object between chest and shoulders of the standing figure
 * nearest the existing bed. Heights are fractions of that figure, not fixed pixels.
 */

export type Box = { left: number; top: number; right: number; bottom: number };

export type BodyZone = {
  figure: Box;
  shoulders: number;
  chest: number;
  waist: number;
  knees: number;
  feet: number;
  current: Box;
  futureTop: number;
};

function skin(r: number, g: number, b: number): boolean {
  return r > 140 && g > 50 && b > 25 && r > g + 18 && r > b + 20 && r - g < 130 && g + 15 > b;
}

function sky(r: number, g: number, b: number): boolean {
  return b > r + 20 && b > 140;
}

function bright(r: number, g: number, b: number): boolean {
  return r > 200 && g > 200 && b > 190 && Math.max(r, g, b) - Math.min(r, g, b) < 30;
}

type Component = Box & { count: number };

function components(rgba: Uint8Array, width: number, height: number, step: number): Component[] {
  const cols = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  const on = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const offset = (Math.min(height - 1, y * step) * width + Math.min(width - 1, x * step)) * 4;
      if (skin(rgba[offset], rgba[offset + 1], rgba[offset + 2])) on[y * cols + x] = 1;
    }
  }
  const parent = new Int32Array(cols * rows);
  for (let index = 0; index < parent.length; index += 1) parent[index] = index;
  function find(index: number): number {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  }
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const index = y * cols + x;
      if (!on[index]) continue;
      if (x > 0 && on[index - 1]) parent[find(index)] = find(index - 1);
      if (y > 0 && on[index - cols]) parent[find(index)] = find(index - cols);
    }
  }
  const boxes = new Map<number, Component>();
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const index = y * cols + x;
      if (!on[index]) continue;
      const root = find(index);
      const box = boxes.get(root) ?? { left: width, top: height, right: 0, bottom: 0, count: 0 };
      box.left = Math.min(box.left, x * step);
      box.top = Math.min(box.top, y * step);
      box.right = Math.max(box.right, x * step);
      box.bottom = Math.max(box.bottom, y * step);
      box.count += 1;
      boxes.set(root, box);
    }
  }
  return [...boxes.values()];
}

function headTop(rgba: Uint8Array, width: number, face: Box): number {
  const x = Math.min(width - 1, Math.round((face.left + face.right) / 2));
  let y = face.top;
  while (y > 0) {
    const offset = (y * width + x) * 4;
    if (sky(rgba[offset], rgba[offset + 1], rgba[offset + 2])) break;
    y -= 1;
  }
  return y;
}

function feetBottom(rgba: Uint8Array, width: number, height: number, face: Box): number {
  const counts: number[] = [];
  for (let y = face.bottom; y < height; y += 4) {
    let count = 0;
    for (let x = face.left; x <= face.right; x += 4) {
      const offset = (y * width + Math.min(width - 1, x)) * 4;
      if (bright(rgba[offset], rgba[offset + 1], rgba[offset + 2])) count += 1;
    }
    counts.push(count > 2 ? y : 0);
  }
  const rows = counts.filter((y) => y > 0);
  if (rows.length === 0) return Math.min(height - 1, face.bottom + (face.bottom - face.top) * 4);
  const bands: number[][] = [[rows[0]]];
  for (const y of rows.slice(1)) {
    const band = bands[bands.length - 1];
    if (y - band[band.length - 1] > 48) bands.push([y]);
    else band.push(y);
  }
  const lowest = bands[bands.length - 1];
  return lowest[lowest.length - 1];
}

export function zoneForBed(rgba: Uint8Array, width: number, height: number, bed: Box): BodyZone | null {
  const faces = components(rgba, width, height, 4).filter((box) => box.bottom - box.top > height * 0.04 && box.count > 40);
  if (faces.length === 0) return null;
  const near = faces.filter((box) => box.right >= bed.left && box.left <= bed.right);
  const face = [...(near.length ? near : faces)].sort((a, b) => a.top - b.top)[0];
  const top = headTop(rgba, width, face);
  const feet = feetBottom(rgba, width, height, face);
  const below = Math.max(feet - face.bottom, face.bottom - face.top);
  const shoulders = face.bottom + Math.round(below * 0.04);
  const chest = shoulders + Math.round((feet - shoulders) * 0.15);
  const waist = shoulders + Math.round((feet - shoulders) * 0.4);
  const knees = shoulders + Math.round((feet - shoulders) * 0.68);
  return {
    figure: { left: face.left, top, right: face.right, bottom: feet },
    shoulders,
    chest,
    waist,
    knees,
    feet,
    current: bed,
    futureTop: Math.round((shoulders + chest) / 2),
  };
}
