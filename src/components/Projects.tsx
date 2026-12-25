import { useEffect, useState } from "react";
import { FolderOpen, Trash2 } from "lucide-react";
import { deleteProject, listProjects, type SavedProject } from "../lib/projectStorage";

export default function Projects({ onOpen }: { onOpen: (project: SavedProject) => void }) {
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  return <section className="projects-page">
    <div className="inventory-heading">
      <div><div className="eyebrow">ВАШИ РАБОТЫ</div><h1>Мои <em>проекты</em></h1>
        <p>Сохранённые схемы хранятся локально в этом браузере.</p></div>
      <div className="inventory-stats"><strong>{projects.length}</strong><span>проектов</span></div>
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
        <button className="export" onClick={()=>onOpen(project)}>Открыть</button>
        <button className="remove-thread" aria-label={`Удалить проект ${project.name}`} onClick={()=>remove(project.id)}><Trash2 size={16}/></button>
      </article>)}</div>}
  </section>;
}
