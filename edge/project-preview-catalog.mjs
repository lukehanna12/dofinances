// Read-only public project content; use the deployed apex catalog directly.
import {PROJECT_SHOWCASE,PROJECT_DETAIL_PALETTES,PROJECT_DESCRIPTIONS,PROJECT_DESCRIPTION_FOOTNOTES,projectDetailBadges,projectShowcaseStatus,sortProjectShowcase,publicProjectArtworkSource,publicProjectImage,publicProjectIconSource,publicProjectHref} from "../sites/_apex/assets/public-projects-catalog.js";
export function publicProjectPreviewCatalog(){
  return {version:1,projects:sortProjectShowcase(PROJECT_SHOWCASE).map((p,i)=>({
    slug:p.slug,name:p.name,kind:p.kind,repository:p.repository||null,docs:p.docs===true,status:p.status||null,
    displayStatus:projectShowcaseStatus(p),palette:PROJECT_DETAIL_PALETTES[p.slug],
    description:PROJECT_DESCRIPTIONS[p.slug],footnote:PROJECT_DESCRIPTION_FOOTNOTES[p.slug]||null,
    badges:projectDetailBadges(p.slug),artwork:publicProjectArtworkSource(p,i),
    fallback:publicProjectImage({slug:"__fallback__"},i),icon:publicProjectIconSource(p.slug),href:publicProjectHref(p)
  }))};
}
