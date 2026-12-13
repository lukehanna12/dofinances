// Build-time Studio-only changes to the shared public shell and optical assets.
function replace(source,from,to){
 if(source.split(from).length!==2)throw Error("Studio landing source changed: "+from.slice(0,100));
 return source.replace(from,to);
}
const icon=(path)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const button=(name,path)=>'<button class="cta6-action studio-utility-square" type="button" data-home-cta-glass data-studio-utility="'+name.toLowerCase()+'" aria-label="'+name+'" data-studio-tooltip-disabled>'+icon(path)+'</button>';
export function landingControls(html,{exampleUtilities=false}={}){
 // Both copies of the top bar are still present before overflow packing.
 html=html.replace(/<button class="global-menu-control" type="button">Quick Downloads<\/button>/g,'<button class="global-menu-control" type="button" data-studio-nav="home">Home</button>')
 .replace(/<button class="global-menu-control" type="button" data-public-target="\/projects">Projects<\/button>/g,'<button class="global-menu-control" type="button" data-studio-nav="about">About</button>')
 .replace(/<button class="global-menu-control" type="button">FAQs<\/button>/g,'<button class="global-menu-control" type="button" data-public-target="/projects">Work</button>')
 .replace(/<button class="global-menu-control" type="button">Settings<\/button>/g,'<button class="global-menu-control" type="button" data-studio-nav="contact">Contact</button>');
 html=replace(html,'<button class="cta6-action" type="button" data-home-cta-glass>About</button>',''+button("Downloads",'<path d="M14 21H4C2.89543 21 2 20.1046 2 19V5C2 3.89543 2.89543 3 4 3H20C21.1046 3 22 3.89543 22 5V14M2 7H22M19.5 16V22M17 19.5l2.5 2.5 2.5-2.5"/><path d="M5 5.01l.01-.01111M8 5.01l.01-.01111M11 5.01l.01-.01111" stroke-width="1.5"/>')+'\n              '+button("Settings",'<circle cx="12" cy="12" r="3"/><path d="M12 2h2l.7 3 2.1 1.2 2.9-.9 2 3.4-2.1 2.1v2.4l2.1 2.1-2 3.4-2.9-.9-2.1 1.2-.7 3h-4l-.7-3-2.1-1.2-2.9.9-2-3.4 2.1-2.1v-2.4L2.3 8.7l2-3.4 2.9.9L9.3 5l.7-3Z"/>'));
 // The original chat example uses Lucide download/settings geometry.
 // Replace only the two bottom icon paths, not the corner clock labels.
 if(exampleUtilities){
  const paths={
   downloads:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
   settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'
  };
  for(const [name,path] of Object.entries(paths)){
   const match=html.match(new RegExp('data-studio-utility="'+name+'"[^>]*>(<svg[\\s\\S]*?<\\/svg>)'));
   if(!match)throw Error("Missing Studio utility icon "+name);
   html=replace(html,match[1],icon(path).replace('stroke-width="1.8"','stroke-width="2"'));
  }
 }
 // Put the independent clock action first, then the centered row.
 html=html.replace(/(<button class="cta6-action studio-utility-square"[^]*?<\/button>)\s*(<button class="cta6-action studio-utility-square"[^]*?<\/button>)\s*(<button class="cta6-action"[^>]*data-studio-projects-clock[^>]*>See Projects<\/button>)\s*(<a class="cta6-action" data-home-cta-glass href="\/login">Sign in<\/a>)/,"$3\n              $1\n              $4\n              $2");
 html=replace(html,'data-public-target="/projects">See Projects</button>','data-public-target="/projects">Projects</button>');
 const extra=(name,label)=>'<button class="cta6-action studio-corner-clock" type="button" data-studio-extra-clock="'+name+'" data-glass-text="clock-text" data-glass-material="clock-text">'+label+'</button>';
 return html.replace(/(<button class="cta6-action studio-utility-square"[^>]*data-studio-utility="settings"[^]*?<\/button>)/,'$1\n              '+extra("signin","Sign in")+'\n              '+extra("downloads","Downloads")+'\n              '+extra("settings","Settings"));
}
export function studioGlowSurface(source,{synchronizeAudit=true}={}){
 // Rebuild actual material-space wire/filament geometry, not just its CSS mask.
 source=replace(source,'ICON=.49,R=ICON/24','ICON=.70,R=ICON/24');
 source=source.replaceAll('.255','((1-ICON)/2)');

 // Preserve the original rapid onset, but keep the actual final rim
 // contribution in its own continuous material-coordinate history.
 source=replace(source,'export const PERIMETER_FADE_MS=90;','export const PERIMETER_FADE_MS=3000;\nexport const PERIMETER_RISE_MS=90;');
 source=replace(source,'const step=Math.max(0,elapsedMs)/PERIMETER_FADE_MS;\n  return clamp(target,Math.max(0,previous-step),Math.min(1,previous+step));','const dt=Math.max(0,elapsedMs);\n  return clamp(target,Math.max(0,previous-dt/PERIMETER_FADE_MS),Math.min(1,previous+dt/PERIMETER_RISE_MS));');
 // The mesh holds a directional rim exposure at each vertex. An exposure
 // can brighten quickly; every location fades from its last exposure over
 // at least 3000ms, independently of subsequent pointer motion.
 source=replace(source,'peaks=[],rimPeaks=[],triangles=[]','peaks=[],rimPeaks=[],iconPeaks=[],triangles=[]');
 source=replace(source,'peaks.push(0,0,0);rimPeaks.push(0,0,0);','peaks.push(0,0,0);rimPeaks.push(0,0,0);iconPeaks.push(0,0,0);');
 source=replace(source,'rimPeaks.push(...rgb.map((v,i)=>Math.max(0,v-base[i])));','rimPeaks.push(...rgb.map((v,i)=>Math.max(0,v-base[i])));\n      iconPeaks.push(...color.map((v,i)=>Math.min(base[i],1-(1-clamp(v*cTube))*(1-clamp(wTube)))));');
 source=replace(source,'rimPeak:new Float32Array(rimPeaks)}','rimPeak:new Float32Array(rimPeaks),iconPeak:new Float32Array(iconPeaks)}');
 source=replace(source,'export function buildPresentationMap(mesh,size){','export function buildPresentationMap(mesh,size,scale=1){');
 source=replace(source,'const ax=vertices[a]*size,ay=vertices[a+1]*size,bx=vertices[b]*size,by=vertices[b+1]*size,cx=vertices[c]*size,cy=vertices[c+1]*size;','const q=i=>(.5+(vertices[i]-.5)*scale)*size;\n    const ax=q(a),ay=q(a+1),bx=q(b),by=q(b+1),cx=q(c),cy=q(c+1);');
 source=replace(source,'export function sampleOpticalPresentation(state,size,audit=false){',`export function rimExposure(x,y,focus){
 const dx=x-(focus?.sourceX??.5),dy=y-(focus?.sourceY??.5);
 return .16+.84*Math.exp(-.5*(dx*dx+dy*dy)/(.36*.36));
}
export function updateDirectionalRim(state,target,focus,now,dt){
 const {rimPeak,vertices}=state;
 if(!state.rimHistory||state.rimHistory.length!==vertices.length/2){
  state.rimHistory=new Float32Array(vertices.length/2);
  state.rimDecayStart=new Float64Array(vertices.length/2);
  state.rimDecayValue=new Float32Array(vertices.length/2);
  state.rimGoal=new Float32Array(vertices.length/2);
 }
 const history=state.rimHistory;let maximum=0;
 const strength=target>0?(focus?.core===undefined?perimeterTarget(target):Number(focus.core)):0;
 for(let i=0;i<history.length;i++){
  if(!rimPeak[3*i]&&!rimPeak[3*i+1]&&!rimPeak[3*i+2])continue;
  const x=vertices[i*2]*SPAN-PAD,y=vertices[i*2+1]*SPAN-PAD;
  const goal=strength*rimExposure(x,y,focus);
  let old=history[i];
  if(goal>=old-1e-7){old=Math.min(goal,old+dt/PERIMETER_RISE_MS);state.rimDecayStart[i]=now;state.rimDecayValue[i]=old;}
  else {
   // A lower target cannot retroactively charge the preceding held interval.
   if(state.rimGoal[i]>=old-1e-7||state.rimDecayStart[i]===0){state.rimDecayStart[i]=now;state.rimDecayValue[i]=old;}
   old=Math.max(goal,state.rimDecayValue[i]*Math.max(0,1-(now-state.rimDecayStart[i])/PERIMETER_FADE_MS));
  }
  history[i]=old;state.rimGoal[i]=goal;maximum=Math.max(maximum,old);
 }
 state.perimeterStrength=maximum;
 return maximum;
}
export function sampleOpticalPresentation(state,size,audit=false){`);
 source=replace(source,'const actualPeak=i=>peak[i]-(rimPeak?.[i]??0)*suppression;','const directional=state.rimHistory,z=state.iconScale??1;\n  const iconMap=z!==1&&state.iconPeak?(state.iconPresentation?.size===sampleSize&&state.iconPresentation.scale===z?state.iconPresentation:(state.iconPresentation={...buildPresentationMap(state,sampleSize,z),scale:z})):null;\n  if(!iconMap)state.iconPresentation=null;\n  const actualPeak=i=>directional?Math.max(0,peak[i]-(rimPeak?.[i]??0)-(iconMap?state.iconPeak[i]:0)):peak[i]-(rimPeak?.[i]??0)*suppression;');
 source=replace(source,'if(state.presentationVertexPeak!==peak||state.presentationVertexSuppression!==suppression){','if(state.presentationVertexPeak!==peak||state.presentationVertexSuppression!==suppression||state.presentationVertexIcon!==Boolean(iconMap)){\n    state.presentationVertexIcon=Boolean(iconMap);');
 source=replace(source,'if(!audit&&reused){','if(!audit&&reused&&!iconMap){');
 source=replace(source,'if(uniform||audit){pr+=u*peak[a]','if(iconMap){const it=iconMap.faces[k];if(it!==0xffffffff){const ia=triangles[it]*3,ib=triangles[it+1]*3,ic=triangles[it+2]*3,iu=iconMap.weights[k*2],iv=iconMap.weights[k*2+1],iw=1-iu-iv,ip=state.iconPeak;const ch=j=>iu*ip[ia+j]*(uniform?1:values[ia+j])+iv*ip[ib+j]*(uniform?1:values[ib+j])+iw*ip[ic+j]*(uniform?1:values[ic+j]);r+=ch(0);g+=ch(1);bl+=ch(2);}}\n      if(uniform||audit){pr+=u*peak[a]');
 source=replace(source,'if(uniform&&!audit){','if(uniform&&!audit&&!directional){');
 source=replace(source,'const suppression=1-(state.perimeterStrength??1);','const suppression=state.rimHistory?1:1-(state.perimeterStrength??1);');
 // With separate history, composite base and perimeter independently
 // before output encoding. Neither is multiplied by the other.
 source=replace(source,'let r=0,g=0,bl=0,pr=0,pg=0,pb=0,slowR=0,slowG=0,slowB=0;','let r=0,g=0,bl=0,pr=0,pg=0,pb=0,slowR=0,slowG=0,slowB=0,rr=0,rg=0,rb=0;');
 source=replace(source,'if(uniform||audit){pr+=u*peak[a]','if(directional){const da=directional[a/3]*u,db=directional[b/3]*v,dc=directional[c/3]*w;rr+=da*rimPeak[a]+db*rimPeak[b]+dc*rimPeak[c];rg+=da*rimPeak[a+1]+db*rimPeak[b+1]+dc*rimPeak[c+1];rb+=da*rimPeak[a+2]+db*rimPeak[b+2]+dc*rimPeak[c+2];}\n      if(uniform||audit){pr+=u*peak[a]');
 source=replace(source,'r*=factor;g*=factor;bl*=factor;','r=clamp((r+rr)*factor);g=clamp((g+rg)*factor);bl=clamp((bl+rb)*factor);');
 source=replace(source,'state.geometryRadius=radius;state.values=new Float32Array(state.peak.length);state.uniformStrength=0;state.perimeterStrength=0;','state.geometryRadius=radius;state.values=new Float32Array(state.peak.length);state.uniformStrength=0;state.perimeterStrength=0;state.rimHistory=null;state.rimDecayStart=null;state.rimDecayValue=null;state.rimGoal=null;');
 source=replace(source,'state.perimeterStrength=advancePerimeterStrength(oldPerimeter,perimeterTarget(target),dt);','state.iconScale=focus?.iconScale??1;\n  const rimMaximum=updateDirectionalRim(state,target,focus,now,dt);');
 source=replace(source,'if(uniform===1&&state.saturated){\n    if(state.perimeterStrength!==oldPerimeter)writeFrame(state);','if(uniform===1&&state.saturated){\n    writeFrame(state);');
 source=replace(source,'state.maximum=state.uniformStrength;','state.maximum=Math.max(state.uniformStrength,rimMaximum);');
 source=replace(source,'state.maximum=max;state.saturated=uniform===1;','state.maximum=Math.max(max,rimMaximum);state.saturated=uniform===1;');
 source=replace(source,'writeFrame(state);return max>0;','writeFrame(state);return state.maximum>0;');
 source=replace(source,'state.canvas.width=state.canvas.height=1;state.presentation=null;state.presentationUniform=null;','state.canvas.width=state.canvas.height=1;state.presentation=null;state.presentationUniform=null;state.iconPresentation=null;');
 source=replace(source,'state.presentation=null;state.presentationUniform=null;}}','state.presentation=null;state.presentationUniform=null;state.iconPresentation=null;}}');
 // Studio's live worker audit must describe the same accepted backing
 // store as the canvas. The separately authorized apex asset stays exact.
 if(synchronizeAudit){
  source=replace(source,'  if(m.kind==="ready"||m.kind==="frame"||m.kind==="audit"){\n    if(m.size!==state.size){\n      state.size=m.size;state.values=null;state.peak=null;\n    }','  if(m.kind==="ready"||m.kind==="frame"||m.kind==="audit"){\n    // Reject stale backing extents before publishing their audit.\n    if(m.kind!=="ready"&&m.size!==state.desiredSize){\n      pendingResizes.set(state.id,state);queueFlush();return;\n    }\n    if(m.size!==state.size){\n      state.size=m.size;state.values=null;state.peak=null;state.rendered=null;\n    }');
  source=replace(source,'      if(pixels&&state.maximum){message.pixels=frame.pixels;transfers.push(message.pixels.buffer);}','      if((pixels||state.audit)&&state.maximum){message.pixels=frame.pixels;transfers.push(message.pixels.buffer);}');
  source=replace(source,'    if(pixels&&!state.maximum){message.clear=true;','    if((pixels||state.audit)&&!state.maximum){message.clear=true;');
  source=replace(source,'            if(resized&&state.maximum)send("frame",state,true,true,{from,to:state.size,previousMaximum,maximum:state.maximum,mesh:state.meshAudit});','            if(resized||state.audit)send("frame",state,true,true,resized?{from,to:state.size,previousMaximum,maximum:state.maximum,mesh:state.meshAudit}:null);');
 }
 return source;
}
export function studioIconGlow(source){
 // The fixed 1080px lattice has 86.36px squares and 13px gutters.
 // The side-normal reach terminates one quarter of the way into its neighbor.
 source=replace(source,'export const ICON_GLOW_REACH=2.25;','export const ICON_GLOW_REACH=1.5+2*13/(950/11);');
 source=replace(source,'export const ICON_GLOW_CORE=.60;','export const ICON_GLOW_CORE=.80;');

 source=replace(source,'if(best)iconRect=best.img.getBoundingClientRect();',`if(best)iconRect=best.img.getBoundingClientRect();
    const core=Boolean(best&&glowCoreDistance(x,y,tileRect,tileRadius)<=0);`);
 source=replace(source,'const next=glowFocusGeometry(x,y,rect,ir);','const next=glowFocusGeometry(x,y,rect,ir);next.core=entry===best&&core?1:0;');
 source=replace(source,'for(const key of Object.keys(next))state.focus[key]+=(next[key]-state.focus[key])*amount;','for(const key of Object.keys(next))state.focus[key]=key==="core"?next[key]:state.focus[key]+(next[key]-state.focus[key])*amount;');
 return source;
}
