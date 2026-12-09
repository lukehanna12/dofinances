import * as React from "react";
import {CATALOG} from "@/lib/catalog";
// The original CatalogPreview's aspect-video, card surface, clipping and
// pointer-events contract remain. Studio supplies its own existing media
// instead of loading unrelated Editframe compositions or unavailable Pro assets.
export const CatalogPreview=({name,active=false}:{name:string;active?:boolean})=>{
  const item=CATALOG.find(item=>item.id===name);
  return <div className="pointer-events-none aspect-video overflow-hidden bg-card" aria-hidden="true">
    <div className="flex size-full items-center justify-center overflow-hidden">
      {item&&<img alt="" loading="eager" src={item.image}
        className={(item.id==="overview"?"size-full object-cover":"size-20 object-contain sm:size-24")+" transition-transform duration-300 motion-reduce:transition-none "+(active?"scale-105":"scale-100")}/>}
    </div>
  </div>;
};
