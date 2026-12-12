// Constant screen-space clearance on the standard 8px design grid. Keep
// the handle target independent of text size, DPR and the current zoom.
export const OBJECT_PADDING=8;
// Extra drag-only screen-space clearance beyond the visible selection box.
export const OBJECT_DRAG_MARGIN=7;
export function objectDragBounds(selection){return paddedObjectBounds(selection,OBJECT_DRAG_MARGIN);}
export function paddedObjectBounds(r,p=OBJECT_PADDING){return {left:r.left-p,top:r.top-p,right:r.right+p,bottom:r.bottom+p,width:r.width+2*p,height:r.height+2*p};}
export function containsPoint(r,{x,y}){return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}
export function cornerResize(r,origin,corner,start,end,scale){
 const fixed={x:corner.endsWith("w")?r.right:r.left,y:corner.startsWith("n")?r.bottom:r.top};
 const dx=(corner.endsWith("w")?-1:1)*r.width,dy=(corner.startsWith("n")?-1:1)*r.height;
 const ratio=1+((end.x-start.x)*dx+(end.y-start.y)*dy)/Math.max(1,dx*dx+dy*dy);
 const next=Math.max(.25,Math.min(3,scale*ratio)),actual=next/scale;
 return {scale:next,x:(fixed.x-origin.x)*(1-actual),y:(fixed.y-origin.y)*(1-actual)};
}
// Compute the untransformed ink of each replica from the same font metrics
// and baseline convention as the destination-sampled optical glyph producer.
export function measureObjectInk(ctx,text,style,width,height,grid){
 ctx.font=style.fontStyle+" "+style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
 ctx.textAlign=style.direction==="rtl"?"right":"left";ctx.direction=style.direction||"ltr";
 if("letterSpacing" in ctx)ctx.letterSpacing=style.letterSpacing==="normal"?"0px":style.letterSpacing;
 if("fontKerning" in ctx)ctx.fontKerning=style.fontKerning||"auto";
 const m=ctx.measureText(text),ascent=m.fontBoundingBoxAscent||m.actualBoundingBoxAscent||0,descent=m.fontBoundingBoxDescent||m.actualBoundingBoxDescent||0;
 const gx=parseFloat(style.columnGap)||0,gy=parseFloat(style.rowGap)||0,w=(width-gx*(grid-1))/grid,h=(height-gy*(grid-1))/grid;
 const underline=style.getPropertyValue?.("--canvas-underline")==="1",size=parseFloat(style.fontSize),rtl=style.direction==="rtl";
 return Array.from({length:grid*grid},(_,i)=>{
  const cellX=i%grid*(w+gx),cellY=Math.floor(i/grid)*(h+gy),x=cellX+(grid===1?(rtl?w:0):(w-m.width)/2+(rtl?m.width:0)),y=cellY+(h-ascent-descent)/2+ascent;
  let left=x-m.actualBoundingBoxLeft,right=x+m.actualBoundingBoxRight,top=y-m.actualBoundingBoxAscent,bottom=y+m.actualBoundingBoxDescent;
  if(underline){const u=rtl?x-m.width:x;left=Math.min(left,u);right=Math.max(right,u+m.width);top=Math.min(top,y+size*.10);bottom=Math.max(bottom,y+size*.10+Math.max(.5,size*.055));}
  // Empty/whitespace editing still has a small, selectable insertion region.
  if(!(right>left)){left=cellX;right=cellX+Math.max(2,w);}
  if(!(bottom>top)){top=cellY;bottom=cellY+Math.max(2,h);}
  return {left,top,right,bottom};
 });
}
export function projectObjectInk(rect,logicalWidth,logicalHeight,ink){
 const sx=rect.width/Math.max(1,logicalWidth),sy=rect.height/Math.max(1,logicalHeight);
 return ink.map(r=>({left:rect.left+r.left*sx,top:rect.top+r.top*sy,right:rect.left+r.right*sx,bottom:rect.top+r.bottom*sy}));
}
export function unionObjectInk(rects){
 const left=Math.min(...rects.map(r=>r.left)),top=Math.min(...rects.map(r=>r.top)),right=Math.max(...rects.map(r=>r.right)),bottom=Math.max(...rects.map(r=>r.bottom));
 return {left,top,right,bottom,width:right-left,height:bottom-top};
}

export const normalizeRotation=a=>((a%360)+360)%360;
export function snapRotation(a,threshold=5){const n=Math.round(a/90)*90;return normalizeRotation(Math.abs(a-n)<=threshold?n:a);}
export function rotatePoint(p,origin,degrees){const t=degrees*Math.PI/180,c=Math.cos(t),s=Math.sin(t),x=p.x-origin.x,y=p.y-origin.y;return {x:origin.x+x*c-y*s,y:origin.y+x*s+y*c};}
export function resizeObject(r,origin,handle,start,end,transform,proportional=false){
 const a=rotatePoint(start,origin,-transform.rotation),b=rotatePoint(end,origin,-transform.rotation);
 if(proportional&&handle.length===2){
  const next=cornerResize(r,origin,handle,a,b,transform.scale),p=rotatePoint({x:origin.x+next.x,y:origin.y+next.y},origin,transform.rotation);
  return {...transform,scale:next.scale,x:p.x-origin.x,y:p.y-origin.y};
 }
 const sx=handle.includes("w")?-1:handle.includes("e")?1:0,sy=handle.includes("n")?-1:handle.includes("s")?1:0;
 const clamp=n=>Math.max(.1,Math.min(8,n));
 const stretchX=sx?clamp(transform.stretchX*(1+sx*(b.x-a.x)/Math.max(1,r.width))):transform.stretchX;
 const stretchY=sy?clamp(transform.stretchY*(1+sy*(b.y-a.y)/Math.max(1,r.height))):transform.stretchY;
 const fx=sx<0?r.right:sx>0?r.left:origin.x,fy=sy<0?r.bottom:sy>0?r.top:origin.y;
 const p=rotatePoint({x:origin.x+(fx-origin.x)*(1-stretchX/transform.stretchX),y:origin.y+(fy-origin.y)*(1-stretchY/transform.stretchY)},origin,transform.rotation);
 return {...transform,stretchX,stretchY,x:p.x-origin.x,y:p.y-origin.y};
}
