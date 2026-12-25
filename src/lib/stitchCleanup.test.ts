import { describe, expect, it } from "vitest";
import { cleanRareStitches } from "./stitchCleanup";

const grid = (width: number, height: number, color = "#aaaaaa") =>
  Array.from({ length: width * height }, () => ({ color, symbol: "A" }));

describe("cleanRareStitches", () => {
  it("replaces a single rare stitch within a 50-stitch radius", () => {
    const cells = grid(120, 120);
    cells[60 * 120 + 60] = { color: "#ff0000", symbol: "R" };
    const result = cleanRareStitches(cells, 120, 120);
    expect(result[60 * 120 + 60]).toEqual({ color: "#aaaaaa", symbol: "A" });
  });

  it("preserves a color that has a small local cluster", () => {
    const cells = grid(120, 120);
    cells[60 * 120 + 60] = { color: "#ff0000", symbol: "R" };
    cells[60 * 120 + 61] = { color: "#ff0000", symbol: "R" };
    cells[61 * 120 + 60] = { color: "#ff0000", symbol: "R" };
    const result = cleanRareStitches(cells, 120, 120);
    expect(result[60 * 120 + 60].color).toBe("#ff0000");
    expect(result[60 * 120 + 61].color).toBe("#ff0000");
    expect(result[61 * 120 + 60].color).toBe("#ff0000");
  });

  it("does not modify protected subject stitches", () => {
    const cells = grid(120, 120);
    const index = 60 * 120 + 60;
    cells[index] = { color: "#ff0000", symbol: "R" };
    const protectedCells = new Uint8Array(cells.length);
    protectedCells[index] = 1;
    const result = cleanRareStitches(cells, 120, 120, protectedCells);
    expect(result[index]).toEqual({ color: "#ff0000", symbol: "R" });
  });

  it("leaves a rare color unchanged when there is no replacement neighbor", () => {
    const cells = [{ color: "#ff0000", symbol: "R" }];
    expect(cleanRareStitches(cells, 1, 1)[0].color).toBe("#ff0000");
  });

  it("returns a copy for invalid grid dimensions", () => {
    const cells = grid(2, 2);
    const result = cleanRareStitches(cells, 3, 3);
    expect(result).not.toBe(cells);
    expect(result).toEqual(cells);
  });
});
