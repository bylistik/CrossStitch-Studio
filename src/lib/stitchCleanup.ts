export type StitchCell = { color: string; symbol: string };

/**
 * Replaces colors that appear no more than maxLocalCount times in a
 * (2 * radius + 1) square around a stitch. Protected subject pixels are kept.
 * A local majority in the immediate neighborhood is preferred; color distance
 * is used only to break ties.
 */
export function cleanRareStitches<T extends StitchCell>(
  cells: T[],
  width: number,
  height: number,
  protectedCells?: Uint8Array,
  radius = 50,
  maxLocalCount = 2,
): T[] {
  if (width <= 0 || height <= 0 || cells.length !== width * height) return cells.slice();

  const colors = [...new Set(cells.map((cell) => cell.color))];
  const localCounts = new Map<string, Int32Array>();
  const stride = width + 1;
  const integralSize = (width + 1) * (height + 1);

  // Build summed-area tables: local color counts can then be queried in O(1).
  for (const color of colors) {
    const integral = new Int32Array(integralSize);
    for (let y = 1; y <= height; y++) {
      let rowCount = 0;
      for (let x = 1; x <= width; x++) {
        if (cells[(y - 1) * width + x - 1].color === color) rowCount++;
        integral[y * stride + x] = integral[(y - 1) * stride + x] + rowCount;
      }
    }
    localCounts.set(color, integral);
  }

  const countInWindow = (table: Int32Array, x: number, y: number) => {
    const left = Math.max(0, x - radius);
    const top = Math.max(0, y - radius);
    const right = Math.min(width - 1, x + radius);
    const bottom = Math.min(height - 1, y + radius);
    const x1 = left;
    const y1 = top;
    const x2 = right + 1;
    const y2 = bottom + 1;
    return table[y2 * stride + x2] - table[y1 * stride + x2]
      - table[y2 * stride + x1] + table[y1 * stride + x1];
  };

  const rgb = (hex: string) => ({
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  });
  const colorDistance = (a: string, b: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a === b ? 0 : Infinity;
    const ca = rgb(a), cb = rgb(b);
    return Math.hypot(ca.r - cb.r, ca.g - cb.g, ca.b - cb.b);
  };

  const result = cells.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (protectedCells?.[index]) continue;
      const current = cells[index];
      const table = localCounts.get(current.color);
      if (!table || countInWindow(table, x, y) > maxLocalCount) continue;

      const neighbors = new Map<string, { count: number; cell: T }>();
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const neighbor = cells[ny * width + nx];
          if (neighbor.color === current.color) continue;
          const entry = neighbors.get(neighbor.color) ?? { count: 0, cell: neighbor };
          entry.count++;
          neighbors.set(neighbor.color, entry);
        }
      }
      const replacement = [...neighbors.values()].sort((a, b) =>
        b.count - a.count
        || colorDistance(current.color, a.cell.color) - colorDistance(current.color, b.cell.color),
      )[0];
      if (replacement) result[index] = { ...current, color: replacement.cell.color, symbol: replacement.cell.symbol };
    }
  }
  return result;
}
