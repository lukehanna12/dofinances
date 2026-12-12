// Independent specimen geometry and material choices. Native Path commands
// are supplied by the pinned LP26 package; no fitted corner curves.
export const CANVAS_STYLES=Object.freeze(["clock","clear","regular","identity","widget","dock","window","notification"]);
export const CANVAS_SHAPES=Object.freeze([
 ["text","Text"],["rectangle","Rectangle"],["circle","Circle"],["capsule","Smooth cap."],["capsule-circular","Circular cap."],
 ["continuous","Smooth rect."],["circular","Round rect."],["uneven-continuous","Smooth uneven"],["uneven-circular","Round uneven"],["equalUneven","Equal uneven"],["triangle","Triangle"]
]);
const kinds=CANVAS_SHAPES.map(([k])=>k);
export function defaultCanvasShape(kind="text"){
 return {kind,width:kind==="circle"?120:240,height:kind.startsWith("capsule")?48:120,radius:24,tl:36,tr:12,br:30,bl:6};
}
export function normalizeCanvasShape(value,legacyStyle="clock"){
 const d=defaultCanvasShape(kinds.includes(value?.kind)?value.kind:legacyStyle==="clock"?"text":"capsule-circular");
 const number=(k,min,max)=>value?.[k]!==null&&value?.[k]!==""&&Number.isFinite(Number(value?.[k]))?Math.min(max,Math.max(min,Number(value[k]))):d[k];
 return {...d,width:number("width",8,800),height:number("height",8,800),radius:number("radius",0,400),tl:number("tl",0,400),tr:number("tr",0,400),br:number("br",0,400),bl:number("bl",0,400)};
}
export function canvasShapeSize(s){return [s.width,s.kind==="circle"?s.width:s.height];}
export function canvasShapeCommands(api,s){
 const [w,h]=canvasShapeSize(s);
 if(s.kind==="text")return null;
 if(s.kind==="triangle")return [{kind:0,points:[[w/2,0]]},{kind:1,points:[[w,h]]},{kind:1,points:[[0,h]]},{kind:4,points:[]}];
 const k=s.kind==="equalUneven"?"uneven-continuous":s.kind;
 const radii=s.kind.startsWith("uneven-")?[s.tl,s.tr,s.br,s.bl]:[s.radius,s.radius,s.radius,s.radius];
 return api(k,[0,0,w,h],radii);
}
export function canvasShapePath(api,s){return canvasShapeCommands(api,s)?.map(({kind,points})=>["M","L","Q","C","Z"][kind]+points.map(p=>p.join(" ")).join(" ")).join(" ")??"";}
export function isCapturedCapsule(s,style){return ["clear","regular","window"].includes(style)&&s.kind==="capsule-circular"&&s.width===240&&s.height===48;}
