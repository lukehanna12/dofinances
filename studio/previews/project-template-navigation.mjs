// Studio-only Project Template policy. The shared topbar source remains
// byte-identical to the authorized Apex promotion input. The packaging
// boundary, not unreachable runtime branches, determines origin ownership.
function once(source,anchor,replacement){
 if(source.split(anchor).length!==2)throw Error("Studio template topbar source contract changed: "+anchor);
 return source.replace(anchor,replacement);
}
export function prepareStudioTemplateNavigation(source){
 const layout="    links.append(...labels);panel.replaceChildren();\n    bar.dataset.customOverflow=\"none\";";
 const observer="  observer.observe(inner);observer.observe(links);";
 source=once(source,layout,"    // Project Template deliberately has three links at every width, never\n    // an overflow menu. Retain the original nodes for the other routes.\n    if(document.body.dataset.studioDetailRoute===\"project-template\"){\n      const templateLabels=labels.filter(el=>[\"Home\",\"About\",\"Contact\"].includes(el.textContent.trim()));\n      links.replaceChildren(...templateLabels);panel.replaceChildren();\n      bar.dataset.customOverflow=\"none\";close();\n      lastGeometry=geometry();\n      if((labels.includes(focused)&&!templateLabels.includes(focused))||focused===menu)templateLabels[0]?.focus({preventScroll:true});\n      else if(templateLabels.includes(focused))focused.focus({preventScroll:true});\n      return;\n    }\n"+layout);
 return once(source,observer,observer+"\n  new MutationObserver(()=>layout(true)).observe(document.body,{attributes:true,attributeFilter:[\"data-studio-detail-route\"]});");
}
