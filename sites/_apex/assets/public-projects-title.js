/* Public card title typography; independent of glass material. Count
 * Unicode grapheme clusters, including spaces. Wrap only between words. */
export const MAX_PROJECT_TITLE_LENGTH=30;
export const MAX_PROJECT_TITLE_LINE_LENGTH=15;
const segmenter=new Intl.Segmenter(undefined,{granularity:"grapheme"});
export function projectTitleLength(text){
 return Array.from(segmenter.segment(text)).length;
}
export function validateProjectTitle(title){
 if(typeof title!=="string"||!title||title.trim()!==title||/[^\S ]| {2,}/u.test(title))
  throw new TypeError("Project title must be nonempty with single spaces between words");
 if(projectTitleLength(title)>MAX_PROJECT_TITLE_LENGTH)
  throw new RangeError("Project title exceeds 30 characters");
 if(title.split(" ").some(word=>projectTitleLength(word)>MAX_PROJECT_TITLE_LINE_LENGTH))
  throw new RangeError("Project title has a word exceeding 15 characters");
 return title;
}
export function projectTitleLines(title){
 validateProjectTitle(title);
 const lines=[];
 let current="";
 for(const word of title.split(" ")){
  const candidate=current?current+" "+word:word;
  if(projectTitleLength(candidate)>MAX_PROJECT_TITLE_LINE_LENGTH){
   lines.push(current);current=word;
  }else current=candidate;
 }
 lines.push(current);
 return lines;
}
export function projectTitleWidthShare(length){
 if(!Number.isInteger(length)||length<1||length>MAX_PROJECT_TITLE_LINE_LENGTH)
  throw new RangeError("Title line length must be 1–15 characters");
 // Linear interpolation through 9 → 55%, 15 → 80%. For a wrapped title,
 // the longest line sets the target; short trailing words never enlarge.
 return Math.max(.25,.55+(length-9)*(.25/6));
}
export function projectTitleRatio(lines,widths,referenceSize=100){
 if(lines.length!==widths.length||!lines.length||
    !Number.isFinite(referenceSize)||referenceSize<=0||
    widths.some(width=>!Number.isFinite(width)||width<=0))
  throw new RangeError("Invalid title font measurements");
 const longest=Math.max(...lines.map(projectTitleLength));
 return referenceSize*projectTitleWidthShare(longest)/Math.max(...widths);
}
// Gallery sizing uses the original measured ratios of these exact references.
export const PROJECT_TITLE_REFERENCES=Object.freeze({1:"bootscript",2:"hidden-functions"});
export function mountProjectTitleSizing(root){
 // Preserve native glyph advances, kerning and letter spacing. The original
 // Terminal Scalars ratio is retained solely as the glass clearance baseline.
 // Container units track live widths through reflow, expansion and ghosts.
 const titles=[...root.querySelectorAll(".project-showcase-title")];
 const gallery=!!root.querySelector(".project-showcase-grid");
 const measured=new Map();
 const measure=()=>{
  for(const title of titles){
   const card=title.closest(".project-showcase-card");
   const lines=[...title.querySelectorAll(".project-showcase-title-line")];
   if(!card||!lines.length)continue;
   if(gallery&&!Object.values(PROJECT_TITLE_REFERENCES).includes(card.dataset.projectSlug)&&card.dataset.projectSlug!=="terminal-scalars"&&PROJECT_TITLE_REFERENCES[lines.length])continue;
   title.style.fontSize="100px";
   const widths=lines.map(line=>line.getBoundingClientRect().width);
   title.style.removeProperty("font-size");
   if(widths.every(w=>w>0)){
    const ratio=projectTitleRatio(lines.map(line=>line.textContent),widths);
    measured.set(card.dataset.projectSlug,ratio);
    if(!gallery){
     // Measure cap height in the identical font. The CSS cap unit follows
     // the same font metrics, so the title and icon share a live size.
     const style=getComputedStyle(title),ctx=document.createElement("canvas").getContext("2d");
     ctx.font=style.fontStyle+" "+style.fontWeight+" 100px "+style.fontFamily;
     const cap=ctx.measureText("B").actualBoundingBoxAscent;
     card.style.setProperty("--project-detail-heading-fit",String(100/(Math.max(...widths)+.8*cap)));
     card.style.setProperty("--project-detail-title-max-size",120/lines.length/1.04+"px");
    }
    if(card.dataset.projectSlug==="terminal-scalars"){
     root.style.setProperty("--project-terminal-title-ratio",String(ratio));
     root.style.setProperty("--project-terminal-title-lines",String(lines.length));
    }
   }
  }
  for(const title of titles){
   const card=title.closest(".project-showcase-card");
   if(!card)continue;
   const count=title.querySelectorAll(".project-showcase-title-line").length;
   const reference=gallery?PROJECT_TITLE_REFERENCES[count]:null;
   const ratio=measured.get(reference??card.dataset.projectSlug);
   if(ratio!==undefined)card.style.setProperty("--project-title-ratio",String(ratio));
  }
 };
 measure();
 document.fonts?.ready.then(()=>{if(root.isConnected)measure();});
}
