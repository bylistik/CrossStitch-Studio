export type SavedCell = { color: string; symbol: string };
export type SavedThread = { color: string; symbol: string; count: number; name?: string; code?: string };
export type SavedProject = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  sourceName: string;
  sourceImageDataUrl?: string;
  manualRegion?: { x: number; y: number; w: number; h: number } | null;
  subjectDetections?: { className: string; score: number; bbox: [number, number, number, number] }[];
  prioritizeSubject?: boolean;
  gridW: number;
  gridH: number;
  fabric: number;
  mode: "both" | "color" | "symbol";
  fitMode: "cover" | "contain" | "stretch";
  paletteMode: "automatic" | "owned";
  simplifyLevel?: "detailed" | "simple";
  preserveDetails?: boolean;
  cells: SavedCell[];
  threads: SavedThread[];
};

export type ProjectFile = {
  format: "crossstitch-studio-project";
  version: 1;
  exportedAt: string;
  project: Omit<SavedProject, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
    createdAt?: number;
    updatedAt?: number;
  };
};

const DB_NAME = "crossstitch-studio";
const STORE_NAME = "projects";
let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Локальная база проектов недоступна в этом браузере."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Не удалось открыть базу проектов."));
    request.onblocked = () => reject(new Error("База проектов занята другой вкладкой. Закройте лишние вкладки и повторите."));
  });
  return database;
}

export async function saveProject(project: SavedProject): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(project);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Не удалось сохранить проект."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Сохранение проекта отменено."));
  });
}

export async function listProjects(): Promise<SavedProject[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => {
      const projects = (request.result as SavedProject[]).filter(project =>
        project && typeof project.id === "string" && typeof project.name === "string" &&
        Array.isArray(project.cells) && Array.isArray(project.threads)
      );
      resolve(projects.sort((a, b) => b.updatedAt - a.updatedAt));
    };
    request.onerror = () => reject(request.error ?? new Error("Не удалось загрузить проекты."));
  });
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Не удалось удалить проект."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Удаление проекта отменено."));
  });
}

export function createProjectFile(project: SavedProject): ProjectFile {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...portableProject } = project;
  return { format: "crossstitch-studio-project", version: 1, exportedAt: new Date().toISOString(), project: portableProject };
}

export function parseProjectFile(raw: unknown): SavedProject {
  if (!raw || typeof raw !== "object") throw new Error("Файл не похож на проект CrossStitch Studio.");
  const file = raw as Partial<ProjectFile>;
  if (file.format !== "crossstitch-studio-project" || file.version !== 1 || !file.project || typeof file.project !== "object") {
    throw new Error("Неизвестный формат или версия файла проекта.");
  }
  const p = file.project as Partial<SavedProject>;
  const validMode = p.mode === "both" || p.mode === "color" || p.mode === "symbol";
  const validFit = p.fitMode === "cover" || p.fitMode === "contain" || p.fitMode === "stretch";
  const validPalette = p.paletteMode === "automatic" || p.paletteMode === "owned";
  const validSimplify = p.simplifyLevel === undefined || p.simplifyLevel === "detailed" || p.simplifyLevel === "simple";
  const validSourceImage = p.sourceImageDataUrl === undefined || (typeof p.sourceImageDataUrl === "string" && p.sourceImageDataUrl.length <= 28000000 && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(p.sourceImageDataUrl));
  if (typeof p.name !== "string" || !p.name.trim() ||
      !Number.isInteger(p.gridW) || !Number.isInteger(p.gridH) ||
      (p.gridW as number) < 1 || (p.gridH as number) < 1 ||
      (p.gridW as number) * (p.gridH as number) > 90000 ||
      ![11, 14, 16, 18].some(value => value === p.fabric) || !validMode || !validFit || !validPalette || !validSimplify || !validSourceImage || !validRegion || !validDetections || (p.prioritizeSubject !== undefined && typeof p.prioritizeSubject !== "boolean") || (p.preserveDetails !== undefined && typeof p.preserveDetails !== "boolean") ||
      !Array.isArray(p.cells) || p.cells.length !== (p.gridW as number) * (p.gridH as number) ||
      !Array.isArray(p.threads) || p.threads.length > 200) {
    throw new Error("В файле повреждены параметры схемы или не совпадает размер сетки.");
  }
  const cells = p.cells.map((cell: any) => {
    if (!cell || typeof cell.color !== "string" || !/^#[0-9a-f]{6}$/i.test(cell.color) ||
        typeof cell.symbol !== "string" || cell.symbol.length > 4) {
      throw new Error("В файле обнаружены некорректные данные ячеек.");
    }
    return { color: cell.color.toLowerCase(), symbol: cell.symbol };
  });
  const threads = p.threads.map((thread: any) => {
    if (!thread || typeof thread.color !== "string" || !/^#[0-9a-f]{6}$/i.test(thread.color) ||
        typeof thread.symbol !== "string" || !Number.isFinite(thread.count) || thread.count < 0) {
      throw new Error("В файле обнаружены некорректные данные палитры.");
    }
    return { color: thread.color.toLowerCase(), symbol: thread.symbol, count: thread.count,
      ...(typeof thread.name === "string" ? { name: thread.name } : {}),
      ...(typeof thread.code === "string" ? { code: thread.code } : {}) };
  });
  const now = Date.now();
  return {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `imported-${now}`,
    name: p.name.trim().slice(0, 100), createdAt: now, updatedAt: now,
    sourceName: typeof p.sourceName === "string" ? p.sourceName.slice(0, 200) : "Импортированный проект",
    ...(typeof p.sourceImageDataUrl === "string" ? { sourceImageDataUrl: p.sourceImageDataUrl } : {}),
    ...(p.manualRegion ? { manualRegion: { ...p.manualRegion } } : p.manualRegion === null ? { manualRegion: null } : {}),
    ...(Array.isArray(p.subjectDetections) ? { subjectDetections: p.subjectDetections.map(d => ({ className: d.className, score: d.score, bbox: [...d.bbox] as [number, number, number, number] })) } : {}),
    prioritizeSubject: p.prioritizeSubject !== false,
    gridW: p.gridW as number, gridH: p.gridH as number, fabric: p.fabric as number,
    mode: p.mode as SavedProject["mode"], fitMode: p.fitMode as SavedProject["fitMode"],
    paletteMode: p.paletteMode as SavedProject["paletteMode"], simplifyLevel: p.simplifyLevel === "simple" ? "simple" : "detailed", preserveDetails: p.preserveDetails !== false, cells, threads
  };
}
