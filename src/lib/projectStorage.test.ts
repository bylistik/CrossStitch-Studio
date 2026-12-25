import { describe, expect, it } from "vitest";
import { createProjectFile, parseProjectFile, type SavedProject } from "./projectStorage";

const makeProject = (overrides: Partial<SavedProject> = {}): SavedProject => ({
  id: "local-id",
  name: "Тестовая схема",
  createdAt: 100,
  updatedAt: 200,
  sourceName: "photo.png",
  gridW: 2,
  gridH: 2,
  fabric: 14,
  mode: "both",
  fitMode: "contain",
  paletteMode: "automatic",
  simplifyLevel: "detailed",
  preserveDetails: true,
  cells: Array.from({ length: 4 }, (_, index) => ({
    color: index % 2 ? "#ffffff" : "#000000",
    symbol: index % 2 ? "B" : "A",
  })),
  threads: [
    { color: "#000000", symbol: "A", count: 2, code: "310" },
    { color: "#ffffff", symbol: "B", count: 2 },
  ],
  ...overrides,
});

const portableFile = (project: Record<string, unknown>) => ({
  format: "crossstitch-studio-project",
  version: 1,
  exportedAt: "2026-12-25T00:00:00.000Z",
  project,
});

describe("project file storage", () => {
  it("round-trips an embedded source photo through portable export and import", () => {
    const sourceImageDataUrl = "data:image/png;base64,aGVsbG8=";
    const exported = createProjectFile(makeProject({ sourceImageDataUrl }));
    expect(exported.project).not.toHaveProperty("id");
    const imported = parseProjectFile(exported);
    expect(imported.sourceImageDataUrl).toBe(sourceImageDataUrl);
    expect(imported.cells).toHaveLength(4);
    expect(imported.name).toBe("Тестовая схема");
    expect(imported.id).not.toBe("local-id");
  });

  it("continues to import older project files without an embedded photo", () => {
    const project = makeProject();
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portable } = project;
    const imported = parseProjectFile(portableFile(portable));
    expect(imported.sourceImageDataUrl).toBeUndefined();
    expect(imported.gridW).toBe(2);
    expect(imported.gridH).toBe(2);
  });

  it("rejects unsupported image data URLs", () => {
    const project = makeProject();
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portable } = project;
    expect(() => parseProjectFile(portableFile({
      ...portable,
      sourceImageDataUrl: "data:text/html;base64,PGgxPk5vdCBhbiBpbWFnZTwvaDE+",
    }))).toThrow("повреждены параметры");
  });

  it("rejects an image payload that exceeds the embedded-image limit", () => {
    const project = makeProject();
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portable } = project;
    expect(() => parseProjectFile(portableFile({
      ...portable,
      sourceImageDataUrl: `data:image/png;base64,${"a".repeat(28000000)}`,
    }))).toThrow("повреждены параметры");
  });

  it("rejects a chart whose cell count does not match its dimensions", () => {
    const project = makeProject();
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portable } = project;
    expect(() => parseProjectFile(portableFile({
      ...portable,
      gridW: 3,
    }))).toThrow("повреждены параметры");
  });

  it("round-trips manual subject selection and detection preferences", () => {
    const manualRegion = { x: 0.1, y: 0.2, w: 0.5, h: 0.6 };
    const subjectDetections = [{ className: "cat", score: 0.94, bbox: [12, 24, 80, 90] as [number, number, number, number] }];
    const project = makeProject({ manualRegion, subjectDetections, prioritizeSubject: false });
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portable } = project;
    const imported = parseProjectFile(portableFile(portable));
    expect(imported.manualRegion).toEqual(manualRegion);
    expect(imported.subjectDetections).toEqual(subjectDetections);
    expect(imported.prioritizeSubject).toBe(false);
  });

  it("rejects invalid normalized subject regions and malformed detections", () => {
    const project = makeProject();
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portable } = project;
    expect(() => parseProjectFile(portableFile({ ...portable, manualRegion: { x: 0.8, y: 0, w: 0.4, h: 0.5 } })))
      .toThrow("повреждены параметры");
    expect(() => parseProjectFile(portableFile({ ...portable, subjectDetections: [{ className: "cat", score: 2, bbox: [0, 0, 1, 1] }] })))
      .toThrow("повреждены параметры");
  });

  it("rejects unknown project formats and versions", () => {
    expect(() => parseProjectFile({ format: "other", version: 1, project: {} }))
      .toThrow("Неизвестный формат");
    expect(() => parseProjectFile({ format: "crossstitch-studio-project", version: 2, project: {} }))
      .toThrow("Неизвестный формат");
  });
});
