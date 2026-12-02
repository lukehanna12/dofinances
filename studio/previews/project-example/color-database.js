// Browser-local color database. The schema and persistence layer live with the picker.
export const STORAGE_KEY="dofinances.studio.project-colors.v1";
export const MODES=Object.freeze({
  background:"public-project-detail#--project-bg",
  text:"project-showcase-description#color",
  subtitle:"project-detail-section-title#color",
  "badge-bg":"background-color",
  "badge-text":"color"
});
export const propertyFor=(mode,tone="")=>mode.startsWith("badge-")?"project-detail-badge--"+tone+"#"+MODES[mode]:MODES[mode];
export const recordKey=({slug,property})=>JSON.stringify([slug,property]);
const valid=r=>r&&typeof r.slug==="string"&&typeof r.name==="string"&&typeof r.property==="string"&&/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(r.hex);
export function readColors(storage=localStorage){
  const data=JSON.parse(storage.getItem(STORAGE_KEY)||"[]");
  if(!Array.isArray(data)||!data.every(valid))throw Error("Invalid saved color database");
  return data;
}
export function saveColor(record,storage=localStorage){
  if(!valid(record))throw Error("Invalid color record");
  const records=new Map(readColors(storage).map(r=>[recordKey(r),r]));
  records.set(recordKey(record),{...record,hex:record.hex.toLowerCase()});
  storage.setItem(STORAGE_KEY,JSON.stringify([...records.values()]));
}
const comparable=hex=>hex.toLowerCase().replace(/^(\#[0-9a-f]{6})ff$/,"$1");
export function formatDifferences(records,baseline){
  return records.slice().sort((a,b)=>a.name.localeCompare(b.name)||a.property.localeCompare(b.property)).filter(r=>{
    const original=baseline.get(recordKey(r));
    if(!original)throw Error("Production color unavailable: "+r.name+" "+r.property);
    return comparable(original)!==comparable(r.hex);
  }).map(r=>"- "+r.name+" "+r.property+": "+r.hex.toUpperCase()).join("\n");
}
// Parse only the public palette declaration; never execute downloaded code.
export function parsePalettes(source){
  const block=source.match(/export const PROJECT_DETAIL_PALETTES\s*=\s*Object\.freeze\(\{([\s\S]*?)\n\}\);/);
  if(!block)throw Error("Production palette declaration not found");
  const palettes=new Map();
  for(const match of block[1].matchAll(/"([^"]+)"\s*:\s*Object\.freeze\(\{\s*bg:\s*"([^"]+)"\s*,\s*text:\s*"([^"]+)"\s*\}\)/g)){
    palettes.set(match[1],{bg:match[2],text:match[3]});
  }
  if(!palettes.size)throw Error("Production palette declaration is empty");
  return palettes;
}
export function colorHex(rgb,alpha=1){
  const byte=v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,"0");
  // Include alpha whenever it is not exactly 1, even if it rounds to FF.
  return "#"+rgb.map(byte).join("")+(alpha===1?"":byte(alpha*255));
}
export async function productionDifferences(records,parseColor){
  if(!records.length)return "";
  const origin="https://dofinances.com/assets/";
  const get=async file=>{
    const r=await fetch(origin+file,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error("Production source unavailable: "+file+" ("+r.status+")");
    return r.text();
  };
  const [catalog,css]=await Promise.all([get("public-projects-catalog.js"),get("public-projects.css")]);
  const palettes=parsePalettes(catalog);
  // A same-origin, script-free, hidden CSS fixture computes the live stylesheet's
  // cascade and color-mix expressions without inheriting any preview edits.
  const frame=document.createElement("iframe");
  frame.setAttribute("aria-hidden","true");frame.tabIndex=-1;
  frame.setAttribute("sandbox","allow-same-origin");
  frame.style.cssText="position:fixed;width:1280px;height:900px;left:-10000px;top:0;visibility:hidden;pointer-events:none";
  document.body.append(frame);
  try{
    const doc=frame.contentDocument;
    if(!doc?.body)throw Error("Production CSS fixture unavailable");
    const style=doc.createElement("style");style.textContent=css;doc.head.append(style);
    doc.body.className="public-home";
    const scroll=doc.createElement("div");scroll.id="public-route-content";doc.body.append(scroll);
    const root=doc.createElement("section");root.className="public-projects-root public-project-detail";scroll.append(root);
    const hero=doc.createElement("article");hero.className="project-showcase-card project-detail-hero is-expanded";root.append(hero);
    const badges=doc.createElement("div");badges.className="project-detail-badges";hero.append(badges);
    const badge=doc.createElement("span");badges.append(badge);
    const body=doc.createElement("div");body.className="project-showcase-expanded-detail project-detail-body";root.append(body);
    const sections=doc.createElement("div");sections.className="project-detail-sections";body.append(sections);
    const section=doc.createElement("section");section.className="project-detail-section";sections.append(section);
    const subtitle=doc.createElement("h2");subtitle.className="project-detail-section-title";section.append(subtitle);
    const desc=doc.createElement("span");desc.className="project-showcase-description";section.append(desc);
    const baseline=new Map();
    for(const record of records){
      const palette=palettes.get(record.slug);
      if(!palette)throw Error("Project missing from deployed catalog: "+record.name);
      root.dataset.projectDetail=record.slug;hero.dataset.projectSlug=record.slug;hero.dataset.projectBg=palette.bg;
      root.style.setProperty("--project-bg",palette.bg);root.style.setProperty("--project-text-col",palette.text);
      scroll.style.setProperty("--project-bg",palette.bg);
      let value;
      const computed=el=>frame.contentWindow.getComputedStyle(el);
      if(record.property===MODES.background)value=computed(root).getPropertyValue("--project-bg");
      else if(record.property===MODES.text)value=computed(desc).color;
      else if(record.property===MODES.subtitle)value=computed(subtitle).color;
      else{
        const m=record.property.match(/^project-detail-badge--([a-z][a-z0-9-]*)#(color|background-color)$/);
        if(!m)throw Error("Unknown property: "+record.property);
        badge.className="project-showcase-badge project-detail-badge project-detail-badge--"+m[1];
        value=computed(badge).getPropertyValue(m[2]);
      }
      const parsed=parseColor(value);
      if(!parsed)throw Error("Cannot resolve production color for "+record.name+" "+record.property);
      baseline.set(recordKey(record),colorHex(parsed.slice(0,3),parsed[3]));
    }
    return formatDifferences(records,baseline);
  }finally{frame.remove();}
}
