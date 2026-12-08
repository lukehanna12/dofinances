// Route-local link policy. Canvas currently owns a different document shell.
// Keep proof/renderer query flags when crossing a document boundary; never
// carry detached-editor state into ordinary Studio navigation.
export function studioRouteURL(href,current){
 const base=new URL(current),target=new URL(href,base);
 if(target.origin!==base.origin)return target;
 for(const [key,value] of base.searchParams){
  if(key==="mosaic-popout"||!(/^(?:webgpu-|glass-)/.test(key)||key==="release"))continue;
  if(!target.searchParams.has(key))target.searchParams.append(key,value);
 }
 return target;
}
export function isStudioShellRoute(path){return ["/landing-page","/project-template","/themes"].includes(path.replace(/\/+$/,""));}
export function installStudioNavigation(sidebar,go){
 if(!sidebar)return;
 sidebar.addEventListener("click",event=>{
  const link=event.target.closest("a[href]");
  if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==="_blank")return;
  const target=studioRouteURL(link.href,location.href);
  if(target.origin!==location.origin)return;
  if(go(target)){event.preventDefault();return;}
  if(target.href!==link.href){event.preventDefault();location.assign(target.href);}
 });
}
