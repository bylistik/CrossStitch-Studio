import { describe, expect, it } from "vitest";
import { createColorMatcher, deltaE76, nearestColor, rgbToLab } from "./color";

describe("color science utilities", () => {
  it("maps black and white to expected Lab lightness", () => {
    const black = rgbToLab({ r: 0, g: 0, b: 0 });
    const white = rgbToLab({ r: 255, g: 255, b: 255 });
    expect(black[0]).toBeCloseTo(0, 5);
    expect(white[0]).toBeCloseTo(100, 4);
  });

  it("returns zero distance for identical colors", () => {
    const color = { r: 112, g: 84, b: 53 };
    expect(deltaE76(color, color)).toBeCloseTo(0, 8);
  });

  it("chooses the exact nearest candidate", () => {
    const palette = [
      { r: 255, g: 0, b: 0, hex: "#ff0000" },
      { r: 0, g: 255, b: 0, hex: "#00ff00" },
      { r: 0, g: 0, b: 255, hex: "#0000ff" },
    ];
    expect(nearestColor({ r: 0, g: 250, b: 0 }, palette)?.color.hex).toBe("#00ff00");
  });

  it("returns null for an empty palette", () => {
    expect(nearestColor({ r: 0, g: 0, b: 0 }, [])).toBeNull();
    expect(createColorMatcher([])({ r: 0, g: 0, b: 0 })).toBeNull();
  });

  it("precomputes palette Lab values and returns a stable match", () => {
    const palette = [
      { r: 240, g: 230, b: 220, hex: "#f0e6dc" },
      { r: 30, g: 60, b: 90, hex: "#1e3c5a" },
    ];
    const matcher = createColorMatcher(palette);
    expect(matcher({ r: 29, g: 61, b: 89 })?.color.hex).toBe("#1e3c5a");
    expect(matcher({ r: 29, g: 61, b: 89 })?.index).toBe(1);
  });
});
