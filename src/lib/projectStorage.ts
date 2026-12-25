export type SavedCell = { color: string; symbol: string };
export type SavedThread = { color: string; symbol: string; count: number; name?: string; code?: string };
export type SavedProject = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  sourceName: string;
  gridW: number;
  gridH: number;
  fabric: number;
  mode: "both" | "color" | "symbol";
  fitMode: "cover" | "contain" | "stretch";
  paletteMode: "automatic" | "owned";
  cells: SavedCell[];
  threads: SavedThread[];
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
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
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
        project && typeof project.id === "string" &&
        typeof project.name === "string" && Array.isArray(project.cells) &&
        Array.isArray(project.threads)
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
