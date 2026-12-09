// The FrameCN bundle is loaded only on Project Template, never on Themes or Home.
import {mountStudioProjectTemplate as mountShared} from "./public-projects-entry.js";
import {mountFrameCNProject} from "./framecn/entry.js";
export function mountStudioProjectTemplate(host,options){
  return mountShared(host,{...options,mountBody:mountFrameCNProject});
}
