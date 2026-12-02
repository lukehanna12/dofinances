// No expiration; store a stable project identifier, never its color or content.
export const SELECTION_KEY="dofinances.studio.project-example.selection.v1";
export function chooseRememberedProject(projects,storage,explicit="",fallback="bootscript"){
  let remembered="";
  try{remembered=storage?.getItem(SELECTION_KEY)||"";}catch{}
  return projects.find(p=>p.slug===explicit)||projects.find(p=>p.slug===remembered)||projects.find(p=>p.slug===fallback)||projects[0]||null;
}
export function rememberProject(slug,storage){
  try{storage.setItem(SELECTION_KEY,slug);return true;}catch{return false;}
}
