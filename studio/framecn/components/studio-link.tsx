import * as React from "react";
export default function Link({href,scroll:_scroll,children,onClick,...props}:React.ComponentProps<"a">&{scroll?:boolean}){
  return <a {...props} href={href} onClick={event=>{
    onClick?.(event);
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!href?.startsWith("#"))return;
    const control=document.querySelector<HTMLButtonElement>('.public-project-detail[data-project-detail="project-template"] .project-detail-nav-button[aria-controls="project-section-'+href.slice(1)+'"]');
    if(control){event.preventDefault();control.click();}
  }}>{children}</a>;
}
