// The FrameCN bundle is loaded only on Project Template, never on Themes or Home.
import {mountStudioProjectTemplate as mountShared} from "./public-projects-entry.js";
import {mountFrameCNProject} from "./framecn/entry.js";
import {mountTemplateSearch} from "./project-template-search.js";
import {mountTemplateLayoutEditor} from "./project-template-layout-editor.js";
export function mountStudioProjectTemplate(host,options){
  const mounted=mountShared(host,{...options,mountBody:mountFrameCNProject});
  const search=mountTemplateSearch(host);
  const root=host.querySelector('[data-project-detail="project-template"]'),original=document.querySelector("body > .workspace-footer");
  const watermark=document.createElement("footer");watermark.className="studio-template-watermark";watermark.setAttribute("aria-label","Copyright");watermark.textContent=original?.textContent.trim()||"© "+new Date().getFullYear()+" DoFinances";root?.append(watermark);
  const editor=mountTemplateLayoutEditor(host);
  return {...mounted,exit(){editor.dispose();search.dispose();return mounted.exit();},unmount(){editor.dispose();search.dispose();return mounted.unmount();}};
}
