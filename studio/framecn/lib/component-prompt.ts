import type {CatalogItem} from "./catalog";
export const componentPrompt=(item:CatalogItem)=>item.name+" — "+item.description;
