// Production does not depend on Studio or its private package.
export const rendererProfile=Object.freeze({
 enabled:false,requiresLinkedOptics:()=>false,routeActive:()=>false,
 suspendHomeTrack:()=>false,regionTag:()=>0,finishRegions:()=>{},
 link:async source=>source
});
