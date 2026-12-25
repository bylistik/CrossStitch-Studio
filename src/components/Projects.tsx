import { useEffect, useRef, useState } from "react";
import { Download, FolderOpen, Trash2, Upload } from "lucide-react";
import { createProjectFile, deleteProject, listProjects, parseProjectFile, saveProject, type SavedProject } from "../lib/projectStorage";

function downloadProject(project: SavedProject) {
  const file = createProjectFile(project);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${project.name.replace(/[^a-zа-яё0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "crossstitch-project"}.crossstitch.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Projects({ onOpen }: { onOpen: (project: SavedProject) => void }) {
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    setLoading(true);
    try { setProjects(await listProjects()); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось загрузить проекты."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, []);

  async function remove(id: string) {
    try { await deleteProject(id); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Не удалось удалить проект."); }
  }

  async function importFile(file?: File) {
    if (!file) return;
    setError("");
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error("Файл слишком большой. Максимум — 15 МБ.");
      const parsed = parseProjectFile(JSON.parse(await file.text()));
      await saveProject(parsed);
      await refresh();
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось импортировать проект.");
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return <section className="projects-page">
    <div className="inventory-heading">
      <div><div className="eyebrow">ВАШИ РАБОТЫ</div><h1>Мои <em>проекты</em></h1>
        <p>Проекты хранятся в этом браузере. Экспортируйте файл, чтобы сделать резервную копию или перенести схему на другое устройство.</p></div>
      <div className="projects-heading-actions">
        <div className="inventory-stats"><strong>{projects.length}</strong><span>проектов</span></div>
        <button className="export" onClick={() => inputRef.current?.click()}><Upload size={15}/> Импортировать файл</button>
        <input ref={inputRef} type="file" accept=".json,.crossstitch.json,application/json" hidden onChange={e => void importFile(e.target.files?.[0])}/>
      </div>
    </div>
    {error && <p className="error-message" role="alert">{error}</p>}
    {loading ? <div className="inventory-empty">Загружаем проекты…</div> : projects.length===0 ?
      <div className="panel inventory-empty"><div className="empty-art"><FolderOpen size={30}/></div><h3>Пока нет сохранённых проектов</h3><p>Создайте схему и сохраните её — она появится здесь.</p></div> :
      <div className="project-list">{projects.map(project=><article className="panel project-card" key={project.id}>
        <div className="project-card-icon"><FolderOpen size={22}/></div>
        <div className="project-card-main"><strong>{project.name}</strong>
          <span>{project.gridW} × {project.gridH} крестиков · Aida {project.fabric} · {project.threads.length} цветов</span>
          <small>Изменён: {new Date(project.updatedAt).toLocaleString("ru-RU")}</small>
        </div>
        <div className="inventory-actions">
          <button className="export" onClick={() => downloadProject(project)}><Download size={14}/> Файл</button>
          <button className="export" onClick={()=>onOpen(project)}>Открыть</button>
          <button className="remove-thread" aria-label={`Удалить проект ${project.name}`} onClick={()=>remove(project.id)}><Trash2 size={16}/></button>
        </div>
      </article>)}</div>}
    <p className="inventory-note">Файл .crossstitch.json содержит сетку, цвета, символы, параметры канвы и палитру. Исходная фотография в него не включается — её можно хранить отдельно.</p>
  </section>;
}
