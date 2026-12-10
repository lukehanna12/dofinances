// Browser-authored arrangement policy. No DOM, GPU, wall clock, random
// state or native-glass dependency. Signed world coordinates are identities;
// a viewport merely chooses which of those coordinates to materialize.
export const SQUARE_SIZE=(1080-10*13)/11;
export const SQUARE_GAP=13;
export const MOBILE_EDGE_GAP_FRACTION=.75;
export const TRACK_PITCH=SQUARE_SIZE+SQUARE_GAP;
export const OCCUPANCY=.70;
export const ICON_FRACTION=1/3;
export const BLOCK_SIZE=3;
export const STREAM_SEED=0xd0f1a6ce;
export const ROWS=7;
const U32=0x100000000;
const mod=(x,n)=>((x%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const finitePositive=x=>Number.isFinite(x)&&x>0;
const integer=x=>Number.isSafeInteger(x);
function mix32(x){
  x^=x>>>16;x=Math.imul(x,0x7feb352d);
  x^=x>>>15;x=Math.imul(x,0x846ca68b);
  return (x^(x>>>16))>>>0;
}
// Counter-based hashing: occupancy, quota, ranking and icon identity
// have separate domains. No trigonometry, entropy call, stream warmup,
// preceding-row traversal or global mutable PRNG state.
export function mosaicHash(row,col,domain=0,seed=STREAM_SEED){
  if(!integer(row)||!integer(col)||!integer(domain)||!integer(seed))throw new TypeError("Integer mosaic identity required");
  return mix32((seed>>>0)^
    mix32((row>>>0)^Math.imul(Math.floor(row/U32),0x9e3779b1))^
    mix32((col>>>0)^Math.imul(Math.floor(col/U32),0x85ebca77)^0x6d2b79f5)^
    Math.imul(domain,0x9e3779b9));
}
export function occupied(row,col,seed=STREAM_SEED){
  return mosaicHash(row,col,1,seed)<Math.floor(OCCUPANCY*U32);
}
// Device classification is not a media query. iPadOS desktop UA is the
// sole desktop-platform exception, identified by multitouch. Reject TV
// and console identifiers before Android, and ignore viewport dimensions
// and CDP touch-emulation flags on other desktop platforms.
export function mobileDevice({userAgent="",platform="",maxTouchPoints=0,userAgentData=null}={}){
  const ua=String(userAgent),p=String(platform),ch=String(userAgentData?.platform||"");
  if(/smart[- ]?tv|smarttv|hbbtv|appletv|google tv|android tv|tizen|webos|web0s|\baft[a-z0-9]*\b|playstation|xbox|nintendo|\bbravia\b|\bshield android tv\b/i.test(ua))return false;
  // Chromium's explicit desktop platform is stronger evidence than a
  // touch-capability override. Safari on iPadOS has no such client hint.
  if(/^(?:macos|windows|linux|chrome os)$/i.test(ch))return false;
  if(/\b(?:iphone|ipad|ipod|android)\b/i.test(ua)||/^(?:android|ios|ipados)$/i.test(ch))return true;
  return /macintosh|macintel|macppc/i.test(ua+" "+p)&&maxTouchPoints>1;
}
function columnRange(width,pitch,square,offset,guard){
  const half=width/2+guard;
  // Strict overlap with the square's complete footprint; the gutter
  // between consecutive tracks creates no live instance.
  // Suppress floating-point dust at an exact square edge. This is many
  // orders smaller than a physical pixel, and symmetric at either edge.
  const eps=1e-9;
  const lo=Math.floor((-half-square/2+eps)/pitch-offset)+1;
  const hi=Math.ceil((half+square/2-eps)/pitch-offset)-1;
  return {first:lo,last:hi,count:Math.max(0,hi-lo+1)};
}
export function trackLayout(width,{mobile=false,opticalGuard=0}={}){
  if(!finitePositive(width)||!Number.isFinite(opticalGuard)||opticalGuard<0)throw new RangeError("Invalid viewport or guard");
  const half=width/2;
  let scale=1,snapped=false,edgeCut=null;
  // Mobile centers are at +/- half a pitch. Retain the original
  // inner/outer 10% trigger measured against the unscaled lattice.
  // After snapping, each edge includes 75% of the scaled gutter
  // beyond the outermost full square, instead of half the gutter.
  // When already in a gap no resizing is necessary.
  if(mobile){
    const n=Math.round(half/TRACK_PITCH);
    if(n>=1){
      const delta=half-n*TRACK_PITCH,edge=Math.abs(delta)-SQUARE_GAP/2;
      const candidate=half/(n*TRACK_PITCH+(MOBILE_EDGE_GAP_FRACTION-.5)*SQUARE_GAP);
      if(edge>1e-9&&edge<=SQUARE_SIZE*.1+1e-9&&candidate>=.9&&candidate<=1.1){
        scale=candidate;snapped=true;edgeCut=delta>0?"inner":"outer";
      }
    }
  }
  const square=SQUARE_SIZE*scale,gap=SQUARE_GAP*scale,pitch=TRACK_PITCH*scale,offset=mobile?.5:0;
  const visible=columnRange(width,pitch,square,offset,0);
  const contributing=columnRange(width,pitch,square,offset,opticalGuard);
  return Object.freeze({width,mobile,scale,snapped,edgeCut,square,gap,pitch,offset,
    visible:Object.freeze(visible),contributing:Object.freeze(contributing),
    centerX:col=>width/2+(col+offset)*pitch});
}
function shuffle(values,seed){
  const out=[...values];
  for(let i=out.length-1;i>0;i--){
    const j=mosaicHash(i,0,7,seed)%(i+1);
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
function chooseBySeparation(candidates,count){
  const chosen=[];
  // A hash-prioritized first point; later points maximize the distance
  // to the nearest selected point, with a keyed random tie-break.
  // Only nine candidate cells, so the bounded solve is inexpensive.
  while(chosen.length<count){
    let best=-1,bestDistance=-1,bestHash=-1;
    for(let i=0;i<candidates.length;i++){
      const q=candidates[i];if(q.selected)continue;
      let distance=Infinity;
      for(const p of chosen)distance=Math.min(distance,(p.row-q.row)**2+(p.col-q.col)**2);
      if(distance>bestDistance||distance===bestDistance&&q.rank>bestHash){
        best=i;bestDistance=distance;bestHash=q.rank;
      }
    }
    const q=candidates[best];q.selected=true;chosen.push(q);
  }
  return chosen;
}
export function createMosaicArrangement(iconIds,{seed=STREAM_SEED,maxCachedBlocks=128}={}){
  if(!Array.isArray(iconIds)||iconIds.length<12||new Set(iconIds).size!==iconIds.length||
      iconIds.some(id=>typeof id!=="string"||!id)||!integer(seed)||!integer(maxCachedBlocks)||maxCachedBlocks<0)
    throw new RangeError("At least twelve unique icon identities and a finite cache bound required");
  // Five classes when the current 15-icon catalog is available. Adjacent
  // blocks (including diagonals) always have different classes. Each
  // block contains at most three icons, and each class owns >=3 IDs.
  const groupCount=iconIds.length>=15?5:4;
  const shuffled=shuffle([...iconIds].sort(),seed),groups=Array.from({length:groupCount},()=>[]);
  shuffled.forEach((id,i)=>groups[i%groupCount].push(id));
  const cache=new Map(),rawCache=new Map(),rawLimit=maxCachedBlocks?Math.max(32,maxCachedBlocks*2):0;
  let evaluations=0,hits=0,rawEvaluations=0,rawHits=0;
  // Keyed sign changes on independent axis walks. Every axial step is
  // ±1 or ±2 mod five, including across chunk boundaries. Hence adjacent
  // blocks (including diagonals) have disjoint palettes.
  function groupFor(br,bc){
    if(groupCount===4)return 2*mod(br,2)+mod(bc,2);
    const walk=(k,step,domain)=>mod(k,5)*step*(mosaicHash(Math.floor(k/5),0,domain,seed)&1?1:-1);
    return mod(walk(br,2,20)+walk(bc,1,21),5);
  }
  function rawBlock(br,bc){
    const key=br+":"+bc;
    if(rawCache.has(key)){const b=rawCache.get(key);rawCache.delete(key);rawCache.set(key,b);rawHits++;return b;}
    rawEvaluations++;
    const candidates=[],cells=Array(9).fill(null);
    for(let r=0;r<3;r++)for(let c=0;c<3;c++){
      const row=br*3+r,col=bc*3+c;
      if(occupied(row,col,seed)){
        const q={row,col,index:r*3+c,rank:mosaicHash(row,col,3,seed),selected:false};
        candidates.push(q);cells[q.index]=Object.freeze({row,col,icon:null});
      }
    }
    // Stochastic rounding of k/3 is unbiased, and the quota error in
    // every 3x3 block is strictly less than one. The quota hash is
    // independent of occupancy, unlike globally selecting every third
    // occupied cell in scan order (which visibly aligns the icons).
    const k=candidates.length,quota=Math.floor(k/3)+(mosaicHash(br,bc,2,seed)/U32<(k%3)/3?1:0);
    const chosen=chooseBySeparation(candidates,quota);
    // Four parity classes or a five-color oblique lattice. The closest
    // distinct blocks sharing any icon class are separated by at least
    // one entire block along an axis: min Chebyshev distance = 4 cells.
    const group=groupFor(br,bc);
    const palette=shuffle(groups[group],mosaicHash(br,bc,4,seed));
    chosen.forEach((q,i)=>cells[q.index]=Object.freeze({row:q.row,col:q.col,icon:palette[i]}));
    const value={cells:Object.freeze(cells),group,palette,chosen};
    if(rawLimit){rawCache.set(key,value);if(rawCache.size>rawLimit)rawCache.delete(rawCache.keys().next().value);}
    return value;
  }
  function makeBlock(br,bc){
    evaluations++;
    const base=rawBlock(br,bc);
    // Keep even checkerboard blocks fixed. Each odd block can independently
    // optimize up to six identity permutations against nearby fixed blocks.
    // No recursive dependency or traversal-order-dependent assignment.
    if(iconIds.length!==15||mod(br+bc,2)===0||!base.chosen.length)return base.cells;
    const nearby=[];
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
      if(mod(dx+dy,2)!==1||groupFor(br+dy,bc+dx)!==base.group)continue;
      for(const q of rawBlock(br+dy,bc+dx).cells)if(q?.icon)nearby.push(q);
    }
    const p=base.palette;
    const permutations=[[p[0],p[1],p[2]],[p[0],p[2],p[1]],[p[1],p[0],p[2]],[p[1],p[2],p[0]],[p[2],p[0],p[1]],[p[2],p[1],p[0]]];
    let best=permutations[0],bestScore=-1;
    for(const perm of permutations){
      let minimum=144,total=0;
      base.chosen.forEach((q,i)=>{
        let d=144;
        for(const other of nearby)if(other.icon===perm[i])d=Math.min(d,(other.row-q.row)**2+(other.col-q.col)**2);
        minimum=Math.min(minimum,d);total+=d;
      });
      const score=minimum*1000+total;
      if(score>bestScore){best=perm;bestScore=score;}
    }
    const cells=[...base.cells];
    base.chosen.forEach((q,i)=>cells[q.index]=Object.freeze({row:q.row,col:q.col,icon:best[i]}));
    return Object.freeze(cells);
  }
  function block(br,bc){
    if(!integer(br)||!integer(bc)||!integer(br*3+2)||!integer(bc*3+2))throw new RangeError("Invalid block coordinate");
    const key=br+":"+bc;
    if(cache.has(key)){
      const b=cache.get(key);cache.delete(key);cache.set(key,b);hits++;return b;
    }
    const b=makeBlock(br,bc);
    if(maxCachedBlocks){cache.set(key,b);if(cache.size>maxCachedBlocks)cache.delete(cache.keys().next().value);}
    return b;
  }
  function cell(row,col){
    if(!integer(row)||!integer(col))throw new RangeError("Invalid cell coordinate");
    return block(Math.floor(row/3),Math.floor(col/3))[mod(row,3)*3+mod(col,3)];
  }
  // Warm descriptors contain only data. Calling this is optional:
  // neither generation nor rendering waits for an earlier row or cache.
  function warmRow(row,first,last){
    if(!integer(row)||!integer(first)||!integer(last))throw new RangeError("Invalid row range");
    const out=[];
    for(let col=first;col<=last;col++){const q=cell(row,col);if(q)out.push(q);}
    return out;
  }
  return Object.freeze({cell,block,warmRow,stats:()=>({cachedBlocks:cache.size,rawCachedBlocks:rawCache.size,rawEvaluations,rawHits,evaluations,hits,groupCount,iconCount:iconIds.length})});
}
export function rowIdentity(slot,phase){
  if(!integer(slot)||slot<0||slot>=ROWS||!Number.isFinite(phase)||phase<0)throw new RangeError("Invalid track phase");
  // At the exact wrap the old row and its successor both have zero
  // track opacity; choose the incoming logical row, never recycle a
  // partially visible row or reuse a previous icon's identity.
  return slot+ROWS*Math.floor((phase+6-slot)/ROWS);
}
export function streamFadeCount(layout){
  return Math.round(Math.max(layout.mobile?12:11,2*Math.max(Math.abs(layout.visible.first+layout.offset),Math.abs(layout.visible.last+layout.offset))+1));
}
export function streamFadeColumn(layout,col,count=streamFadeCount(layout)){
  return clamp(Math.round(col+layout.offset+(count-1)/2),0,count-1);
}
export function streamSideOpacity(slot,col,count){
  const arch=Math.max(0,1-((slot-2.5)/3.5)**2);
  const support=2+.35*(1-2*arch);
  return .82+.18*smooth(Math.min(col,count-1-col)/support);
}
export function streamOpacity(slot,col,count){
  if(!Number.isFinite(slot)||!integer(col)||!integer(count)||count<1||col<0||col>=count)throw new RangeError("Invalid track position");
  const x=count===1?0:2*col/(count-1)-1;
  const bend=.8*(1-x*x);
  const shaped=d=>{const t=clamp(d/2,0,1);return smooth(t+bend*t*(1-t));};
  return shaped(slot+1)*shaped(6-slot)*streamSideOpacity(slot,col,count);
}
// A bounded descriptor window: no DOM nodes, meshes, GPU instances,
// timers or preceding-history allocation for invisible tracks. The
// optical guard is deliberately caller-supplied in real CSS pixels.
export function planMosaicFrame(arrangement,layout,height,phase,{verticalGuard=0}={}){
  if(!finitePositive(height)||!Number.isFinite(phase)||phase<0||!Number.isFinite(verticalGuard)||verticalGuard<0)throw new RangeError("Invalid frame");
  const {first,last}=layout.contributing;
  const descriptors=[];
  // Preserve the original authored fade domain on narrower windows;
  // expand it symmetrically for wide viewports, never count warm tracks.
  const fadeCount=streamFadeCount(layout);
  for(let poolRow=0;poolRow<ROWS;poolRow++){
    const row=rowIdentity(poolRow,phase),slot=row-phase;
    const y=height/2+(slot-2.5)*layout.pitch-layout.square/2;
    if(y+layout.square+verticalGuard<=0||y-verticalGuard>=height)continue;
    for(let col=first;col<=last;col++){
      const alpha=streamOpacity(slot,streamFadeColumn(layout,col,fadeCount),fadeCount);
      if(alpha<=0)continue;
      const cell=arrangement.cell(row,col);if(!cell)continue;
      const x=layout.centerX(col)-layout.square/2;
      descriptors.push({row,col,poolRow,icon:cell.icon,x,y,size:layout.square,alpha});
    }
  }
  const nextRow=Math.floor(phase+6)+1;
  return {visible:descriptors,warm:{row:nextRow,cells:arrangement.warmRow(nextRow,first,last)}};
}

// Presentation-neutral window manager. Stable keys are the resource-pool
// binding contract. Reconciliation happens only when identities enter or
// leave the contributing footprint; position/opacity alone never require
// a new icon, mesh, DOM node, GPU instance, or random-number evaluation.
export function createMosaicWindow(arrangement){
  if(!arrangement?.cell||!arrangement?.warmRow)throw new TypeError("Mosaic arrangement required");
  let previous=new Map(),rowCache=new Map(),warm=null,descriptorBuilds=0;
  let membershipKey=null,membership=null,membershipBuilds=0;
  function update(layout,height,phase,{verticalGuard=0}={}){
    if(!finitePositive(height)||!Number.isFinite(phase)||phase<0||!Number.isFinite(verticalGuard)||verticalGuard<0)
      throw new RangeError("Invalid mosaic window");
    const {first,last}=layout.contributing;
    const fadeCount=streamFadeCount(layout),nextRow=Math.floor(phase+6)+1;
    const keepRows=new Map(),visible=[],next=new Map(),added=[],retained=[];
    function descriptors(row){
      const key=row+":"+first+":"+last;
      if(keepRows.has(key))return keepRows.get(key);
      let cells=rowCache.get(key);
      if(!cells){cells=arrangement.warmRow(row,first,last);descriptorBuilds++;}
      keepRows.set(key,cells);
      return cells;
    }
    for(let poolRow=0;poolRow<ROWS;poolRow++){
      const row=rowIdentity(poolRow,phase),slot=row-phase;
      const y=height/2+(slot-2.5)*layout.pitch-layout.square/2;
      if(y+layout.square+verticalGuard<=0||y-verticalGuard>=height||slot<=-1||slot>=6)continue;
      for(const cell of descriptors(row)){
        const {col,icon}=cell;
        const alpha=streamOpacity(slot,streamFadeColumn(layout,col,fadeCount),fadeCount);
        if(alpha<=0)continue;
        const key=row+":"+col;
        const q={key,row,col,poolRow,icon,x:layout.centerX(col)-layout.square/2,y,size:layout.square,alpha};
        visible.push(q);next.set(key,q);
        (previous.has(key)?retained:added).push(q);
      }
    }
    // The next row's immutable identities are computed once. Consumers
    // may prefetch by unique icon identity, but must not attach a visible
    // surface or schedule per-frame optical work for these descriptors.
    const warmKey=nextRow+":"+first+":"+last;
    const warmCells=descriptors(nextRow),warmChanged=warm?.key!==warmKey;
    warm={key:warmKey,row:nextRow,cells:warmCells};
    const retired=[];
    for(const [key,q] of previous)if(!next.has(key))retired.push(q);
    previous=next;rowCache=keepRows;
    return {visible,added,retained,retired,warm:{...warm,changed:warmChanged}};
  }
  // Membership is discrete; positions and opacity remain analytic in paintTrack.
  function updateMembership(layout,height,phase,{verticalGuard=0}={}){
    if(!finitePositive(height)||!Number.isFinite(phase)||phase<0||!Number.isFinite(verticalGuard)||verticalGuard<0)
      throw new RangeError("Invalid mosaic membership");
    const rows=[];
    for(let poolRow=0;poolRow<ROWS;poolRow++){
      const row=rowIdentity(poolRow,phase),slot=row-phase;
      const y=height/2+(slot-2.5)*layout.pitch-layout.square/2;
      if(y+layout.square+verticalGuard>0&&y-verticalGuard<height&&slot>-1&&slot<6)rows.push(row);
    }
    const key=[layout.width,layout.mobile,height,verticalGuard,layout.contributing.first,layout.contributing.last,Math.floor(phase+6)+1,...rows].join(":");
    if(key===membershipKey)return membership;
    const frame=update(layout,height,phase,{verticalGuard});
    membershipKey=key;membershipBuilds++;
    membership=Object.freeze({visible:Object.freeze(frame.visible.map(({key,row,col,poolRow,icon})=>Object.freeze({key,row,col,poolRow,icon}))),warm:frame.warm});
    return membership;
  }
  function invalidateMembership(){membershipKey=null;membership=null;}
  return Object.freeze({update,updateMembership,invalidateMembership,stats:()=>({active:previous.size,cachedRows:rowCache.size,descriptorBuilds,membershipBuilds})});
}
