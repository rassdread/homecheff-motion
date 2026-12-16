/**
 * Cuts a prepared sheet into cells.
 * A local grid test does not prove a provider can draw the same grid.
 */

export type SheetCell = {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  empty: boolean;
};

export function sheetCellBounds(input: {
  width: number;
  height: number;
  cols: number;
  rows: number;
  margin?: number;
  gap?: number;
}): Array<Omit<SheetCell, "empty">> {
  const margin = input.margin ?? 0;
  const gap = input.gap ?? 0;
  const innerW = input.width - margin * 2 - gap * (input.cols - 1);
  const innerH = input.height - margin * 2 - gap * (input.rows - 1);
  const cellW = Math.floor(innerW / input.cols);
  const cellH = Math.floor(innerH / input.rows);
  const cells: Array<Omit<SheetCell, "empty">> = [];
  for (let row = 0; row < input.rows; row += 1) {
    for (let col = 0; col < input.cols; col += 1) {
      cells.push({
        col,
        row,
        x: margin + col * (cellW + gap),
        y: margin + row * (cellH + gap),
        width: cellW,
        height: cellH,
      });
    }
  }
  return cells;
}

export function extractSheetCells(input: {
  frame: Uint8ClampedArray;
  width: number;
  height: number;
  cols: number;
  rows: number;
  margin?: number;
  gap?: number;
  emptyLuma?: number;
}): SheetCell[] {
  const emptyLuma = input.emptyLuma ?? 245;
  return sheetCellBounds(input).map((cell) => {
    let dark = 0;
    const samples = 16;
    for (let i = 0; i < samples; i += 1) {
      const x = Math.min(input.width - 1, cell.x + Math.floor((i % 4) * cell.width / 4));
      const y = Math.min(input.height - 1, cell.y + Math.floor(Math.floor(i / 4) * cell.height / 4));
      const index = (y * input.width + x) * 4;
      const luma = input.frame[index] + input.frame[index + 1] + input.frame[index + 2];
      if (luma < emptyLuma * 3) dark += 1;
    }
    return { ...cell, empty: dark < 2 };
  });
}

export type SheetRegion = {
  id: string;
  role: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ExtractedRegion = SheetRegion & {
  empty: boolean;
  signature: number;
  duplicateOf: string | null;
};

/** Reads the pixels inside a known rectangle. The role comes from the layout, not from guessed text. */
export function extractRegions(input: {
  frame: Uint8ClampedArray;
  width: number;
  height: number;
  regions: SheetRegion[];
}): ExtractedRegion[] {
  const rows = input.regions.map((region) => {
    let sum = 0;
    let count = 0;
    const stepX = Math.max(1, Math.floor(region.width / 4));
    const stepY = Math.max(1, Math.floor(region.height / 4));
    for (let y = region.y; y < region.y + region.height; y += stepY) {
      for (let x = region.x; x < region.x + region.width; x += stepX) {
        if (x < 0 || y < 0 || x >= input.width || y >= input.height) continue;
        const index = (y * input.width + x) * 4;
        sum += input.frame[index] + input.frame[index + 1] + input.frame[index + 2];
        count += 1;
      }
    }
    const signature = count > 0 ? Math.round(sum / count) : 0;
    return { ...region, empty: signature > 740, signature, duplicateOf: null as string | null };
  });
  for (let index = 0; index < rows.length; index += 1) {
    const earlier = rows.slice(0, index).find((row) => !row.empty && row.signature === rows[index].signature && row.role === rows[index].role);
    if (earlier) rows[index].duplicateOf = earlier.id;
  }
  return rows;
}
