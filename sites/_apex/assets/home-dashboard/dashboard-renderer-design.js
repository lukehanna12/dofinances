// Default public fixture uses its original fixed reference source and
// original glyph path. Deployment installs a design adapter, not a renderer.
export const rendererDesign=Object.freeze({
 enabled:false,mosaic:()=>false,utilityRestColor:false,
 sourceScale:(continuous,dpr)=>continuous?2:dpr,
 sourceScope:"fixed logical base and reference optical attachments"
});
