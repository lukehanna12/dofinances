export type CatalogItem = {id:string;name:string;description:string;category:string;pro:boolean;image:string};
export const CATEGORY_LABELS:Record<string,string>={overview:"Overview",features:"Features",implementation:"Implementation",setup:"Setup",performance:"Performance",examples:"Examples"};
// Existing Studio public artwork, not fabricated screenshots or project metrics.
export const CATALOG:CatalogItem[]=[
  {id:"overview",name:"Project overview",description:"Purpose and intended audience",category:"overview",pro:false,image:"/assets/project-art/bootscript-holsoe-still-life.v1.webp"},
  {id:"features",name:"Core capabilities",description:"Explore what the project offers",category:"features",pro:false,image:"/assets/project-icons/colosseum-lucide.v2.svg"},
  {id:"how-it-works",name:"Implementation",description:"Architecture and workflow",category:"implementation",pro:false,image:"/assets/project-icons/protocol-monitor-pruner.v2.svg"},
  {id:"getting-started",name:"Getting started",description:"Requirements and setup",category:"setup",pro:false,image:"/assets/project-icons/terminal-scalars.v3.svg"},
  {id:"performance",name:"Performance",description:"Rendering and verification",category:"performance",pro:false,image:"/assets/project-icons/move-3d.svg"},
  {id:"examples",name:"Examples",description:"Project usage and notes",category:"examples",pro:false,image:"/assets/project-icons/readme-glp.v2.svg"},
];
export const catalogItemHref=(item:CatalogItem)=>item.id==="overview"?"#overview":"#"+item.id;
