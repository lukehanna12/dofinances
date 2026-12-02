// Native adaptation of Colosseum utility 0001c4, How It Works 2 (Recovered).
// Numbered image-reveal cards, divided details, no React dependency.
import {WORKSPACE_WALLPAPERS} from "./workspace-wallpapers.js";
import {mountProjectArtworkReveal} from "../../assets/project-artwork-reveal.js";

export const PROJECT_SHOWCASE=Object.freeze([
 {slug:"bootscript",name:"BootScript",kind:"Developer tooling",repository:"lukehanna12/bootscript",status:"review",docs:true},
 {slug:"lightworks",name:"Lightworks",kind:"Translucence experiments",repository:"lukehanna12/lightworks",status:"review",docs:true},
 {slug:"github-readme-chrome-extension",name:"ReadMe GLP",kind:"Browser extension",repository:"lukehanna12/reademe-glp",status:"review",docs:true},
 {slug:"chatgpt-chat-save-chrome-extension",name:"ChatStore",kind:"Browser extension",repository:"lukehanna12/chatstore",status:"review",docs:true},
 {slug:"colosseum",name:"Colosseum",kind:"Development platform",repository:"lukehanna12/colosseum",status:"coming-soon"},
 {slug:"apple-hig-reader",name:"Apple HIGs Reader",kind:"Documentation reader",repository:"lukehanna12/apple-higs-reader",status:"review"},
 {slug:"terminal-scalars",name:"Terminal Scalars",kind:"Terminal utility",repository:null,status:"review"},
 {slug:"unicode-plus",name:"Unicode Plus",kind:"Unicode utility",repository:"lukehanna12/unicode-plus",status:"review"},
 {slug:"liquid-plexiglass-26",name:"Liquid Plexiglass 26",kind:"Material research",repository:null,status:"review"},
 {slug:"3d-liquid-glass-26-swift-package",name:"COE",kind:"Swift package",repository:null,status:"in-progress"},
 {slug:"thin-airbrush",name:"Thin Airbrush",kind:"Creative MCP",repository:null,status:"review"},
 {slug:"protocol-monitor-pruner",name:"Protocol Monitor Pruner",kind:"Chrome extension and CLI",repository:"lukehanna12/protocol-monitor-pruner",status:"review"},
 {slug:"app-caviar",name:"App Caviar",kind:"Application",repository:null,status:"in-progress"},
 {slug:"ozoning-board",name:"Ozoning Board",kind:"Project",repository:null,status:"review"},
 {slug:"hidden-functions",name:"Hidden Functions",kind:"Project",repository:null,status:"coming-soon"},
 {slug:"latexcel",name:"LaTeXceL",kind:"Project",repository:null,status:"review"}
]);
const PHOTO_ROUTES=Object.freeze([
 "projects","colosseum/readme","colosseum/utilities","colosseum/collections",
 "colosseum/providers","colosseum/permissions","colosseum/diagnostics","settings"
]);
// Preserve the curated order within each status group. A linked repository
// does not silently promote an explicitly Review or In Progress project to Ready.
export function projectShowcaseStatus(project){
 if(project.status==="ready")return "Ready";
 if(project.status==="review")return "Review";
 if(project.status==="in-progress")return "In Progress";
 if(project.status==="coming-soon")return "Coming Soon";
 return project.repository||project.docs===true?"Ready":"Coming Soon";
}
const STATUS_ORDER=Object.freeze({"Ready":0,"Review":1,"In Progress":2,"Coming Soon":3});
const SHOWCASE_RANK=new Map([
  ["colosseum",0],
  ["bootscript",1],
  ["app-caviar",2],
  ["hidden-functions",3],
  ["terminal-scalars",4],
  ["latexcel",5],
  ["apple-hig-reader",6],
  ["ozoning-board",7],
  ["unicode-plus",8],
  ["github-readme-chrome-extension",9],
  ["protocol-monitor-pruner",10],
  ["chatgpt-chat-save-chrome-extension",11],
  ["liquid-plexiglass-26",12],
  ["thin-airbrush",13],
  ["lightworks",14],
  ["3d-liquid-glass-26-swift-package",15]
]);
export function sortProjectShowcase(projects){
  return [...projects].sort((a,b)=>{
    const ar=SHOWCASE_RANK.get(a.slug),br=SHOWCASE_RANK.get(b.slug);
    if(ar!==undefined||br!==undefined)return (ar??Infinity)-(br??Infinity);
    return STATUS_ORDER[projectShowcaseStatus(a)]-STATUS_ORDER[projectShowcaseStatus(b)];
  });
}
// Stable per-project choices. Unassigned items keep their current marker and wallpaper.
// Existing published artwork remains linked to original sources; Terminal Scalars uses the full-resolution gallery photograph of P3010_8.
export const PROJECT_CARD_ICONS=Object.freeze({
  "colosseum":"colosseum-lucide.v2",
  "bootscript":"paint-roller",
  "lightworks":"lightworks.v3",
  "github-readme-chrome-extension":"readme-glp.v2",
  "chatgpt-chat-save-chrome-extension":"folder-bookmark",
  "terminal-scalars":"terminal-scalars.v3",
  "unicode-plus":"unicode-plus.v2",
  "liquid-plexiglass-26":"lens",
  "3d-liquid-glass-26-swift-package":"move-3d",
  "apple-hig-reader":"apple-higs-reader.v4",
  "thin-airbrush":"thin-airbrush.v2",
  "protocol-monitor-pruner":"protocol-monitor-pruner.v2",
  "app-caviar":"opacity",
  "ozoning-board":"treehouse-ozoning.v4",
  "hidden-functions":"hidden-functions",
  "latexcel":"latexcel"
});
export const PROJECT_CARD_IMAGES=Object.freeze({
  // Carl Holsøe, Still Life with Classical Column and Statue (Wikimedia Commons, public domain).
  "bootscript":"/assets/project-art/bootscript-holsoe-still-life.v1.webp",
  "lightworks":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/The_Calling_of_Saint_Matthew-Caravaggo_%281599-1600%29.jpg/960px-The_Calling_of_Saint_Matthew-Caravaggo_%281599-1600%29.jpg",
  // Claude Monet, Misty Morning on the Seine in Blue, 1897.
  "github-readme-chrome-extension":"/assets/project-art/readme-glp-monet-misty-seine-blue.v1.webp",
  // Utagawa Hiroshige, Writing Table with Silver Rabbit paperweight, 1819.
  "chatgpt-chat-save-chrome-extension":"/assets/project-art/chatstore-hiroshige-writing-table.v2.webp",
  // Yoshida Hiroshi, Nakabusa River, 1926 (cropped to the printed image).
  "thin-airbrush":"/assets/project-art/thin-airbrush-yoshida-nakabusa-river.v1.webp",
  "colosseum":"https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Cole_Thomas_The_Course_of_Empire_The_Arcadian_or_Pastoral_State_1836.jpg/960px-Cole_Thomas_The_Course_of_Empire_The_Arcadian_or_Pastoral_State_1836.jpg",
  "apple-hig-reader":"https://thisishell-assets.s3.amazonaws.com/uploads/interview/image/784/990RiccardoManzotti.jpg",
  // Source: https://dam-media.fra1.digitaloceanspaces.com/Mohr2020_22_P3010_8_b0152949c4.jpg
  "terminal-scalars":"/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp",
  "app-caviar":"/assets/project-art/app-caviar-source.v2.webp",
  // Norman Rockwell, Shadow Artist, 1920. Smithsonian American Art Museum exhibition.
  "hidden-functions":"/assets/project-art/hidden-functions-rockwell-shadow-artist.v3.jpg",
  "latexcel":"https://upload.wikimedia.org/wikipedia/commons/2/21/Night_Windows_Hopper_MOMA_1928.jpg",
  "unicode-plus":"https://d3d00swyhr67nd.cloudfront.net/w1200h1200/collection/NTI/DYP/NTI_DYP_453771-001.jpg",
  "protocol-monitor-pruner":"https://most-famous-paintings.com/media-resize/960/artworks/images-full/76/18/76183ece8e74b1c3404d66a0bc2e70a6.jpg.webp",
  // Rembrandt, 1633; Isabella Stewart Gardner Museum, PD-Art.
  // https://commons.wikimedia.org/wiki/File:Rembrandt_van_Rijn_-_Christ_in_the_Storm_on_the_Sea_of_Galilee_-_P21s24_-_private_collection.jpg
  "liquid-plexiglass-26":"/assets/project-art/liquid-plexiglass-26-rembrandt-storm.v2.webp",
  // Juan Sánchez Cotán, Museo de Bellas Artes de Granada, PD-Art.
  // https://commons.wikimedia.org/wiki/File:MBAGR-bodegoncardo.jpg
  "3d-liquid-glass-26-swift-package":"/assets/project-art/3d-liquid-glass-cotan-cardo.v2.webp",
  "ozoning-board":"/assets/project-art/ozoning-board-el-khasne.v1.webp"
});
function fallbackImagePath(index){
 const wallpaper=WORKSPACE_WALLPAPERS[PHOTO_ROUTES[index%PHOTO_ROUTES.length]];
 return wallpaper.path||"/wallpapers/"+wallpaper.sha+"."+wallpaper.ext;
}
function imagePath(project,index){
 return PROJECT_CARD_IMAGES[project.slug]||fallbackImagePath(index);
}
function element(tag,className,text){
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(text!==undefined)node.textContent=text;
 return node;
}
function row(text){
 const box=element("div","project-showcase-row");
 box.append(element("span","",text));
 return box;
}
function makeCard(project,index,slugRoute){
 const active=!!project.repository||project.docs===true;
 const status=projectShowcaseStatus(project);
 const statusClass=status==="Review"?"project-showcase-badge--review":status==="In Progress"?"project-showcase-badge--progress":status==="Ready"?"project-showcase-badge--ready":"project-showcase-badge--soon";
 const card=element(active?"a":"article","project-showcase-card "+(active?"is-active":"is-coming-soon"));
 card.dataset.projectSlug=project.slug;
 card.style.setProperty("--project-index",String(index));
 card.setAttribute("aria-label",project.name+" - "+status);
 if(active)card.href="#"+slugRoute(project.slug);
 else card.tabIndex=0;

 // Wallpaper objects are already public, SHA-allowlisted and served by our Worker.
 // Do not fetch the full photographic image until hover, focus or touch.
 const photo=element("img","project-showcase-photo");
 photo.alt="";photo.loading="lazy";photo.decoding="async";
 const src=imagePath(project,index);
 const preferred=PROJECT_CARD_IMAGES[project.slug];
 // If an external publisher removes or blocks its file, keep the card usable.
 photo.addEventListener("error",()=>{
  if(preferred&&photo.getAttribute("src")===src)photo.src=fallbackImagePath(index);
 },{once:true});
 mountProjectArtworkReveal(photo,card);
 const reveal=()=>{if(!photo.hasAttribute("src"))photo.src=src;};
 card.addEventListener("pointerenter",reveal,{once:true});
 card.addEventListener("focusin",reveal,{once:true});
 card.addEventListener("pointerdown",reveal,{once:true});
 const shade=element("span","project-showcase-shade");
 shade.setAttribute("aria-hidden","true");
 const content=element("span","project-showcase-content");
 const upper=element("span","project-showcase-upper");
 const top=element("span","project-showcase-top");
 const iconName=PROJECT_CARD_ICONS[project.slug];
 const number=element("span","project-showcase-number"+(iconName?" project-showcase-number--icon":""),iconName?undefined:String(index+1));
 number.setAttribute("aria-hidden","true");
 if(iconName){
  const icon=element("img","project-showcase-lucide");
  icon.src="/app/assets/project-icons/"+iconName+".svg";
  icon.width=28;icon.height=28;icon.alt="";icon.decoding="async";
  number.append(icon);
 }
 const badge=element("span","project-showcase-badge "+statusClass,status);
 top.append(number,badge);
 const title=element("span","project-showcase-title",project.name);
 const action=element("span","project-showcase-action",active?"View project":"In development");
 if(active){
  const arrow=document.createElementNS("http://www.w3.org/2000/svg","svg");
  for(const [key,value] of Object.entries({viewBox:"0 0 24 24",width:"16",height:"16",fill:"none",stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"}))
   arrow.setAttribute(key,value);
  const path=document.createElementNS("http://www.w3.org/2000/svg","path");
  path.setAttribute("d","M5 12h14m-6-6 6 6-6 6");arrow.append(path);action.append(arrow);
 }
 upper.append(top,title,action);
 const bottom=element("span","project-showcase-details");
 bottom.append(row(project.kind),row(project.repository?"GitHub - "+project.repository:
  project.docs?"Local Docs - Editable":"Repository not yet available"));
 content.append(upper,bottom);
 card.append(photo,shade,content);
 return card;
}
export function renderProjectShowcase(root,projects,slugRoute){
 const canonical=new Set(PROJECT_SHOWCASE.map(p=>p.slug));
 // Account records are authoritative for migrated curated repository links.
 const linkedSlugs=new Set(["bootscript","unicode-plus","lightworks","github-readme-chrome-extension","chatgpt-chat-save-chrome-extension"]);
 const account=new Map((Array.isArray(projects)?projects:[])
  .filter(p=>p&&linkedSlugs.has(p.slug)).map(p=>[p.slug,p]));
 // Preserve account-created projects: the curated items always come first.
 const additional=(Array.isArray(projects)?projects:[])
  .filter(p=>p&&typeof p.slug==="string"&&typeof p.name==="string"&&!canonical.has(p.slug)&&p.slug!=="3d-liquid-glass-27-swift-package")
  .map(p=>({slug:p.slug,name:p.name,kind:"Project workspace",repository:p.repository||null}));
 const entries=sortProjectShowcase([...PROJECT_SHOWCASE.map(project=>{
  const saved=account.get(project.slug);
  return saved?{...project,repository:saved.repository||null}:project;
 }),...additional]);
 const fragment=document.createDocumentFragment();
 entries.forEach((project,index)=>fragment.append(makeCard(project,index,slugRoute)));
 root.replaceChildren(fragment);
 return entries.length;
}
