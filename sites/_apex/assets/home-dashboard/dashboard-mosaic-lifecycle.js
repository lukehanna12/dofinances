// Live DOM membership adapter for the renderer-independent stream. The
// qualified dynamic arrangement is the default; ?mosaic-stream=0 is rollback.
import {createMosaicArrangement,createMosaicWindow,trackLayout,mobileDevice,SQUARE_SIZE} from "./dashboard-mosaic-stream.js";
import {PROJECT_SHOWCASE,sortHomeProjectShowcase,publicProjectIconSource} from "../public-projects-catalog.js";
import {actualSceneViewport} from "./dashboard-renderer-layout.js";
import {registerGlassSilhouette} from "./dashboard-glass-silhouette.js";
import {preloadVectorCoverage} from "./dashboard-glass-vector-coverage.js";

const projects=sortHomeProjectShowcase(PROJECT_SHOWCASE).filter(p=>publicProjectIconSource(p.slug));
const iconIds=projects.map(p=>p.slug);
const images=new Map(),pools=new WeakMap();
// The original optical attachment extends 15% beyond either square edge.
// Include the maximum dismissal expansion and a conservative 2 CSS px
// raster fringe, even on fractional-density underlay attachments.
// Full emission attachment is 1.3 square widths, transformed by the
// maximum 1.085 dismissal bloom; include drift and raster support.
export const mosaicOpticalGuard=square=>square*(1.3*1.085-1)/2+1.15+3;
export const MOSAIC_OPTICAL_GUARD=mosaicOpticalGuard(SQUARE_SIZE);
export function mosaicViewportLayout(width,mobile=false){
  const base=trackLayout(width,{mobile});
  // Scale the optical support with the actual square, not the viewport.
  const guard=mosaicOpticalGuard(base.square);
  return Object.freeze({...trackLayout(width,{mobile,opticalGuard:guard}),guard});
}
export function streamingMosaicEnabled(search=globalThis.location?.search??""){
  return new URLSearchParams(search).get("mosaic-stream")!=="0";
}
export function createMosaicResourcePool({create,retire,attach}){
  const live=new Map();
  let created=0,retired=0,retained=0;
  return {
    reconcile(descriptors){
      const wanted=new Set(descriptors.map(d=>d.key));
      let changed=false;
      for(const [key,resource] of live)if(!wanted.has(key)){
        retire(resource);live.delete(key);retired++;changed=true;
      }
      for(const d of descriptors){
        let resource=live.get(d.key);
        if(!resource){resource=create(d);live.set(d.key,resource);created++;changed=true;}
        else retained++;
        attach(resource,d);
      }
      return {changed,resources:[...live.values()]};
    },
    dispose(){for(const resource of live.values()){retire(resource);retired++;}live.clear();},
    stats:()=>({live:live.size,created,retired,retained})
  };
}
function prepareIcon(slug){
  if(!slug)return null;
  if(images.get(slug)?.status==="failed")images.delete(slug);
  if(!images.has(slug)){
    const image=new Image();
    image.decoding="async";
    image.src=publicProjectIconSource(slug);
    // Immutable SVG data and coverage models are shared by every occurrence.
    const entry={image,status:"pending",ready:null};
    entry.ready=Promise.all([image.decode(),preloadVectorCoverage([image])]).then(([,coverage])=>{
      entry.status=coverage.every(r=>r.status==="fulfilled")?"ready":"failed";
    },()=>{entry.status="failed";});
    images.set(slug,entry);
  }
  return images.get(slug);
}
function createTile(d){
  const tile=document.createElement("div");
  tile.className="cta6-tile "+(d.icon?"cta6-tile--icon":"cta6-tile--plain");
  tile.dataset.mosaicKey=d.key;
  tile.dataset.mosaicRow=String(d.row);
  tile.dataset.mosaicPoolRow=String(d.poolRow);
  tile.dataset.mosaicColumn=String(d.col);
  // No entrance stagger when recycled: the track's zero-alpha wrap
  // already defines its continuous entrance. Only the initial population
  // uses the original global entrance clock.
  tile.style.setProperty("--cta6-delay","0s");
  tile.style.position="absolute";

  if(d.icon){
    tile.dataset.homeProjectIcon=d.icon;
    // Stable palette by project, not changing live DOM order.
    tile.dataset.mosaicIconIndex=String(iconIds.indexOf(d.icon));
    const icon=document.createElement("img");
    icon.className="cta6-icon";
    const ready=()=>{if(tile.isConnected)window.dispatchEvent(new Event("dofinances:mosaic-asset-ready"));};
    icon.addEventListener("load",ready,{once:true});
    const asset=prepareIcon(d.icon);
    icon.src=asset.image.src;
    asset.ready.then(()=>{if(asset.status==="ready")ready();});
    icon.alt="";icon.width=24;icon.height=24;icon.decoding="async";icon.draggable=false;
    registerGlassSilhouette(icon);
    icon.setAttribute("aria-hidden","true");
    tile.append(icon);
  }
  return tile;
}
function controller(root){
  const arrangement=createMosaicArrangement(iconIds),window=createMosaicWindow(arrangement);
  const mobile=mobileDevice(navigator);
  let lastLayout=null,priorKey="",latest=null,suspended=false,geometryKey="",resources=[],warmGeneration=0,lastWarmKey="";
  // Device identity is chosen once at mount; resizing and CDP mobile
  // viewport/touch emulation alone never change the centering convention.
  root.dataset.mosaicDevice=mobile?"mobile":"desktop";
  function applyLayout(width,height){
    const key=width+":"+height;
    if(lastLayout&&priorKey===key)return false;
    lastLayout=mosaicViewportLayout(width,mobile);priorKey=key;
    geometryKey=lastLayout.scale+":"+lastLayout.offset;
    root.style.height=(6*lastLayout.square+5*lastLayout.gap)+"px";
    root.style.setProperty("--public-square-size",lastLayout.square+"px");
    root.style.setProperty("--public-edge-fade-width",.75*lastLayout.square+"px");
    return true;
  }
  const pool=createMosaicResourcePool({
    create:createTile,
    retire:tile=>tile.remove(),
    attach:(tile,d)=>{
      // No DOM geometry reads or writes on normal animation frames.
      // A new tile or a changed scale/offset receives its entire geometry
      // before it is measured by the GPU renderer.
      if(tile.__mosaicGeometryKey!==geometryKey){
        const l=lastLayout;
        tile.style.left=(540+(d.col+l.offset)*l.pitch-l.square/2)+"px";
        tile.style.top=(d.poolRow*l.pitch)+"px";
        tile.style.width=l.square+"px";tile.style.height=l.square+"px";
        if(mobile){
          tile.dataset.mosaicMobileGeometry="";
          tile.style.borderRadius=17*l.scale+"px";
          tile.style.setProperty("--mosaic-square-radius",17*l.scale+"px");
        }
        tile.__mosaicGeometryKey=geometryKey;
      }
      if(tile.parentElement!==root){
        if(root.dataset.gpuStatus==="ready")tile.classList.add("cta6-tile--webgpu");
        root.append(tile);
      }
    }
  });
  let prepared=0,warmRequests=0,initialWarmKey="";
  function update(width,height,phase){
    const key=width+":"+height;
    const geometryChanged=applyLayout(width,height);
    suspended=false;
    const frame=window.updateMembership(lastLayout,height,phase,{verticalGuard:lastLayout.guard});
    let changed=false;
    if(frame!==latest||geometryChanged){
      const result=pool.reconcile(frame.visible);changed=result.changed;resources=result.resources;
      latest=frame;
    }
    const firstWarm=phase===0&&initialWarmKey!==key;
    if(firstWarm)initialWarmKey=key;
    if(frame.warm.key!==lastWarmKey||firstWarm){
      lastWarmKey=frame.warm.key;
      const generation=++warmGeneration;
      // No DOM, interaction or optical surfaces are created for this row.
      // Prefetch each unique upcoming asset once, off the frame's hot path.
      const upcoming=firstWarm?[...frame.warm.cells,...arrangement.warmRow(6,lastLayout.contributing.first,lastLayout.contributing.last)]:frame.warm.cells;
      const ids=[...new Set(upcoming.map(d=>d.icon).filter(Boolean))].filter(id=>!images.has(id)||images.get(id).status==="failed");
      if(ids.length){
        warmRequests+=ids.length;
        const run=()=>{if(suspended||generation!==warmGeneration)return;for(const id of ids)if(!images.has(id)||images.get(id).status==="failed"){prepareIcon(id);prepared++;}};
        if(typeof requestIdleCallback==="function")requestIdleCallback(run,{timeout:250});else setTimeout(run,0);
      }
    }
    const stats={...pool.stats(),...window.stats(),tracks:lastLayout.visible.count,contributingTracks:lastLayout.contributing.count,
      mobile,scale:lastLayout.scale,square:lastLayout.square,gap:lastLayout.gap,pitch:lastLayout.pitch,snapped:lastLayout.snapped,edgeCut:lastLayout.edgeCut,guard:lastLayout.guard,
      visible:frame.visible.length,warmDescriptors:frame.warm.cells.length,assetCache:images.size,prepared,warmRequests,phase};
    root.__mosaicStreamStats=stats;
    return {changed,geometryChanged,resources,layout:lastLayout,stats};
  }
  function suspend(width,height,phase){
    const changed=pool.stats().live>0;
    if(changed)pool.dispose();
    if(!suspended){warmGeneration++;window.invalidateMembership();latest=null;resources=[];lastWarmKey="";initialWarmKey="";}
    suspended=true;
    const geometryChanged=applyLayout(width,height),layout=lastLayout;
    const stats={...pool.stats(),...window.stats(),active:0,tracks:layout.visible.count,contributingTracks:layout.contributing.count,
      mobile,scale:layout.scale,square:layout.square,gap:layout.gap,pitch:layout.pitch,snapped:layout.snapped,edgeCut:layout.edgeCut,guard:layout.guard,
      visible:0,warmDescriptors:0,assetCache:images.size,prepared,warmRequests,phase,suspended:true};
    root.__mosaicStreamStats=stats;
    return {changed,geometryChanged,resources:[],layout,stats};
  }
  return {update,suspend,dispose:()=>pool.dispose(),get latest(){return latest;}};
}
export function mountStreamingMosaic(root){
  if(!root||document.body.dataset.studioCanvas==="true")return null;
  let state=pools.get(root);
  if(!state){
    root.replaceChildren();
    root.dataset.mosaicStreaming="true";
    // Keep the wordmark's original centered six-row layout carrier.
    // Tiles are now sparse absolute children, not fixed grid cells.
    state=controller(root);pools.set(root,state);
    const {height}=actualSceneViewport();
    if(document.body.dataset.publicRoute==="leaving"||document.body.dataset.studioDetailRoute||location.pathname!=="/"&&!document.body.dataset.studioPreview)
      state.suspend(innerWidth,height,0);
    else state.update(innerWidth,height,0);
  }
  return state;
}
export function updateStreamingMosaic(root,width,height,phase,{suspended=false}={}){
  if(!root?.hasAttribute("data-mosaic-streaming")||document.body.dataset.studioCanvas==="true")return null;
  const state=pools.get(root);
  return (suspended?state?.suspend(width,height,phase):state?.update(width,height,phase))??null;
}

// Studio surface switches retain the shell, not hidden optical occurrences.
// Suspend before detaching DOM or changing the active stylesheet.
export function suspendStreamingMosaic(root){
  const state=pools.get(root);
  if(!state)return false;
  state.suspend(innerWidth,actualSceneViewport().height,root.__mosaicStreamStats?.phase??0);
  return true;
}
