import test from "node:test";
import assert from "node:assert/strict";
import {createMosaicArrangement,OCCUPANCY,ICON_FRACTION,STREAM_SEED} from "../sites/_apex/assets/home-dashboard/dashboard-mosaic-stream.js";
import {PROJECT_SHOWCASE,sortHomeProjectShowcase,publicProjectIconSource} from "../sites/_apex/assets/public-projects-catalog.js";
test("Actual catalog: independent occupancy, overlapping icon dispersion and distance across eight seeds",()=>{
 const ids=sortHomeProjectShowcase(PROJECT_SHOWCASE).filter(p=>publicProjectIconSource(p.slug)).map(p=>p.slug);
 assert.equal(ids.length,15);
 const N=144,area=N*N,seeds=[0,1,2,3,STREAM_SEED,0xabcdef01,0xffffffff,0x13579bdf],moments=new Map([3,5,7,11].map(n=>[n,{error:0,independent:0,count:0}]));
 let cells=0,occupied=0,icons=0,pairs=0,rowVariance=0,rows=0,neighbors=0,both=0;
 const frequency=new Map(ids.map(id=>[id,0]));
 for(const seed of seeds){
  const a=createMosaicArrangement(ids,{seed}),grid=Array.from({length:N},(_,r)=>Array.from({length:N},(_,c)=>a.cell(r-N/2,c-N/2)));
  let k=0,m=0;
  for(let r=0;r<N;r++){
   const rowCount=grid[r].filter(Boolean).length;k+=rowCount;rowVariance+=(rowCount-N*OCCUPANCY)**2;rows++;
   for(let c=0;c<N;c++){
    const q=grid[r][c];
    for(const [dy,dx] of [[0,1],[1,0],[1,1]])if(r+dy<N&&c+dx<N){neighbors++;if(q&&grid[r+dy][c+dx])both++;}
    if(!q?.icon)continue;m++;frequency.set(q.icon,frequency.get(q.icon)+1);
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){if(!dx&&!dy)continue;const other=grid[r+dy]?.[c+dx];if(other?.icon){pairs++;assert.notEqual(other.icon,q.icon);}}
   }
  }
  assert.ok(Math.abs(k/area-OCCUPANCY)<.012);assert.ok(Math.abs(m/k-ICON_FRACTION)<.009);
  cells+=area;occupied+=k;icons+=m;
  const integral=pred=>{const out=new Int32Array((N+1)**2),stride=N+1;for(let r=0;r<N;r++)for(let c=0;c<N;c++){const i=(r+1)*stride+c+1;out[i]=Number(pred(grid[r][c]))+out[i-1]+out[i-stride]-out[i-stride-1];}return (r,c,n)=>out[(r+n)*stride+c+n]-out[r*stride+c+n]-out[(r+n)*stride+c]+out[r*stride+c];};
  const squareCount=integral(Boolean),iconCount=integral(q=>Boolean(q?.icon));
  for(const [n,v] of moments)for(let r=0;r<=N-n;r++)for(let c=0;c<=N-n;c++){const k=squareCount(r,c,n),i=iconCount(r,c,n);v.error+=(i-k*ICON_FRACTION)**2;v.independent+=k*ICON_FRACTION*(1-ICON_FRACTION);v.count++;}
 }
 const varianceRatio=rowVariance/(rows*N*OCCUPANCY*(1-OCCUPANCY)),adjacentRate=both/neighbors;
 assert.ok(varianceRatio>.75&&varianceRatio<1.25);assert.ok(Math.abs(adjacentRate-OCCUPANCY**2)<.006);
 const dispersion=Object.fromEntries([...moments].map(([n,v])=>[n,{windows:v.count,ratio:v.error/v.independent}]));
 for(const d of Object.values(dispersion))assert.ok(d.ratio<.6);
 for(const n of frequency.values())assert.ok(Math.abs(n/icons-1/ids.length)<.005);
 assert.ok(pairs>100000);
 console.log(JSON.stringify({seeds:seeds.length,cells,squareRate:occupied/cells,iconRate:icons/occupied,varianceRatio,adjacentRate,prohibitedOffsetPairs:pairs,dispersion}));
});
