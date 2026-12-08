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
const SINGLE_LINE_DETAIL_SLUGS=new Set(["terminal-scalars","apple-hig-reader","protocol-monitor-pruner","liquid-plexiglass-26"]);
export function projectDetailTitleLines(title,slug){
 return SINGLE_LINE_DETAIL_SLUGS.has(slug)?[validateProjectTitle(title)]:projectTitleLines(title);
}
export function projectTitleWidthShare(length){
 if(!Number.isInteger(length)||length<1||length>MAX_PROJECT_TITLE_LINE_LENGTH)
  throw new RangeError("Title line length must be 1–15 characters");
 // Linear interpolation through 9 → 55%, 15 → 80%. For a wrapped title,
 // the longest line sets the target; short trailing words never enlarge.
 return Math.max(.25,.55+(length-9)*(.25/6));
}
export function projectTitleRatio(lines,widths,referenceSize=100,{detail=false}={}){
 if(lines.length!==widths.length||!lines.length||
    !Number.isFinite(referenceSize)||referenceSize<=0||
    widths.some(width=>!Number.isFinite(width)||width<=0))
  throw new RangeError("Invalid title font measurements");
 const longest=Math.max(...lines.map(projectTitleLength));
 return referenceSize*projectTitleWidthShare(detail?Math.min(longest,MAX_PROJECT_TITLE_LINE_LENGTH):longest)/Math.max(...widths);
}
// Gallery sizing uses the original measured ratios of these exact references.
export const PROJECT_TITLE_REFERENCES=Object.freeze({1:"bootscript",2:"terminal-scalars"});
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
    const ratio=projectTitleRatio(lines.map(line=>line.textContent),widths,100,{detail:!gallery});
    measured.set(card.dataset.projectSlug,ratio);
    if(!gallery){
     // Measure cap height in the identical font. The CSS cap unit follows
     // the same font metrics, so the title and icon share a live size.
     const style=getComputedStyle(title),ctx=document.createElement("canvas").getContext("2d");
     ctx.font=style.fontStyle+" "+style.fontWeight+" 100px "+style.fontFamily;
     const cap=ctx.measureText("B").actualBoundingBoxAscent;
     card.style.setProperty("--project-detail-heading-fit",String(100/(Math.max(...widths)+cap)));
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

 // Detail-only geometry: the clock raster centers font bounds per line.
 // Reserve measured ink, including descenders, plus an antialias guard.
export function projectDetailInkLineHeight(fontSize,metrics){
 let height=fontSize*1.04;
 for(const m of metrics){
  const ascent=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0;
  const descent=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0;
  const top=2*(m.actualBoundingBoxAscent||0)-ascent+descent;
  const bottom=2*(m.actualBoundingBoxDescent||0)+ascent-descent;
  height=Math.max(height,top+2,bottom+2);
 }
 return Math.ceil(height*64)/64;
}

// Preserve last-baseline alignment at compact widths. Smoothly hand off
// to the center between the glass top and the bottom of its fade by 600px.
export function projectDetailIconOffset(width,alignedCenter,bandTop,bandHeight){
 const t=Math.max(0,Math.min(1,(width-390)/210));
 return t===0?0:(bandTop+bandHeight*.5-alignedCenter)*t*t*(3-2*t);
}

export function mountProjectDetailGeometry(hero){
 const title=hero.querySelector(".project-showcase-title");
 const heading=hero.querySelector(".project-detail-heading");
 const marker=hero.querySelector(".project-showcase-number");
 const boundary=hero.querySelector(".project-showcase-regular-boundary");
 if(!title||!heading||!marker||!boundary)return ()=>{};
 const lines=[...title.querySelectorAll(".project-showcase-title-line")];
 const ctx=document.createElement("canvas").getContext("2d");
 let offset=0,active=true;
 // The receipt identifies the actual measurement, not merely the presence
 // of a line-height from a previous layout or fallback font.
 const publish=(name,value)=>{if(title.dataset[name]!==value)title.dataset[name]=value;};
 const update=()=>{
  if(!active||!hero.isConnected)return;
  const style=getComputedStyle(title),size=parseFloat(style.fontSize);
  if(ctx&&size>0){
   ctx.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
   ctx.direction=style.direction||"ltr";
   ctx.textAlign="left";ctx.textBaseline="alphabetic";
   if("letterSpacing" in ctx)ctx.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;
   if("fontKerning" in ctx)ctx.fontKerning=style.fontKerning||"auto";
   const value=projectDetailInkLineHeight(size,lines.map(line=>ctx.measureText(line.textContent)))+"px";
   if(title.style.getPropertyValue("--project-detail-line-height")!==value)
    title.style.setProperty("--project-detail-line-height",value);
   publish("projectDetailMeasuredFont",String(size));
   publish("projectDetailMeasuredViewport",String(window.innerWidth));
  }
  const rect=hero.getBoundingClientRect(),band=boundary.getBoundingClientRect(),icon=marker.getBoundingClientRect();
  // Translation changes neither flex alignment nor reserved horizontal space.
  const alignedCenter=icon.top+icon.height*.5-offset;
  const next=projectDetailIconOffset(rect.width,alignedCenter,band.top,band.height);
  if(Math.abs(next-offset)>0.005){
   offset=next;marker.style.setProperty("--project-detail-icon-y",offset+"px");
  }
 };
 const observer=new ResizeObserver(update);
 for(const node of [hero,heading,title,marker,boundary])observer.observe(node);
 update();
 document.fonts?.ready.then(update);
 return ()=>{active=false;observer.disconnect();delete title.dataset.projectDetailMeasuredFont;delete title.dataset.projectDetailMeasuredViewport;};
}
