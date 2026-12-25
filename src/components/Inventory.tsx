import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Camera, Plus, Trash2, Upload } from "lucide-react";

type ThreadItem = {
  id: string;
  name: string;
  color: string;
  code: string;
  skeins: number;
  remaining: number;
};

const STORAGE_KEY = "crossstitch-studio.threads.v1";
const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto
  ? crypto.randomUUID()
  : `thread-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function readInventory(): ThreadItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ThreadItem =>
      item && typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color) &&
      typeof item.code === "string" &&
      Number.isFinite(item.skeins) && Number.isFinite(item.remaining)
    );
  } catch {
    return [];
  }
}

function averageColor(image: HTMLImageElement, x: number, y: number): string {
  const size = 7;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Не удалось прочитать цвет изображения.");
  const left = Math.max(0, Math.min(image.naturalWidth - size, Math.round(x - size / 2)));
  const top = Math.max(0, Math.min(image.naturalHeight - size, Math.round(y - size / 2)));
  context.drawImage(image, left, top, size, size, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  let r = 0, g = 0, b = 0, count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 180) continue;
    r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; count++;
  }
  if (!count) throw new Error("В этой точке нет непрозрачного цвета.");
  return "#" + [r, g, b].map(v => Math.round(v / count).toString(16).padStart(2, "0")).join("");
}

export default function Inventory() {
  const [threads, setThreads] = useState<ThreadItem[]>(readInventory);
  const [photoUrl, setPhotoUrl] = useState("");
  const [sampledColor, setSampledColor] = useState("#6b8165");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [skeins, setSkeins] = useState(1);
  const [remaining, setRemaining] = useState(100);
  const [error, setError] = useState("");
  const importRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(threads)); }
    catch { setError("Не удалось сохранить коллекцию. Возможно, хранилище браузера заполнено."); }
  }, [threads]);

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  function loadPhoto(file?: File) {
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Поддерживаются JPG, PNG и WebP."); return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("Размер фотографии не должен превышать 12 МБ."); return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth * probe.naturalHeight > 30000000) {
        URL.revokeObjectURL(url);
        setError("Фотография слишком большая. Максимум — 30 мегапикселей."); return;
      }
      setPhotoUrl(url);
    };
    probe.onerror = () => { URL.revokeObjectURL(url); setError("Не удалось открыть фотографию."); };
    probe.src = url;
  }

  function sample(event: MouseEvent<HTMLImageElement>) {
    const image = photoRef.current;
    if (!image) return;
    const rect = image.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * image.naturalWidth;
    const y = (event.clientY - rect.top) / rect.height * image.naturalHeight;
    try {
      setSampledColor(averageColor(image, x, y));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось определить цвет.");
    }
  }

  function addThread() {
    if (!name.trim()) { setError("Укажите название или описание оттенка."); return; }
    setThreads(current => [...current, {
      id: makeId(), name: name.trim(), color: sampledColor,
      code: code.trim(), skeins: Math.max(1, skeins),
      remaining: Math.max(0, Math.min(100, remaining)),
    }]);
    setName(""); setCode(""); setSkeins(1); setRemaining(100); setError("");
  }

  async function importCollection(file?: File) {
    if (!file) return;
    if (file.size > 1024 * 1024) { setError("Файл коллекции не должен превышать 1 МБ."); return; }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) throw new Error("В файле должен находиться список ниток.");
      const imported: ThreadItem[] = parsed.map((item, index) => {
        if (!item || typeof item !== "object") throw new Error("Некорректная запись в файле.");
        const row = item as Partial<ThreadItem>;
        if (typeof row.color !== "string" || !/^#[0-9a-f]{6}$/i.test(row.color)) throw new Error("В файле найден некорректный цвет.");
        return {
          id: makeId(),
          name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : `Импортированный оттенок ${index + 1}`,
          color: row.color,
          code: typeof row.code === "string" ? row.code : "",
          skeins: Number.isFinite(row.skeins) ? Math.max(1, Math.min(999, Number(row.skeins))) : 1,
          remaining: Number.isFinite(row.remaining) ? Math.max(0, Math.min(100, Number(row.remaining))) : 100,
        };
      });
      setThreads(current => [...current, ...imported]);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось импортировать коллекцию.");
    }
  }

  function exportCsv() {
    const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [["Название", "Номер", "Цвет HEX", "Мотков", "Остаток %"], ...threads.map(t => [t.name, t.code, t.color, t.skeins, t.remaining])];
    const csv = "\\uFEFF" + rows.map(row => row.map(quote).join(";")).join("\\r\\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "crossstitch-threads.csv"; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const totalSkeins = threads.reduce((sum, item) => sum + item.skeins, 0);

  return <section className="inventory-page">
    <div className="inventory-heading">
      <div><div className="eyebrow">ВАША ЛИЧНАЯ ПАЛИТРА</div><h1>Мои <em>нитки</em></h1>
        <p>Соберите коллекцию мулине, чтобы в дальнейшем создавать схемы из уже имеющихся оттенков.</p></div>
      <div className="inventory-stats"><strong>{threads.length}</strong><span>оттенков</span><strong>{totalSkeins}</strong><span>мотков</span></div>
    </div>
    <div className="inventory-grid">
      <section className="panel inventory-form">
        <div className="panel-title"><span>01</span><h2>Добавить оттенок</h2></div>
        <p className="inventory-help">Загрузите фотографию мотков и нажмите на нужный оттенок, чтобы взять цвет с изображения. Можно также выбрать цвет вручную.</p>
        <label className="upload inventory-upload"><Upload size={18}/><b>Загрузить фото ниток</b><small>JPG, PNG или WebP · до 12 МБ</small>
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{loadPhoto(e.target.files?.[0]);e.currentTarget.value="";}}/>
        </label>
        {photoUrl && <div className="thread-photo-wrap"><img ref={photoRef} src={photoUrl} alt="Фотография ниток для выбора цвета" onClick={sample}/><span><Camera size={14}/> Нажмите на нужный оттенок</span></div>}
        <label>Цвет выбранного оттенка
          <div className="color-entry"><input type="color" value={sampledColor} onChange={e=>setSampledColor(e.target.value)}/><code>{sampledColor.toUpperCase()}</code></div>
        </label>
        <label>Название / описание<input className="inventory-input" value={name} onChange={e=>setName(e.target.value)} placeholder="Например, тёмно-зелёный"/></label>
        <label>Номер на этикетке (необязательно)<input className="inventory-input" value={code} onChange={e=>setCode(e.target.value)} placeholder="Например, DMC 895"/></label>
        <div className="inventory-two-fields">
          <label>Количество мотков<input className="inventory-input" type="number" min="1" max="999" value={skeins} onChange={e=>setSkeins(Math.max(1,Number(e.target.value)||1))}/></label>
          <label>Остаток одного мотка<input className="inventory-input" type="number" min="0" max="100" value={remaining} onChange={e=>setRemaining(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label>
        </div>
        <button className="generate" onClick={addThread}><Plus size={17}/> Добавить в коллекцию</button>
        {error && <p className="error-message" role="alert">{error}</p>}
        <p className="privacy">Фотография обрабатывается локально. В коллекцию сохраняется только выбранный цвет и введённые данные.</p>
      </section>
      <section className="panel inventory-list-panel">
        <div className="result-head"><div className="panel-title"><span>02</span><h2>Моя коллекция</h2></div>
          <div className="inventory-actions"><input ref={importRef} type="file" accept="application/json,.json" hidden onChange={e=>{importCollection(e.target.files?.[0]);e.currentTarget.value="";}}/><button className="export" onClick={()=>importRef.current?.click()}>Импорт JSON</button>{threads.length>0&&<><button className="export" onClick={()=>{const blob=new Blob([JSON.stringify(threads,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="crossstitch-threads.json";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Экспорт JSON</button><button className="export" onClick={exportCsv}>CSV</button></>}</div>
        </div>
        {threads.length===0?<div className="inventory-empty"><div className="empty-art"><Camera size={30}/></div><h3>Коллекция пока пуста</h3><p>Добавьте первый оттенок вручную или выберите его на фотографии ниток.</p></div>:
          <div className="inventory-items">{threads.map(item=><div className="inventory-item" key={item.id}>
            <i style={{background:item.color}}/><div className="inventory-item-main"><strong>{item.name}</strong><small>{item.code||item.color.toUpperCase()}</small><div className="inventory-inline-fields"><label>Мотков<input type="number" min="1" max="999" value={item.skeins} onChange={e=>setThreads(current=>current.map(t=>t.id===item.id?{...t,skeins:Math.max(1,Math.min(999,Number(e.target.value)||1))}:t))}/></label><label>Остаток %<input type="number" min="0" max="100" value={item.remaining} onChange={e=>setThreads(current=>current.map(t=>t.id===item.id?{...t,remaining:Math.max(0,Math.min(100,Number(e.target.value)||0))}:t))}/></label></div><div className="inventory-progress"><span style={{width:`${item.remaining}%`}}/></div></div>
            <button className="remove-thread" aria-label={`Удалить ${item.name}`} onClick={()=>setThreads(current=>current.filter(t=>t.id!==item.id))}><Trash2 size={16}/></button>
          </div>)}</div>}
        <p className="inventory-note">Пока это личный список оттенков. Автоматическое распознавание отдельных мотков и сопоставление с проверенным каталогом DMC будут добавлены следующим этапом.</p>
      </section>
    </div>
  </section>;
}
