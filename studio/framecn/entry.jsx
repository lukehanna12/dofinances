import * as React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import css from "./styles/studio.css?inline";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import mono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import {projectSections as components} from "./components/project-detail-body";
let fontsInstalled=false;
function installFonts(){
  if(fontsInstalled)return;fontsInstalled=true;
  document.fonts.add(new FontFace("Geist Variable",'url("'+geist+'")',{weight:"100 900",display:"swap"}));
  document.fonts.add(new FontFace("Geist Mono Variable",'url("'+mono+'")',{weight:"100 900",display:"swap"}));
}
export function mountFrameCNProject(details){
  installFonts();
  const sections=[...details.querySelectorAll(".project-detail-section")];
  if(sections.length!==components.length)throw Error("FrameCN project section contract changed");
  const roots=[];
  details.dataset.framecnProject="fd22510b6a2e889145061e3c45ce118c0304bbb9";
  for(const [index,section] of sections.entries()){
    const heading=section.querySelector(".project-detail-section-title");heading.hidden=true;
    for(const node of [...section.children])if(node!==heading)node.remove();
    const host=document.createElement("div");host.dataset.framecnSection=String(index);section.append(host);
    const shadow=host.attachShadow({mode:"open"});
    const style=document.createElement("style");style.textContent=css;shadow.append(style);
    const mount=document.createElement("div");mount.className="framecn-studio dark dofinances-neutral";shadow.append(mount);
    const root=createRoot(mount);roots.push(root);
    const Component=components[index];flushSync(()=>root.render(<Component/>));
  }
  return ()=>{for(const root of roots)root.unmount();};
}
