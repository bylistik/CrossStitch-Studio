import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Upload, Image as ImageIcon, Grid3X3, Download, Scissors, Pencil, Eraser, Undo2, Redo2 } from "lucide-react";
import { jsPDF } from "jspdf";
import { createColorMatcher } from "./lib/color";
import { cleanRareStitches } from "./lib/stitchCleanup";
import { estimateFlossUsage } from "./lib/materials";
import Inventory from "./components/Inventory";
import Projects from "./components/Projects";
import { saveProject, type SavedProject } from "./lib/projectStorage";

type Cell = { color: string; symbol: string };
type Thread = { color: string; symbol: string; count: number; name?: string; code?: string };
type PaletteColor = { r: number; g: number; b: number; hex: string; name?: string; code?: string };
function getOwnedPalette(): PaletteColor[] {
 try {
  const parsed: unknown = JSON.parse(localStorage.getItem("crossstitch-studio.threads.v1") || "[]");
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  return parsed.flatMap((item: any) => {
   if (!item || typeof item.color !== "string" || !/^#[0-9a-f]{6}$/i.test(item.color)) return [];
   const hex = item.color.toLowerCase(); if (seen.has(hex)) return []; seen.add(hex);
   return [{ r: parseInt(hex.slice(1,3),16), g: parseInt(hex.slice(3,5),16), b: parseInt(hex.slice(5,7),16), hex, name: typeof item.name === "string" ? item.name : undefined, code: typeof item.code === "string" ? item.code : undefined }];
  });
 } catch { return []; }
}
const SYMBOLS = ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z","0","1","2","3","4","5","6","7","8","9","@","#","%","&"];

function quantize(data: Uint8ClampedArray, maxColors:number): PaletteColor[] {
  const buckets = new Map<string,{r:number;g:number;b:number;n:number}>();
  for(let i=0;i<data.length;i+=4){ const r=Math.round(data[i]/32)*32,g=Math.round(data[i+1]/32)*32,b=Math.round(data[i+2]/32)*32; const k=[r,g,b].join(","); const p=buckets.get(k)||{r:0,g:0,b:0,n:0};p.r+=data[i];p.g+=data[i+1];p.b+=data[i+2];p.n++;buckets.set(k,p); }
  const colors=[...buckets.values()].map(p=>({r:Math.round(p.r/p.n),g:Math.round(p.g/p.n),b:Math.round(p.b/p.n),n:p.n}));
  colors.sort((a,b)=>b.n-a.n);
  const centers=colors.slice(0,maxColors).map(p=>[p.r,p.g,p.b]);
  if(centers.length===0) centers.push([0,0,0]);
  for(let iter=0;iter<5;iter++){const sums=centers.map(()=>[0,0,0,0]); for(const p of colors){let best=0,dist=Infinity;centers.forEach((c,j)=>{const d=(p.r-c[0])**2+(p.g-c[1])**2+(p.b-c[2])**2;if(d<dist){dist=d;best=j;}});sums[best][0]+=p.r*p.n;sums[best][1]+=p.g*p.n;sums[best][2]+=p.b*p.n;sums[best][3]+=p.n;}sums.forEach((s,j)=>{if(s[3])centers[j]=[s[0]/s[3],s[1]/s[3],s[2]/s[3]];});}
  return centers.map(c=>({r:Math.round(c[0]),g:Math.round(c[1]),b:Math.round(c[2]),hex:"#"+c.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("")}));
}


type SubjectDetection = { className:string; score:number; bbox:[number,number,number,number] };
type CocoPrediction = { class:string; score:number; bbox:[number,number,number,number] };
type CocoModel = { detect:(image:HTMLImageElement)=>Promise<CocoPrediction[]> };
declare global { interface Window { cocoSsd?: { load:(options?:{base?:string})=>Promise<CocoModel> }; } }
let cocoModelPromise:Promise<CocoModel>|null=null;
function loadExternalScript(src:string):Promise<void>{
 return new Promise((resolve,reject)=>{
  const existing=document.querySelector<HTMLScriptElement>('script[data-coco-src="'+src+'"]');
  if(existing){if(existing.dataset.loaded==="true"){resolve();return;}existing.addEventListener("load",()=>resolve(),{once:true});existing.addEventListener("error",()=>reject(new Error("Не удалось загрузить модель распознавания.")),{once:true});return;}
  const script=document.createElement("script");script.src=src;script.async=true;script.dataset.cocoSrc=src;
  script.onload=()=>{script.dataset.loaded="true";resolve();};script.onerror=()=>reject(new Error("Не удалось загрузить модель распознавания. Проверьте подключение к интернету."));
  document.head.appendChild(script);
 });
}
async function loadSubjectModel():Promise<CocoModel>{
 if(!cocoModelPromise)cocoModelPromise=(async()=>{
  await loadExternalScript("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js");
  await loadExternalScript("https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js");
  if(!window.cocoSsd)throw new Error("Модель распознавания не загрузилась.");
  return window.cocoSsd.load({base:"lite_mobilenet_v2"});
 })().catch(error=>{cocoModelPromise=null;throw error;});
 return cocoModelPromise;
}

function simplifyStitches(cells:Cell[],width:number,height:number,preserveDetails:boolean,protectedCells?:Uint8Array):Cell[]{
 const result=cells.map(cell=>({...cell}));
 const distance=(a:string,b:string)=>{
  const ar=parseInt(a.slice(1,3),16),ag=parseInt(a.slice(3,5),16),ab=parseInt(a.slice(5,7),16);
  const br=parseInt(b.slice(1,3),16),bg=parseInt(b.slice(3,5),16),bb=parseInt(b.slice(5,7),16);
  return Math.sqrt((ar-br)**2+(ag-bg)**2+(ab-bb)**2);
 };
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const index=y*width+x,current=cells[index];
  if(protectedCells?.[index])continue;
  const neighbors:Cell[]=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy)neighbors.push(cells[(y+dy)*width+x+dx]);
  const edgeStrength=Math.max(...neighbors.map(cell=>distance(current.color,cell.color)));
  // Strong color boundaries are treated as important contours and are left untouched.
  if(preserveDetails&&edgeStrength>92)continue;
  const counts=new Map<string,{count:number;cell:Cell}>();
  neighbors.forEach(cell=>{const entry=counts.get(cell.color)||{count:0,cell};entry.count++;counts.set(cell.color,entry);});
  const majority=[...counts.values()].sort((a,b)=>b.count-a.count)[0];
  const threshold=preserveDetails?6:5;
  if(majority&&majority.count>=threshold&&distance(current.color,majority.cell.color)<(preserveDetails?58:88)){
   result[index]={color:majority.cell.color,symbol:majority.cell.symbol};
  }
 }
 return result;
}

export default function App(){
 const [view,setView]=useState<"create"|"inventory"|"projects">("create"); const [projectName,setProjectName]=useState("Моя вышивка"); const [currentProject,setCurrentProject]=useState<{id:string;createdAt:number}|null>(null); const [saveStatus,setSaveStatus]=useState(""); const [fileUrl,setFileUrl]=useState<string>(""); const [sourceImageDataUrl,setSourceImageDataUrl]=useState<string>(""); const [fileName,setFileName]=useState(""); const [gridW,setGridW]=useState(50); const [gridH,setGridH]=useState(80); const [maxColors,setMaxColors]=useState(24); const [fabric,setFabric]=useState(14); const [mode,setMode]=useState<"both"|"color"|"symbol">("both"); const [cells,setCells]=useState<Cell[]>([]); const cellsRef=useRef<Cell[]>([]); const [threads,setThreads]=useState<Thread[]>([]); const [source,setSource]=useState<HTMLImageElement|null>(null); const [busy,setBusy]=useState(false); const [tab,setTab]=useState<"chart"|"preview"|"compare">("chart"); const [fitMode,setFitMode]=useState<"cover"|"contain"|"stretch">("cover"); const [paletteMode,setPaletteMode]=useState<"automatic"|"owned">("automatic"); const [strands,setStrands]=useState(2); const [cmPerStitch,setCmPerStitch]=useState(2); const [skeinLengthM,setSkeinLengthM]=useState(8); const [error,setError]=useState(""); const [editorEnabled,setEditorEnabled]=useState(false); const [selectedColor,setSelectedColor]=useState(""); const [undoHistory,setUndoHistory]=useState<Cell[][]>([]); const [redoHistory,setRedoHistory]=useState<Cell[][]>([]); const [zoom,setZoom]=useState(1); const [printStyle,setPrintStyle]=useState<"color"|"mono">("color"); const [simplifyLevel,setSimplifyLevel]=useState<"detailed"|"simple">("detailed"); const [preserveDetails,setPreserveDetails]=useState(true); const [subjectDetections,setSubjectDetections]=useState<SubjectDetection[]>([]); const [analyzingSubject,setAnalyzingSubject]=useState(false); const [prioritizeSubject,setPrioritizeSubject]=useState(true); const [subjectStatus,setSubjectStatus]=useState(""); const [manualRegion,setManualRegion]=useState<{x:number;y:number;w:number;h:number}|null>(null); const [draftRegion,setDraftRegion]=useState<{x:number;y:number;w:number;h:number}|null>(null); const selectionRef=useRef<{x:number;y:number}|null>(null); const inputRef=useRef<HTMLInputElement>(null);
 const sizeCm=useMemo(()=>({w:(gridW*2.54/fabric).toFixed(1),h:(gridH*2.54/fabric).toFixed(1)}),[gridW,gridH,fabric]);
 useEffect(()=>()=>{if(fileUrl.startsWith("blob:"))URL.revokeObjectURL(fileUrl);},[fileUrl]);
  useEffect(()=>{if(!currentProject||!cells.length||!projectName.trim())return;const timer=window.setTimeout(()=>{const project:SavedProject={...currentProject,name:projectName.trim(),createdAt:currentProject.createdAt,updatedAt:Date.now(),sourceName:fileName,sourceImageDataUrl:sourceImageDataUrl||undefined,manualRegion,subjectDetections,prioritizeSubject,gridW,gridH,fabric,mode,fitMode,paletteMode,simplifyLevel,preserveDetails,cells,threads};saveProject(project).then(()=>setSaveStatus("Изменения автоматически сохранены.")).catch(()=>setSaveStatus("Автосохранение не удалось. Сохраните проект вручную."));},800);return()=>window.clearTimeout(timer);},[currentProject,cells,threads,projectName,fileName,sourceImageDataUrl,manualRegion,subjectDetections,prioritizeSubject,gridW,gridH,fabric,mode,fitMode,paletteMode,simplifyLevel,preserveDetails]);
 async function onFile(file?:File){if(!file)return;setError("");const allowed=["image/jpeg","image/png","image/webp"];if(!allowed.includes(file.type)){setError("Поддерживаются только JPG, PNG и WebP.");return;}if(file.size>20*1024*1024){setError("Файл слишком большой. Максимальный размер — 20 МБ.");return;}const url=URL.createObjectURL(file);const reader=new FileReader();reader.onload=()=>{const dataUrl=typeof reader.result==="string"?reader.result:"";const img=new Image();img.onload=()=>{if(img.width*img.height>40000000){URL.revokeObjectURL(url);setError("Изображение слишком большое. Максимум — 40 мегапикселей.");return;}setSource(img);setFileUrl(url);setSourceImageDataUrl(dataUrl);setFileName(file.name);setCurrentProject(null);setSaveStatus("");setSubjectDetections([]);setSubjectStatus("");setManualRegion(null);setDraftRegion(null);setCells([]);setThreads([]);};img.onerror=()=>{URL.revokeObjectURL(url);setError("Не удалось открыть изображение. Попробуйте другой файл.");};img.src=dataUrl;};reader.onerror=()=>{URL.revokeObjectURL(url);setError("Не удалось подготовить фото для сохранения.");};reader.readAsDataURL(file);}
 
function generate(){if(!source||busy)return;setBusy(true);setError("");window.setTimeout(()=>{try{
 const c=document.createElement("canvas");c.width=gridW;c.height=gridH;
 const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("Браузер не смог создать рабочую область изображения.");
 ctx.fillStyle="#ffffff";ctx.fillRect(0,0,gridW,gridH);
 const scaleX=fitMode==="stretch"?gridW/source.width:(fitMode==="contain"?Math.min(gridW/source.width,gridH/source.height):Math.max(gridW/source.width,gridH/source.height));
 const scaleY=fitMode==="stretch"?gridH/source.height:scaleX;
 const sw=source.width*scaleX,sh=source.height*scaleY,offsetX=(gridW-sw)/2,offsetY=(gridH-sh)/2;
 ctx.drawImage(source,offsetX,offsetY,sw,sh);
 const img=ctx.getImageData(0,0,gridW,gridH),protect=new Uint8Array(gridW*gridH);
 const boxes=prioritizeSubject?subjectDetections.map(d=>({x:offsetX+d.bbox[0]*scaleX,y:offsetY+d.bbox[1]*scaleY,w:d.bbox[2]*scaleX,h:d.bbox[3]*scaleY})):[];if(manualRegion)boxes.push({x:offsetX+manualRegion.x*source.width*scaleX,y:offsetY+manualRegion.y*source.height*scaleY,w:manualRegion.w*source.width*scaleX,h:manualRegion.h*source.height*scaleY});
 let foregroundCount=0;
 for(let y=0;y<gridH;y++)for(let x=0;x<gridW;x++){const cx=x+.5,cy=y+.5;if(boxes.some(b=>cx>=b.x&&cx<=b.x+b.w&&cy>=b.y&&cy<=b.y+b.h)){protect[y*gridW+x]=1;foregroundCount++;}}
 const effectiveColors=simplifyLevel==="simple"&&paletteMode==="automatic"?Math.max(6,Math.min(maxColors,12)):maxColors;
 let paletteData=img.data;
 if(foregroundCount>0&&paletteMode==="automatic"){
  const weighted=new Uint8ClampedArray(img.data.length+foregroundCount*8);weighted.set(img.data);let offset=img.data.length;
  for(let i=0;i<protect.length;i++)if(protect[i]){const p=i*4;for(let copy=0;copy<2;copy++){weighted[offset++]=img.data[p];weighted[offset++]=img.data[p+1];weighted[offset++]=img.data[p+2];weighted[offset++]=img.data[p+3];}}
  paletteData=weighted;
 }
 const palette=paletteMode==="owned"?getOwnedPalette():quantize(paletteData,effectiveColors);
 if(palette.length===0)throw new Error("В коллекции пока нет ниток. Добавьте оттенки в разделе «Мои нитки».");
 const symbols=palette.map((_,i)=>i<SYMBOLS.length?SYMBOLS[i]:String(Math.floor(i/SYMBOLS.length)+1)+SYMBOLS[i%SYMBOLS.length]);
 const matchColor=createColorMatcher(palette),raw:Cell[]=[];
 for(let i=0;i<img.data.length;i+=4){const match=matchColor({r:img.data[i],g:img.data[i+1],b:img.data[i+2]});const best=match?.index??0;raw.push({color:palette[best].hex,symbol:symbols[best]});}
 const simplified=simplifyLevel==="simple"?simplifyStitches(raw,gridW,gridH,preserveDetails,protect):raw;
 const next=cleanRareStitches(simplified,gridW,gridH,protect);
 const counts=new Map<string,number>();next.forEach(cell=>counts.set(cell.color,(counts.get(cell.color)||0)+1));
 const used=palette.map((p,i)=>({color:p.hex,symbol:symbols[i],count:counts.get(p.hex)||0,name:p.name,code:p.code})).filter(t=>t.count>0).sort((a,b)=>b.count-a.count);
 cellsRef.current=next;setCells(next);setThreads(used);setUndoHistory([]);setRedoHistory([]);setSelectedColor(used[0]?.color||"");
 }catch(e){setError(e instanceof Error?e.message:"Не удалось создать схему.");}finally{setBusy(false);}},20);}
async function analyzeSubject(){
 if(!source||analyzingSubject)return;setAnalyzingSubject(true);setSubjectStatus("Загружаем модель распознавания…");setError("");
 try{
  const model=await loadSubjectModel();setSubjectStatus("Анализируем изображение…");
  const predictions=await model.detect(source);
  const found=predictions.filter(p=>p.score>=.35).sort((a,b)=>b.score-a.score).slice(0,8).map(p=>({className:p.class,score:p.score,bbox:p.bbox as [number,number,number,number]}));
  setSubjectDetections(found);setPrioritizeSubject(true);
  setSubjectStatus(found.length?"Найдено объектов: "+found.length+". Главные объекты получат приоритет при подборе ниток.":"Значимые объекты не найдены. Можно продолжить без приоритета объекта.");
 }catch(e){setSubjectStatus("");setError(e instanceof Error?e.message:"Не удалось проанализировать фото.");}
 finally{setAnalyzingSubject(false);}
}
 const active=threads.filter(t=>t.count>0);
 function ownedMetersForColor(hex:string):number{
  try{const parsed:unknown=JSON.parse(localStorage.getItem("crossstitch-studio.threads.v1")||"[]");if(!Array.isArray(parsed))return 0;return parsed.reduce((sum:number,item:any)=>{if(typeof item?.color!=="string"||item.color.toLowerCase()!==hex.toLowerCase())return sum;const skeins=Number.isFinite(item.skeins)?Math.max(0,Number(item.skeins)):0;const remaining=Number.isFinite(item.remaining)?Math.max(0,Math.min(100,Number(item.remaining))):100;return sum+skeins*skeinLengthM*6*remaining/100;},0);}catch{return 0;}
 }
 const materialRows=useMemo(()=>active.map(t=>{const estimate=estimateFlossUsage(t.count,strands,cmPerStitch,skeinLengthM);const availableMeters=ownedMetersForColor(t.color);const availableSkeins=availableMeters/(skeinLengthM*6);return {...t,...estimate,availableMeters,availableSkeins,shortageMeters:Math.max(0,estimate.requiredMeters-availableMeters)};}),[threads,strands,cmPerStitch,skeinLengthM,view]);
 function recountThreads(nextCells:Cell[], sourceThreads:Thread[]):Thread[]{
  const counts=new Map<string,number>();
  nextCells.forEach(cell=>{if(cell.symbol)counts.set(cell.color,(counts.get(cell.color)||0)+1);});
  return sourceThreads.map(thread=>({...thread,count:counts.get(thread.color)||0})).sort((a,b)=>b.count-a.count);
 }
 function beginEditStroke(){
  setUndoHistory(previous=>[...previous,cellsRef.current].slice(-50));
  setRedoHistory([]);
 }
 function paintCell(index:number,color:string|null){
  const previous=cellsRef.current;
  if(index<0||index>=previous.length)return;
  const nextColor=color||"#ffffff";
  const nextSymbol=color?(threads.find(thread=>thread.color===color)?.symbol||""):"";
  if(previous[index].color===nextColor&&previous[index].symbol===nextSymbol)return;
  const next=previous.slice();next[index]={color:nextColor,symbol:nextSymbol};
  cellsRef.current=next;setCells(next);setThreads(current=>recountThreads(next,current));
 }
 function undoEdit(){
  if(!undoHistory.length)return;
  const previous=undoHistory[undoHistory.length-1];
  setUndoHistory(history=>history.slice(0,-1));setRedoHistory(history=>[...history,cells].slice(-50));
  cellsRef.current=previous;setCells(previous);setThreads(current=>recountThreads(previous,current));
 }
 function redoEdit(){
  if(!redoHistory.length)return;
  const next=redoHistory[redoHistory.length-1];
  setRedoHistory(history=>history.slice(0,-1));setUndoHistory(history=>[...history,cellsRef.current].slice(-50));
  cellsRef.current=next;setCells(next);setThreads(current=>recountThreads(next,current));
 }
 async function saveCurrentProject(){
  if(!cells.length){setSaveStatus("Сначала создайте схему.");return;}
  if(!projectName.trim()){setSaveStatus("Введите название проекта.");return;}
  const now=Date.now();
  const identity=currentProject??{id:typeof crypto!=="undefined"&&"randomUUID" in crypto?crypto.randomUUID():`project-${now}`,createdAt:now};
  const project:SavedProject={...identity,name:projectName.trim(),createdAt:identity.createdAt,updatedAt:now,sourceName:fileName,gridW,gridH,fabric,mode,fitMode,paletteMode,simplifyLevel,preserveDetails,cells,threads,sourceImageDataUrl:sourceImageDataUrl||undefined,manualRegion,subjectDetections,prioritizeSubject};
  try{await saveProject(project);setCurrentProject(identity);setSaveStatus("Проект сохранён в этом браузере.");}
  catch(e){setSaveStatus(e instanceof Error?e.message:"Не удалось сохранить проект.");}
 }
 function openProject(project:SavedProject){
  setSourceImageDataUrl(project.sourceImageDataUrl||"");
  setManualRegion(project.manualRegion ?? null);setDraftRegion(null);setSubjectDetections(project.subjectDetections ?? []);setPrioritizeSubject(project.prioritizeSubject !== false);setSubjectStatus(project.subjectDetections?.length ? "Восстановлены сохранённые результаты распознавания." : "");
  if(project.sourceImageDataUrl){const restored=new Image();restored.onload=()=>setSource(restored);restored.onerror=()=>{setSource(null);setError("Не удалось восстановить исходное фото проекта.");};restored.src=project.sourceImageDataUrl;setFileUrl(project.sourceImageDataUrl);}else{setFileUrl("");setSource(null);}
  setCurrentProject({id:project.id,createdAt:project.createdAt});setProjectName(project.name);
  setGridW(project.gridW);setGridH(project.gridH);setFabric(project.fabric);setMode(project.mode);
  setFitMode(project.fitMode);setPaletteMode(project.paletteMode);setSimplifyLevel(project.simplifyLevel||"detailed");setPreserveDetails(project.preserveDetails!==false);cellsRef.current=project.cells;setCells(project.cells);setThreads(project.threads);setUndoHistory([]);setRedoHistory([]);setEditorEnabled(false);setSelectedColor(project.threads[0]?.color||"");
  setFileName(project.sourceName||"Сохранённый проект");setZoom(1);setError("");setSaveStatus("");setView("create");
 }
 function exportPdf(){
  if(!cells.length)return;
  const pdf=new jsPDF({orientation:"portrait",unit:"mm",format:"a4"});
  const pageW=pdf.internal.pageSize.getWidth(),pageH=pdf.internal.pageSize.getHeight();
  const margin=12,tileCols=50,tileRows=70;
  const pagesX=Math.ceil(gridW/tileCols),pagesY=Math.ceil(gridH/tileRows);
  const chartPages=pagesX*pagesY;
  const legendRowsPerColumn=30,legendPages=Math.max(1,Math.ceil(active.length/(legendRowsPerColumn*2)));
  const totalPages=1+chartPages+legendPages;
  pdf.setProperties({title:"CrossStitch Studio Pattern",subject:`Embroidery chart ${gridW} x ${gridH} · ${printStyle==="mono"?"monochrome":"color"} print`,creator:"CrossStitch Studio"});
  const heading=(title:string,subtitle:string)=>{
   pdf.setTextColor(35);pdf.setFont("helvetica","bold");pdf.setFontSize(15);pdf.text(title,margin,15);
   pdf.setFont("helvetica","normal");pdf.setFontSize(8);pdf.setTextColor(95);pdf.text(subtitle,margin,21);
  };
  const footer=(page:number,kind:string)=>{
   pdf.setDrawColor(210);pdf.setLineWidth(.15);pdf.line(margin,pageH-10,pageW-margin,pageH-10);
   pdf.setFont("helvetica","normal");pdf.setFontSize(7);pdf.setTextColor(105);
   pdf.text(`CrossStitch Studio · ${kind}`,margin,pageH-6);
   pdf.text(`Page ${page} / ${totalPages}`,pageW-margin,pageH-6,{align:"right"});
  };
  // Cover and assembly map.
  heading("CrossStitch Studio — Pattern",printStyle==="mono"?"Black-and-white symbol chart and thread key":"Printable color chart and thread key");
  pdf.setFont("helvetica","bold");pdf.setFontSize(11);pdf.setTextColor(45);
  pdf.text(`Grid: ${gridW} x ${gridH} stitches`,margin,34);
  pdf.setFont("helvetica","normal");pdf.setFontSize(9);pdf.setTextColor(80);
  pdf.text(`Fabric: Aida ${fabric} · Finished size: ${sizeCm.w} x ${sizeCm.h} cm`,margin,41);
  pdf.text(`Colors: ${active.length} · Chart sheets: ${chartPages}`,margin,47);
  pdf.setFont("helvetica","bold");pdf.setFontSize(10);pdf.setTextColor(45);
  pdf.text("Sheet assembly map",margin,63);
  const mapX=margin,mapY=70,mapW=pageW-2*margin,mapH=Math.min(105,mapW*pagesY/pagesX);
  const mapCellW=mapW/pagesX,mapCellH=mapH/pagesY;
  for(let py=0;py<pagesY;py++)for(let px=0;px<pagesX;px++){
   const x=mapX+px*mapCellW,y=mapY+py*mapCellH;
   pdf.setFillColor(242,244,238);pdf.setDrawColor(105);pdf.setLineWidth(.25);
   pdf.rect(x,y,mapCellW,mapCellH,"FD");
   pdf.setFont("helvetica","bold");pdf.setFontSize(Math.max(6,Math.min(10,Math.min(mapCellW,mapCellH)*.45)));
   pdf.setTextColor(55);pdf.text(String(1+py*pagesX+px),x+mapCellW/2,y+mapCellH/2,{align:"center"});
   pdf.setFont("helvetica","normal");pdf.setFontSize(5);pdf.setTextColor(90);
   pdf.text(`${px*tileCols+1}-${Math.min(gridW,(px+1)*tileCols)}`,x+mapCellW/2,y+mapCellH-2,{align:"center"});
  }
  pdf.setFont("helvetica","normal");pdf.setFontSize(8);pdf.setTextColor(85);
  pdf.text("Read sheets left to right, then top to bottom. Match sheet numbers to the map.",margin,mapY+mapH+10);
  pdf.text("Every sheet repeats its stitch coordinates so neighboring sections can be aligned.",margin,mapY+mapH+16);
  footer(1,"Assembly map");
  // Chart sheets.
  let page=1;
  for(let pageY=0;pageY<pagesY;pageY++){
   for(let pageX=0;pageX<pagesX;pageX++){
    pdf.addPage();page++;
    const startX=pageX*tileCols,startY=pageY*tileRows;
    const cols=Math.min(tileCols,gridW-startX),rows=Math.min(tileRows,gridH-startY);
    const chartTop=37,chartBottom=pageH-19,chartLeft=margin+7,chartRight=pageW-margin-2;
    const cell=Math.min((chartRight-chartLeft)/cols,(chartBottom-chartTop)/rows,3.15);
    const ox=chartLeft+(chartRight-chartLeft-cols*cell)/2,oy=chartTop;
    heading(`Chart sheet ${pageX+1}-${pageY+1}`,`Columns ${startX+1}-${startX+cols} · Rows ${startY+1}-${startY+rows} · Grid ${gridW} x ${gridH}`);
    pdf.setFont("helvetica","normal");pdf.setFontSize(7);pdf.setTextColor(90);
    pdf.text(`Aida ${fabric} · ${sizeCm.w} x ${sizeCm.h} cm · Section ${pageX+1}/${pagesX}, ${pageY+1}/${pagesY}`,margin,27);
    for(let y=0;y<rows;y++){
     for(let x=0;x<cols;x++){
      const q=cells[(startY+y)*gridW+startX+x];
      const rgb=[1,3,5].map(k=>parseInt(q.color.slice(k,k+2),16));
      if(printStyle==="mono")pdf.setFillColor(255,255,255);else pdf.setFillColor(rgb[0],rgb[1],rgb[2]);pdf.rect(ox+x*cell,oy+y*cell,cell,cell,"F");
      if(q.symbol&&cell>=1.35){
       const luminance=(rgb[0]*299+rgb[1]*587+rgb[2]*114)/1000;
       pdf.setTextColor(printStyle==="mono"?15:(luminance>150?20:255));
       pdf.setFont("helvetica","bold");
       pdf.setFontSize(q.symbol.length>1?Math.max(4,cell*1.25):Math.max(5,cell*1.8));
       pdf.text(q.symbol,ox+x*cell+cell/2,oy+y*cell+cell*.69,{align:"center"});
      }
     }
    }
    // Light grid on every stitch; bold guide every ten stitches.
    pdf.setDrawColor(195);pdf.setLineWidth(.07);
    for(let x=0;x<=cols;x++)pdf.line(ox+x*cell,oy,ox+x*cell,oy+rows*cell);
    for(let y=0;y<=rows;y++)pdf.line(ox,oy+y*cell,ox+cols*cell,oy+y*cell);
    pdf.setDrawColor(75);pdf.setLineWidth(.24);
    for(let x=0;x<=cols;x++)if((startX+x)%10===0||x===cols)pdf.line(ox+x*cell,oy,ox+x*cell,oy+rows*cell);
    for(let y=0;y<=rows;y++)if((startY+y)%10===0||y===rows)pdf.line(ox,oy+y*cell,ox+cols*cell,oy+y*cell);
    // Coordinate labels follow the global chart, not each sheet's local origin.
    pdf.setFont("helvetica","normal");pdf.setFontSize(6);pdf.setTextColor(55);
    for(let x=0;x<=cols;x++)if((startX+x)%10===0)pdf.text(String(startX+x),ox+x*cell,oy-2,{align:"center"});
    for(let y=0;y<=rows;y++)if((startY+y)%10===0)pdf.text(String(startY+y),ox-3,oy+y*cell+1,{align:"right"});
    // Registration ticks outside the chart boundary.
    pdf.setDrawColor(75);pdf.setLineWidth(.25);
    pdf.line(ox-2,oy,ox+2,oy);pdf.line(ox,oy-2,ox,oy+2);
    pdf.line(ox+cols*cell-2,oy+rows*cell,ox+cols*cell+2,oy+rows*cell);
    pdf.line(ox+cols*cell,oy+rows*cell-2,ox+cols*cell,oy+rows*cell+2);
    footer(page,`Chart ${pageX+1}-${pageY+1} · stitch coordinates are global`);
   }
  }
  // Compact two-column thread key with predictable pagination.
  let legendIndex=0;
  for(let legendPage=0;legendPage<legendPages;legendPage++){
   pdf.addPage();page++;
   heading("Thread key",`Grid ${gridW} x ${gridH} stitches · ${active.length} colors · Aida ${fabric}`);
   const colWidth=(pageW-2*margin-10)/2;
   for(let col=0;col<2;col++){
    for(let row=0;row<legendRowsPerColumn;row++){
     if(legendIndex>=active.length)break;
     const t=active[legendIndex++],x=margin+col*(colWidth+10),y=33+row*7.2;
     const rgb=[1,3,5].map(k=>parseInt(t.color.slice(k,k+2),16));
     if(printStyle==="mono"){pdf.setFillColor(255,255,255);pdf.setDrawColor(70);pdf.rect(x,y-4.1,5.5,5.5,"FD");pdf.setTextColor(20);pdf.setFont("helvetica","bold");pdf.setFontSize(7);pdf.text(t.symbol,x+2.75,y-.2,{align:"center",maxWidth:5});}else{pdf.setFillColor(rgb[0],rgb[1],rgb[2]);pdf.setDrawColor(160);pdf.rect(x,y-4.1,5.5,5.5,"FD");}
     pdf.setTextColor(30);pdf.setFont("helvetica","bold");pdf.setFontSize(8);pdf.text(t.symbol,x+8,y,{maxWidth:8});
     pdf.setFont("helvetica","normal");pdf.setFontSize(7);pdf.setTextColor(65);
     pdf.text(t.code||t.color.toUpperCase(),x+17,y);
     pdf.setTextColor(90);pdf.text(`${t.count.toLocaleString("en-US")} st.`,x+colWidth,y,{align:"right"});
    }
   }
   footer(page,"Thread key · symbol / color / stitch count");
  }
  pdf.save("crossstitch-pattern.pdf");
 }
 return <div className="app"><header><div className="brand"><div className="brand-icon"><Scissors size={21}/></div><div><strong>CrossStitch <span>Studio</span></strong><small>ПРЕВРАТИТЕ ФОТО В СХЕМУ</small></div></div><div className="header-actions"><nav className="main-nav" aria-label="Основная навигация"><button className={view==="create"?"active":""} onClick={()=>setView("create")}>Создать схему</button><button className={view==="inventory"?"active":""} onClick={()=>setView("inventory")}>Мои нитки</button><button className={view==="projects"?"active":""} onClick={()=>setView("projects")}>Мои проекты</button></nav><div className="header-note"><span className="dot"/> Обработка в браузере · Файлы не отправляются на сервер</div></div></header>
 <main>{view==="inventory"?<Inventory/>:view==="projects"?<Projects onOpen={openProject}/>:<><section className="intro"><div className="eyebrow">ВАША ИДЕЯ · В КАЖДОМ КРЕСТИКЕ</div><h1>Создайте схему<br/><em>для вашей вышивки</em></h1><p>Загрузите изображение, настройте размер и палитру — получите схему с цветами и символами, готовую к дальнейшей подготовке.</p></section>
 <div className="workspace"><aside className="panel controls"><div className="panel-title"><span>01</span><h2>Исходное изображение</h2></div><button className="upload" onClick={()=>inputRef.current?.click()}><Upload size={19}/><b>{fileName||"Загрузить изображение"}</b><small>JPG, PNG или WebP</small></button><input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{onFile(e.target.files?.[0]);e.currentTarget.value="";}}/>{error&&<p className="error-message" role="alert">{error}</p>}{fileUrl&&<div className="source-thumb"><img src={fileUrl}/><button onClick={()=>{setFileUrl("");setSource(null);setSourceImageDataUrl("");setCells([]);setThreads([]);setFileName("");setError("");}}>Убрать изображение</button></div>}
 <div className="panel-title section-gap"><span>02</span><h2>Параметры схемы</h2></div><label>Ширина <b>{gridW} крестиков</b><input type="range" min="30" max="300" step="5" value={gridW} onChange={e=>setGridW(+e.target.value)}/></label><label>Высота <b>{gridH} крестиков</b><input type="range" min="30" max="300" step="5" value={gridH} onChange={e=>setGridH(+e.target.value)}/></label><small className="dimension-hint">Стартовый размер — 50 × 80 крестиков. Можно изменить под нужную детализацию.</small><label>Палитра<select value={paletteMode} onChange={e=>setPaletteMode(e.target.value as "automatic"|"owned")}><option value="automatic">Автоматически подобрать цвета</option><option value="owned">Использовать только мои нитки</option></select></label><label>Количество цветов <b>{maxColors}</b><input type="range" min="5" max="40" value={maxColors} disabled={paletteMode==="owned"} onChange={e=>setMaxColors(+e.target.value)}/>{paletteMode==="owned"&&<small>Используются все подтверждённые оттенки коллекции.</small>}</label><label>Стиль схемы<select value={simplifyLevel} onChange={e=>setSimplifyLevel(e.target.value as "detailed"|"simple")}><option value="detailed">Подробная — максимум оттенков</option><option value="simple">Упрощённая — меньше оттенков и сглаживание</option></select></label>{simplifyLevel==="simple"&&<label className="detail-check"><input type="checkbox" checked={preserveDetails} onChange={e=>setPreserveDetails(e.target.checked)}/> Сохранять контуры и мелкие важные детали<small>Сглаживаются мелкие пятна, контрастные контуры сохраняются. Это анализ формы и контраста, не распознавание объектов.</small></label>}<div className="subject-tools"><button type="button" className="export" disabled={!source||analyzingSubject} onClick={analyzeSubject}>{analyzingSubject?"Анализируем…":"Распознать объекты на фото"}</button>{subjectStatus&&<small role="status">{subjectStatus}</small>}{source&&<div className="manual-select"><small>Или выдели главный объект вручную:</small><div className="selection-stage" onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));selectionRef.current={x,y};setDraftRegion({x,y,w:0,h:0});e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!selectionRef.current)return;const r=e.currentTarget.getBoundingClientRect();const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));const p=selectionRef.current;setDraftRegion({x:Math.min(p.x,x),y:Math.min(p.y,y),w:Math.abs(x-p.x),h:Math.abs(y-p.y)});}} onPointerUp={e=>{const start=selectionRef.current;if(start){const r=e.currentTarget.getBoundingClientRect();const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));const finalRegion={x:Math.min(start.x,x),y:Math.min(start.y,y),w:Math.abs(x-start.x),h:Math.abs(y-start.y)};if(finalRegion.w>.015&&finalRegion.h>.015)setManualRegion(finalRegion);}selectionRef.current=null;setDraftRegion(null);}} onPointerCancel={()=>{selectionRef.current=null;setDraftRegion(null);}}><img src={fileUrl} draggable={false}/>{(draftRegion||manualRegion)&&<div className="selection-box" style={{left:`${(draftRegion||manualRegion)!.x*100}%`,top:`${(draftRegion||manualRegion)!.y*100}%`,width:`${(draftRegion||manualRegion)!.w*100}%`,height:`${(draftRegion||manualRegion)!.h*100}%`}}/>}</div><div className="selection-actions"><button type="button" onClick={()=>{if(draftRegion&&draftRegion.w>.015&&draftRegion.h>.015)setManualRegion(draftRegion);setDraftRegion(null);selectionRef.current=null;}}>Применить область</button>{manualRegion&&<button type="button" onClick={()=>setManualRegion(null)}>Сбросить</button>}</div><small>Проведи пальцем или мышью прямоугольник вокруг объекта. Область получит приоритет при создании схемы.</small></div>}{(subjectDetections.length>0||manualRegion)&&<><label className="detail-check"><input type="checkbox" checked={prioritizeSubject} onChange={e=>setPrioritizeSubject(e.target.checked)}/> Выделять найденные объекты<small>Объекты получают больший вес при подборе палитры и защищаются от сглаживания.</small></label><div className="detected-tags">{subjectDetections.map((d,i)=><span key={i}>{d.className} · {Math.round(d.score*100)}%</span>)}</div></>}</div><label>Размещение изображения<select value={fitMode} onChange={e=>setFitMode(e.target.value as "cover"|"contain"|"stretch")}><option value="cover">Заполнить область с обрезкой</option><option value="contain">Вписать целиком</option><option value="stretch">Растянуть</option></select></label><label>Тип канвы<select value={fabric} onChange={e=>setFabric(+e.target.value)}><option value="11">Aida 11</option><option value="14">Aida 14</option><option value="16">Aida 16</option><option value="18">Aida 18</option></select></label><div className="dimension"><span>Размер готовой вышивки</span><strong>{sizeCm.w} × {sizeCm.h} <small>см</small></strong><small>Без учёта припусков на оформление</small></div><button className="generate" disabled={!source||busy} onClick={generate}>{busy?"Создаём схему…":<><Grid3X3 size={18}/> Создать схему</>}</button><div className="project-save"><label>Название проекта<input className="inventory-input" value={projectName} onChange={e=>setProjectName(e.target.value)} placeholder="Название вышивки"/></label><button className="export" disabled={!cells.length} onClick={saveCurrentProject}>Сохранить проект</button>{saveStatus&&<small role="status">{saveStatus}</small>}</div><p className="privacy">Фото анализируется локально в браузере; для первого распознавания модель загружается с CDN. Само изображение на сервер не отправляется.</p></aside>
 <section className="panel result"><div className="result-head"><div className="panel-title"><span>03</span><h2>Предпросмотр схемы</h2></div>{cells.length>0&&<div className="pdf-actions"><label className="pdf-style-label">Печать<select value={printStyle} onChange={e=>setPrintStyle(e.target.value as "color"|"mono")}><option value="color">Цветная</option><option value="mono">Чёрно-белая</option></select></label><button className="export" onClick={exportPdf}><Download size={16}/> PDF</button></div>}</div>{cells.length===0?<div className="empty"><div className="empty-art"><ImageIcon size={34}/><Grid3X3 size={26}/></div><h3>Здесь появится ваша схема</h3><p>Загрузите изображение и нажмите «Создать схему», чтобы увидеть результат.</p></div>:<><div className="tabs"><button className={tab==="chart"?"selected":""} onClick={()=>setTab("chart")}>Символьная схема</button><button className={tab==="preview"?"selected":""} onClick={()=>setTab("preview")}>Цветной вид</button><button className={tab==="compare"?"selected":""} onClick={()=>setTab("compare")}>Сравнить с фото</button><div className="mode-toggle">{(["both","color","symbol"] as const).map(v=><button className={mode===v?"on":""} onClick={()=>setMode(v)} key={v}>{v==="both"?"Оба":v==="color"?"Цвет":"Символ"}</button>)}</div></div><div className="editor-toolbar"><div className="editor-tools"><button className={editorEnabled?"on":""} onClick={()=>setEditorEnabled(value=>!value)}><Pencil size={14}/>{editorEnabled?"Редактор включён":"Редактировать"}</button><button disabled={!editorEnabled} className={editorEnabled&&selectedColor===""?"on":""} onClick={()=>setSelectedColor("")}><Eraser size={14}/> Ластик</button><button disabled={!undoHistory.length} onClick={undoEdit} title="Отменить"><Undo2 size={15}/> Отменить</button><button disabled={!redoHistory.length} onClick={redoEdit} title="Повторить"><Redo2 size={15}/> Повторить</button></div><div className="zoom-controls" aria-label="Масштаб схемы"><button disabled={zoom<=0.5} onClick={()=>setZoom(value=>Math.max(0.5,+(value-0.25).toFixed(2)))} aria-label="Уменьшить масштаб">−</button><span>{Math.round(zoom*100)}%</span><button disabled={zoom>=4} onClick={()=>setZoom(value=>Math.min(4,+(value+0.25).toFixed(2)))} aria-label="Увеличить масштаб">+</button><button onClick={()=>setZoom(1)}>Сбросить</button></div><div className="editor-colors">{threads.map(thread=><button key={thread.color} className={selectedColor===thread.color?"chosen":""} style={{background:thread.color}} title={thread.code||thread.color} aria-label={"Выбрать цвет "+(thread.code||thread.color)} disabled={!editorEnabled} onClick={()=>setSelectedColor(thread.color)}/>)}</div><small>{editorEnabled?"Выберите цвет и нажимайте или проводите по клеткам.":"Включите редактор, чтобы менять отдельные крестики."}</small></div>{tab==="compare"?<div className="comparison-wrap">{fileUrl?<div className="comparison-grid"><section className="comparison-card"><div className="comparison-title"><strong>Исходное фото</strong><span>{fileName}</span></div><div className="comparison-image"><img src={fileUrl} alt="Исходное изображение для сравнения"/></div></section><section className="comparison-card"><div className="comparison-title"><strong>Схема вышивки</strong><span>{gridW} × {gridH} крестиков · {active.length} цветов</span></div><div className="comparison-chart"><ChartCanvas cells={cells} width={gridW} height={gridH} mode="color" editorEnabled={false} onStrokeStart={beginEditStroke} onPaint={paintCell} selectedColor={selectedColor} zoom={Math.min(1,zoom)}/></div></section></div>:<div className="comparison-empty"><strong>Исходное фото не сохранено в проекте</strong><p>Чтобы сравнить схему с изображением, откройте исходный файл заново и создайте схему. Сами крестики и палитра проекта сохранены.</p></div>}<p className="comparison-note">Сравнение помогает оценить общую композицию и потерю мелких деталей. Для точной проверки увеличьте схему и просмотрите её по участкам.</p></div>:<div className="chart-wrap"><ChartCanvas cells={cells} width={gridW} height={gridH} mode={tab==="preview"?"color":mode} editorEnabled={editorEnabled} onStrokeStart={beginEditStroke} onPaint={paintCell} selectedColor={selectedColor} zoom={zoom}/></div>}<div className="chart-meta"><span>{gridW} × {gridH} крестиков</span><span>{active.length} цветов</span><span>{(gridW*gridH).toLocaleString("ru-RU")} крестиков всего</span></div><section className="quality-panel"><div className="legend-head"><h3>Проверка схемы</h3><span>Перед печатью</span></div><div className="quality-stats"><div><strong>{gridW*gridH}</strong><span>стежков</span></div><div><strong>{active.length}</strong><span>цветов</span></div><div><strong>{materialRows.reduce((sum,t)=>sum+t.requiredMeters,0).toFixed(1)} м</strong><span>ориентир по нитям</span></div></div>{active.filter(t=>t.count<=5).length>0?<div className="rare-warning"><strong>Редкие оттенки: {active.filter(t=>t.count<=5).length}</strong><p>Эти цвета встречаются не более 5 раз во всей схеме. Проверьте, важны ли это отдельные детали, прежде чем объединять их вручную.</p><div className="rare-colors">{active.filter(t=>t.count<=5).sort((a,b)=>a.count-b.count).slice(0,8).map(t=><span key={t.color}><i style={{background:t.color}}/><b>{t.code||t.color.toUpperCase()}</b> · {t.count} кр.</span>)}</div></div>:<p className="quality-ok">Критически редких оттенков (до 5 стежков на цвет) не обнаружено.</p>}<small>Оценка расхода ориентировочная и зависит от техники, натяжения и длины закрепок.</small></section><div className="legend"><div className="legend-head"><h3>Палитра схемы</h3><span>{active.length} оттенков</span></div><div className="thread-list">{active.map((t,i)=><div className="thread" key={t.color}><i style={{background:t.color}}/><b>{t.symbol}</b><code>{t.code||t.color.toUpperCase()}</code><span>{t.count.toLocaleString("ru-RU")} кр.</span></div>)}</div></div><section className="materials-panel"><div className="legend-head"><h3>Оценка расхода мулине</h3><span>Приблизительно</span></div><div className="materials-settings"><label>Сложений нити<input type="number" min="1" max="6" value={strands} onChange={e=>setStrands(Math.max(1,Math.min(6,Number(e.target.value)||1)))}/></label><label>См на стежок для одного сложения<input type="number" min="0.1" max="10" step="0.1" value={cmPerStitch} onChange={e=>setCmPerStitch(Math.max(0.1,Math.min(10,Number(e.target.value)||0.1)))}/></label><label>Длина одного мотка (м)<input type="number" min="1" max="20" step="0.5" value={skeinLengthM} onChange={e=>setSkeinLengthM(Math.max(1,Math.min(20,Number(e.target.value)||1)))}/></label></div><div className="materials-list">{materialRows.map(t=><div className="material-row" key={t.color}><i style={{background:t.color}}/><strong>{t.code||t.color.toUpperCase()}</strong><span>Нужно: {t.requiredSkeins.toFixed(2)} мот.</span><span>Есть: {t.availableSkeins.toFixed(2)} мот.</span>{t.shortageMeters>0?<b className="shortage">Не хватает: {(t.shortageMeters/(skeinLengthM*6)).toFixed(2)} мот.</b>:<b className="enough">Достаточно</b>}</div>)}</div><p className="inventory-note">Это оценка, а не гарантия расхода. Уточняйте длину нити на стежок под свою технику и натяжение. Запас учитывается по цветам, которые точно совпадают с HEX в коллекции.</p></section></>}</section></div>
 </> }<footer><span>© 2026 CrossStitch Studio</span><span>Создано для тех, кто вышивает с душой</span></footer></main></div>
}
function ChartCanvas({cells,width,height,mode,editorEnabled,onStrokeStart,onPaint,selectedColor,zoom}:{cells:Cell[];width:number;height:number;mode:"both"|"color"|"symbol";editorEnabled:boolean;onStrokeStart:()=>void;onPaint:(index:number,color:string|null)=>void;selectedColor:string;zoom:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 const painting=useRef(false);
 const cellScale=Math.max(4,Math.min(14,Math.floor(1000/width)));
 const leftPad=42,topPad=26,rightPad=8,bottomPad=8;
 useEffect(()=>{
  const canvas=ref.current;if(!canvas||!cells.length)return;
  const scale=cellScale;
  canvas.width=leftPad+width*scale+rightPad;
  canvas.height=topPad+height*scale+bottomPad;
  const ctx=canvas.getContext("2d");if(!ctx)return;
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
  cells.forEach((cell,i)=>{
   const x=i%width,y=Math.floor(i/width),px=leftPad+x*scale,py=topPad+y*scale;
   ctx.fillStyle=cell.color;ctx.fillRect(px,py,scale,scale);
   if(mode!=="color"&&cell.symbol&&scale>=5){
    const n=parseInt(cell.color.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255;
    ctx.fillStyle=(r*299+g*587+b*114)/1000>145?"#20251e":"#fff";
    ctx.font="bold "+Math.max(5,scale*.62)+"px Arial";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(cell.symbol,px+scale/2,py+scale/2,scale*.9);
   }
  });
  // Every stitch gets a fine line.
  ctx.strokeStyle="#c7c9c2";ctx.lineWidth=.55;
  for(let x=0;x<=width;x++){const px=leftPad+x*scale;ctx.beginPath();ctx.moveTo(px,topPad);ctx.lineTo(px,topPad+height*scale);ctx.stroke();}
  for(let y=0;y<=height;y++){const py=topPad+y*scale;ctx.beginPath();ctx.moveTo(leftPad,py);ctx.lineTo(leftPad+width*scale,py);ctx.stroke();}
  // Stronger guides and labels every ten stitches.
  ctx.strokeStyle="#52584f";ctx.lineWidth=1.25;
  for(let x=0;x<=width;x+=10){const px=leftPad+x*scale;ctx.beginPath();ctx.moveTo(px,topPad);ctx.lineTo(px,topPad+height*scale);ctx.stroke();}
  for(let y=0;y<=height;y+=10){const py=topPad+y*scale;ctx.beginPath();ctx.moveTo(leftPad,py);ctx.lineTo(leftPad+width*scale,py);ctx.stroke();}
  ctx.fillStyle="#30362e";ctx.font="12px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
  for(let x=0;x<=width;x+=10)ctx.fillText(String(x),leftPad+x*scale,12);
  ctx.textAlign="right";
  for(let y=0;y<=height;y+=10)ctx.fillText(String(y),leftPad-7,topPad+y*scale);
 },[cells,width,height,mode,cellScale]);
 function cellAt(event:PointerEvent<HTMLCanvasElement>){
  const canvas=ref.current;if(!canvas)return -1;
  const rect=canvas.getBoundingClientRect();
  const px=(event.clientX-rect.left)/rect.width*canvas.width-leftPad;
  const py=(event.clientY-rect.top)/rect.height*canvas.height-topPad;
  const x=Math.floor(px/cellScale),y=Math.floor(py/cellScale);
  return x>=0&&x<width&&y>=0&&y<height?y*width+x:-1;
 }
 function start(event:PointerEvent<HTMLCanvasElement>){if(!editorEnabled)return;event.preventDefault();painting.current=true;event.currentTarget.setPointerCapture(event.pointerId);onStrokeStart();const index=cellAt(event);if(index>=0)onPaint(index,selectedColor||null);}
 function move(event:PointerEvent<HTMLCanvasElement>){if(!editorEnabled||!painting.current)return;event.preventDefault();const index=cellAt(event);if(index>=0)onPaint(index,selectedColor||null);}
 function stop(){painting.current=false;}
 return <canvas ref={ref} style={{width:`${zoom*100}%`,maxWidth:zoom===1?"100%":"none",height:"auto"}} className={editorEnabled?"chart-render chart-editable":"chart-render"} onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} aria-label="Схема вышивки с координатами, сеткой крестиков и режимом редактирования"/>;
}
