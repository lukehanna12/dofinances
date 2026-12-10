// Route-local link policy for the four persistent Studio surfaces.
// Keep proof/renderer query flags when crossing a document boundary; never
// carry detached-editor state into ordinary Studio navigation.
export function studioRouteURL(href,current){
 const base=new URL(current),target=new URL(href,base);
 if(target.origin!==base.origin)return target;
 for(const [key,value] of base.searchParams){
  if(key==="mosaic-popout"||!(/^(?:webgpu-|glass-)/.test(key)||key==="release"||key==="mosaic-stream"))continue;
  if(!target.searchParams.has(key))target.searchParams.append(key,value);
 }
 return target;
}
export function isStudioShellRoute(path){return ["/landing-page","/canvas","/project-template","/themes"].includes(path.replace(/\/+$/,""));}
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

// A pending intent is replaced, not replayed. A history traversal supersedes
// earlier queued clicks just as a newer click supersedes an older traversal.
export function createStudioNavigationQueue(){
 let pending=null;
 return {put(target,push){pending={target,push};},take(){const next=pending;pending=null;return next;}};
}
