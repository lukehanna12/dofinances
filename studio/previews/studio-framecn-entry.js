// The FrameCN bundle is loaded only on Project Template, never on Themes or Home.
import {mountStudioProjectTemplate as mountShared} from "./public-projects-entry.js";
import {mountFrameCNProject} from "./framecn/entry.js";
import {mountTemplateSearch} from "./project-template-search.js";
export function mountStudioProjectTemplate(host,options){
  const mounted=mountShared(host,{...options,mountBody:mountFrameCNProject});
  const search=mountTemplateSearch(host);
  return {...mounted,exit(){search.dispose();return mounted.exit();},unmount(){search.dispose();return mounted.unmount();}};
}
