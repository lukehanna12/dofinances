// The same design adapter serves the Studio shell and the promoted landing.
import {liveMosaicShader,materialLanes} from "../mosaic-states.js";
import {makeStudioScreenClock,routeScreenLanes} from "../mosaic-screen-clock.js";
import {prepareRouteScreenShader} from "../mosaic-shader-tools.js";
import {utilityRestColor} from "./dashboard-renderer-options.js";
export const rendererDesign=Object.freeze({
 enabled:true,utilityRestColor,
 mosaic:body=>body.dataset.studioPreview==="landing-page"||body.dataset.publicLandingDesign==="mosaic",
 sourceScale:(continuous,dpr)=>continuous?Math.max(2,dpr):dpr,
 sourceScope:"display-adaptive optical source",
 liveMosaicShader,materialLanes,makeStudioScreenClock,routeScreenLanes,prepareRouteScreenShader
});
