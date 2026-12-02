// Studio adapter for the shared production detail renderer. No remote code execution.
import * as bundled from "../public-projects-catalog.js";
import {chooseRememberedProject,rememberProject} from "./selection-state.js";
const origin="https://dofinances.com";
const studio=typeof document!=="undefined"&&document.body.dataset.studioPreview==="project-example";
const localRecords=()=>bundled.sortProjectShowcase(bundled.PROJECT_SHOWCASE).map((p,i)=>({
  ...p,palette:bundled.PROJECT_DETAIL_PALETTES[p.slug],description:bundled.PROJECT_DESCRIPTIONS[p.slug],
  footnote:bundled.PROJECT_DESCRIPTION_FOOTNOTES[p.slug]||null,badges:bundled.projectDetailBadges(p.slug),
  displayStatus:bundled.projectShowcaseStatus(p),artwork:bundled.publicProjectArtworkSource(p,i),
  fallback:bundled.publicProjectImage({slug:"__fallback__"},i),icon:bundled.publicProjectIconSource(p.slug),href:bundled.publicProjectHref(p)
}));
const path=(value,pattern)=>typeof value==="string"&&pattern.test(value);
const valid=p=>p&&/^[a-z0-9-]+$/.test(p.slug)&&typeof p.name==="string"&&typeof p.description==="string"&&
  /^#[a-f0-9]{6}$/i.test(p.palette?.bg)&&/^#[a-f0-9]{6}$/i.test(p.palette?.text)&&Array.isArray(p.badges)&&
  p.badges.every(b=>typeof b.label==="string"&&typeof b.title==="string"&&/^[a-z0-9-]+$/.test(b.tone))&&
  path(p.artwork,/^\/(?:assets\/project-art\/[\w.-]+|project-artwork\/[a-z0-9-]+|wallpapers\/[\w.-]+)$/)&&
  path(p.fallback,/^\/wallpapers\/[\w.-]+$/)&&
  (p.icon===null||path(p.icon,/^\/assets\/project-icons\/[\w.-]+\.svg\?v=[\w-]+$/))&&
  path(p.href,/^\/projects#[a-z0-9-]+$/);
let records=localRecords();
export let source="bundled";
if(studio){
  try{
    const response=await fetch(origin+"/api/public/project-preview",{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error("HTTP "+response.status);
    const data=await response.json();
    if(data.version!==1||!Array.isArray(data.projects)||!data.projects.length||!data.projects.every(valid)||new Set(data.projects.map(p=>p.slug)).size!==data.projects.length)throw Error("Invalid live project catalog");
    records=data.projects;source="live";
  }catch(error){source="offline";console.warn("Studio project feed unavailable; using packaged snapshot",error);}
}
export const PROJECT_SHOWCASE=Object.freeze(records);
const bySlug=new Map(records.map(p=>[p.slug,p]));
const table=key=>Object.freeze(Object.fromEntries(records.map(p=>[p.slug,p[key]])));
export const PROJECT_DETAIL_PALETTES=table("palette"),PROJECT_DESCRIPTIONS=table("description"),
  PROJECT_DESCRIPTION_FOOTNOTES=table("footnote"),PROJECT_CARD_IMAGES=table("artwork");
export const projectDetailBadges=slug=>bySlug.get(slug)?.badges||[];
export const projectShowcaseStatus=p=>p.displayStatus||bundled.projectShowcaseStatus(p);
export const sortProjectShowcase=projects=>[...projects].sort((a,b)=>records.indexOf(a)-records.indexOf(b));
const asset=p=>p?(studio?origin+p:p):null;
export const publicProjectIconSource=slug=>asset(bySlug.get(slug)?.icon);
export const publicProjectImage=(p,i)=>asset(bySlug.get(p.slug)?.artwork||records[i%records.length]?.fallback);
export const publicProjectArtworkSource=publicProjectImage;
export const publicProjectHref=p=>p.href||bundled.publicProjectHref(p);
export function projectFromPublicHash(hash){
  let slug;try{slug=decodeURIComponent(String(hash||"").replace(/^#/,"")).toLowerCase();}catch{return null;}
  return records.find(p=>p.slug===slug||p.href==="/projects#"+slug)||null;
}
const storage=()=>{try{return window.localStorage;}catch{return null;}};
export function selectedProject(){
  let explicit="";try{explicit=decodeURIComponent(location.hash.slice(1));}catch{}
  return chooseRememberedProject(records,storage(),explicit);
}
export function selectProject(slug){
  if(!bySlug.has(slug))return false;
  const url=new URL(location.href);
  url.hash=rememberProject(slug,storage())?"":slug;
  history.replaceState(history.state,"",url);
  location.reload();
  return true;
}
