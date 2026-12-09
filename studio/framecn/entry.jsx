import * as React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import css from "./styles/studio.css?inline";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import mono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import {Hero} from "./components/landing/hero";
import {Showcase} from "./components/landing/showcase";
import {HowItWorks} from "./components/landing/how-it-works";
import {Faq} from "./components/landing/faq";
import {SectionHeading} from "./components/landing/section-heading";
import {Frame,FrameHeader,FrameContent,FrameFooter} from "./components/ui/frame";
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from "./components/ui/card";
import {CopyButton} from "./components/copy-button";
import {Badge} from "./components/ui/badge";
import {Button} from "./components/ui/button";
import Link from "./components/studio-link";
let fontsInstalled=false;
function installFonts(){
  if(fontsInstalled)return;fontsInstalled=true;
  document.fonts.add(new FontFace("Geist Variable",'url("'+geist+'")',{weight:"100 900",display:"swap"}));
  document.fonts.add(new FontFace("Geist Mono Variable",'url("'+mono+'")',{weight:"100 900",display:"swap"}));
}
const setupCommand="npm install --no-audit --no-fund";
function GettingStarted(){return <section aria-labelledby="setup-title" className="container-page pt-16 md:pt-24">
  <SectionHeading id="setup-title" title="Getting started"/>
  <div className="mx-auto mt-10 w-full max-w-3xl">
    <Frame>
      <FrameHeader><span className="flex-1">Project requirements</span><Badge variant="outline">Template</Badge></FrameHeader>
      <FrameContent className="p-6">
        <h3 className="heading-subtitle">Prepare the environment</h3>
        <p className="text-muted-foreground mt-2 text-sm leading-6">This Studio repository uses Node.js 22 or later. The command below installs its declared dependencies; replace it for your own project.</p>
        <figure data-rehype-pretty-code-figure="" className="mx-0 mt-5 flex flex-col md:mx-0">
          <figcaption data-rehype-pretty-code-title="" className="flex items-center justify-between gap-2 pr-2">
            <span className="truncate font-normal">Terminal</span>
            <CopyButton value={setupCommand} tooltip="Copy command" className="text-muted-foreground static size-7 bg-transparent opacity-70 hover:bg-muted hover:opacity-100 focus-visible:bg-muted focus-visible:opacity-100"/>
          </figcaption>
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-6"><code>{setupCommand}</code></pre>
        </figure>
      </FrameContent>
      <FrameFooter><span className="flex-1">Repository workflow</span><Button size="sm" variant="secondary" nativeButton={false} render={<Link href="#how-it-works"/>}>How it works</Button></FrameFooter>
    </Frame>
  </div>
</section>}
const performance=[
 {title:"Optical rendering",description:"Existing glass surfaces",body:"The project title and top navigation continue to use the original Studio renderer."},
 {title:"Persistent shell",description:"Navigation lifecycle",body:"The route body is independently mounted while the existing application shell is retained."},
 {title:"Qualification",description:"Build and live browser tests",body:"Use measured results from the project’s test suite. No benchmark values are claimed in this template."}
];
function Performance(){return <section aria-labelledby="performance-title" className="container-page pt-16 md:pt-24">
 <SectionHeading id="performance-title" title="Performance"/>
 <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{performance.map(item=><Card key={item.title}>
  <CardHeader><CardTitle>{item.title}</CardTitle><CardDescription>{item.description}</CardDescription></CardHeader>
  <CardContent className="text-muted-foreground text-sm leading-6">{item.body}</CardContent>
 </Card>)}</div>
</section>}
const components=[Hero,Showcase,HowItWorks,GettingStarted,Performance,Faq];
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
    const mount=document.createElement("div");mount.className="framecn-studio dark";shadow.append(mount);
    const root=createRoot(mount);roots.push(root);
    const Component=components[index];flushSync(()=>root.render(<Component/>));
  }
  return ()=>{for(const root of roots)root.unmount();};
}
