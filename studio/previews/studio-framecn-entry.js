// The FrameCN bundle is loaded only on Project Template, never on Themes or Home.
import {mountStudioProjectTemplate as mountShared} from "./public-projects-entry.js";
import {mountFrameCNProject} from "./framecn/entry.js";
import {mountTemplateSearch} from "./project-template-search.js";
import {mountTemplateTopbarFallback} from "./project-template-topbar-fallback.js";
export function mountStudioProjectTemplate(host,options){
  const mounted=mountShared(host,{...options,mountBody:mountFrameCNProject});
  const search=mountTemplateSearch(host),fallback=mountTemplateTopbarFallback(host);
  return {...mounted,exit(){search.dispose();fallback.dispose();return mounted.exit();},unmount(){search.dispose();fallback.dispose();return mounted.unmount();}};
}
