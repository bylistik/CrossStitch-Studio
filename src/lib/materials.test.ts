import { describe, expect, it } from "vitest";
import { estimateFlossUsage } from "./materials";

describe("floss usage estimate", () => {
  it("returns zero for an empty color", () => {
    expect(estimateFlossUsage(0, 2, 2, 8)).toEqual({ requiredMeters: 0, requiredSkeins: 0 });
  });

  it("calculates individual strand length and skein equivalents", () => {
    const estimate = estimateFlossUsage(1000, 2, 2, 8);
    expect(estimate.requiredMeters).toBeCloseTo(40, 8);
    expect(estimate.requiredSkeins).toBeCloseTo(40 / 48, 8);
  });

  it("clamps invalid settings to safe minimums", () => {
    const estimate = estimateFlossUsage(-10, 0, -2, 0);
    expect(estimate.requiredMeters).toBe(0);
    expect(estimate.requiredSkeins).toBe(0);
  });
});
