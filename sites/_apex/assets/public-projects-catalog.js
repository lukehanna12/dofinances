/* Public, read-only curated snapshot of the private Projects card metadata.
 * No account-owned records or private APIs are queried on the public route.
 * The source test enforces parity with the canonical private catalog. */
import {validateProjectTitle} from "./public-projects-title.js";
import {PROJECT_ICON_REVISIONS} from "./project-icon-revisions.js";
export const PROJECT_SHOWCASE=Object.freeze([
 {slug:"bootscript",name:"BootScript",kind:"Developer tooling",repository:"lukehanna12/bootscript",status:"review",docs:true},
 {slug:"lightworks",name:"Lightworks",kind:"Translucence experiments",repository:"lukehanna12/lightworks",status:"review",docs:true},
 {slug:"github-readme-chrome-extension",name:"ReadMe GLP",kind:"Browser extension",repository:"lukehanna12/reademe-glp",status:"review",docs:true},
 {slug:"chatgpt-chat-save-chrome-extension",name:"ChatStore",kind:"Browser extension",repository:"lukehanna12/chatstore",status:"review",docs:true},
 {slug:"colosseum",name:"Colosseum",kind:"Development platform",repository:"lukehanna12/colosseum",status:"coming-soon"},
 {slug:"apple-hig-reader",name:"Apple HIGs Reader",kind:"Documentation reader",repository:"lukehanna12/apple-higs-reader",status:"review"},
 {slug:"terminal-scalars",name:"Terminal Scalars",kind:"Terminal utility",repository:null,status:"review"},
 {slug:"unicode-plus",name:"Unicode Plus",kind:"Unicode utility",repository:"lukehanna12/unicode-plus",status:"review"},
 {slug:"liquid-plexiglass-26",name:"Liquid Plexiglass 26",kind:"Material research",repository:null,status:"review"},
 {slug:"3d-liquid-glass-26-swift-package",name:"COE",kind:"Swift package",repository:null,status:"coming-soon"},
 {slug:"thin-airbrush",name:"Thin Airbrush",kind:"Creative MCP",repository:null,status:"review"},
 {slug:"protocol-monitor-pruner",name:"Protocol Monitor Pruner",kind:"Chrome extension and CLI",repository:"lukehanna12/protocol-monitor-pruner",status:"review"},
 {slug:"app-caviar",name:"App Caviar",kind:"Application",repository:null},
 {slug:"ozoning-board",name:"Ozoning Board",kind:"Project",repository:null,status:"review"},
 {slug:"hidden-functions",name:"Hidden Functions",kind:"Project",repository:null,status:"coming-soon"},
 {slug:"latexcel",name:"LaTeXceL",kind:"Project",repository:null,status:"review"}
]);
// Public-facing editorial copy lives alongside the curated card catalog.
// Keep proposed features and comparative research distinct from shipped facts.
// Authored colors for dedicated project pages only, keyed by stable catalog slug.
export const PROJECT_DETAIL_PALETTES=Object.freeze({
  "colosseum":Object.freeze({bg:"#13170d",text:"#FFEEE9"}),
  "bootscript":Object.freeze({bg:"#1d1d1a",text:"#fffeeb"}),
  "app-caviar":Object.freeze({bg:"#181b26",text:"#c4bfb6"}),
  "hidden-functions":Object.freeze({bg:"#0c0c0c",text:"#ffffff"}),
  "terminal-scalars":Object.freeze({bg:"#060307",text:"#fcfdfc"}),
  "latexcel":Object.freeze({bg:"#151b21",text:"#dddbd5"}),
  "apple-hig-reader":Object.freeze({bg:"#3c6056",text:"#eef1ef"}),
  "ozoning-board":Object.freeze({bg:"#080216",text:"#ffffff"}),
  "unicode-plus":Object.freeze({bg:"#483932",text:"#ffffff"}),
  "github-readme-chrome-extension":Object.freeze({bg:"#3f4a66",text:"#ffffff"}),
  "protocol-monitor-pruner":Object.freeze({bg:"#453422",text:"#e0dece"}),
  "chatgpt-chat-save-chrome-extension":Object.freeze({bg:"#6c6c78",text:"#f1f2e9"}),
  "liquid-plexiglass-26":Object.freeze({bg:"#191b21",text:"#efedd7"}),
  "thin-airbrush":Object.freeze({bg:"#41342b",text:"#f7e7db"}),
  "lightworks":Object.freeze({bg:"#1d1510",text:"#fcf6e3"}),
  "3d-liquid-glass-26-swift-package":Object.freeze({bg:"#030303",text:"#e6dfdc"})
});

// Public source-size snapshot (2026-12-01). Sum of tracked Git blob bytes,
// excluding history and submodules; not an installed or compressed footprint.
// Null means the repository has no committed source. Colosseum is a mirror.
const detailMetadata=([
 [
  "colosseum",
  [
   [
    "Web App",
    "app"
   ],
   [
    "ChatGPT Plugin",
    "plugin"
   ],
   [
    "CLI",
    "cli"
   ]
  ],
  14393407,
  [],
  "mirror"
 ],
 [
  "bootscript",
  [
   [
    "Chrome Extension",
    "extension"
   ]
  ],
  1281696,
  [
   "Chrome >=111"
  ]
 ],
 [
  "app-caviar",
  [
   [
    "iOS App",
    "app"
   ]
  ],
  null,
  []
 ],
 [
  "hidden-functions",
  [
   [
    "Google Sheets Add-on",
    "addon"
   ]
  ],
  null,
  []
 ],
 [
  "terminal-scalars",
  [
   [
    "Python Library",
    "library"
   ],
   [
    "Google Apps Script MCP",
    "mcp"
   ]
  ],
  2349992,
  [
   "Python >=3.10"
  ]
 ],
 [
  "latexcel",
  [
   [
    "Google Sheets Add-on",
    "addon"
   ],
   [
    "Excel Add-in",
    "addon"
   ]
  ],
  174103,
  []
 ],
 [
  "apple-hig-reader",
  [
   [
    "Google Apps Script MCP",
    "mcp"
   ]
  ],
  258165,
  []
 ],
 [
  "ozoning-board",
  [
   [
    "Google Apps Script MCP",
    "mcp"
   ]
  ],
  816843,
  []
 ],
 [
  "unicode-plus",
  [
   [
    "CLI",
    "cli"
   ]
  ],
  3738737,
  [
   "Python >=3.10"
  ]
 ],
 [
  "github-readme-chrome-extension",
  [
   [
    "Chrome Extension",
    "extension"
   ]
  ],
  8482999,
  [
   "Chrome >=116"
  ]
 ],
 [
  "protocol-monitor-pruner",
  [
   [
    "Chrome Extension",
    "extension"
   ],
   [
    "CLI",
    "cli"
   ]
  ],
  280787,
  [
   "Chrome >=120",
   "Python >=3.10"
  ]
 ],
 [
  "chatgpt-chat-save-chrome-extension",
  [
   [
    "Chrome Extension",
    "extension"
   ]
  ],
  1807728,
  [
   "Chrome >=116"
  ]
 ],
 [
  "liquid-plexiglass-26",
  [
   [
    "Rust Library",
    "library"
   ],
   [
    "WebGPU Library",
    "library"
   ]
  ],
  26579841,
  []
 ],
 [
  "thin-airbrush",
  [
   [
    "Google Apps Script MCP",
    "mcp"
   ]
  ],
  2486677,
  []
 ],
 [
  "lightworks",
  [
   [
    "macOS App",
    "app"
   ],
   [
    "CLI",
    "cli"
   ]
  ],
  1457445,
  [
   "macOS >=14"
  ]
 ],
 [
  "3d-liquid-glass-26-swift-package",
  [
   [
    "Swift Package",
    "package"
   ]
  ],
  null,
  []
 ]
]);
export const PROJECT_DETAIL_METADATA=Object.freeze(Object.fromEntries(detailMetadata.map(([slug,types,bytes,requirements,scope="source"])=>[slug,Object.freeze({types:Object.freeze(types.map(([label,tone])=>Object.freeze({label,tone}))),bytes,requirements:Object.freeze(requirements),scope})])));
export function projectDetailBadges(slug){
 const data=PROJECT_DETAIL_METADATA[slug];
 if(!data)return [];
 const size=data.bytes===null?"Size pending":data.bytes>=1000000?(data.bytes/1000000).toFixed(2)+" MB":(data.bytes/1000).toFixed(1)+" KB";
 const scope=data.scope==="mirror"?"Mirror":"Source";
 return [...data.types.map(type=>({...type,title:"Project type: "+type.label})),
  {label:data.bytes===null?size:scope+": "+size,tone:"size",title:data.bytes===null?"Storage size not yet available":scope+" repository tracked source: "+data.bytes.toLocaleString("en-US")+" bytes (2026-12-01); not installed size"},
  ...data.requirements.map(label=>({label,tone:"requirement",title:"Requirement: "+label}))];
}

export const PROJECT_DESCRIPTIONS=Object.freeze({
  "bootscript": "BootScript is a comprehensive browser-based IDE adaptation for Google Apps Script. Its rich feature set dramatically exceeds those of the 21 next foremost capable Google Apps Script Chrome extensions. The enhancement equips Google's native editor with 57 built-in editor themes (plus a persistent store for custom themes), project-wide navigation, TypeScript intelligence, encrypted recovery, GitHub review workflows, Gemini assistance, collaborative draft editing, HTML previews, execution and deployment tools, and Sheets integration.",
  "lightworks": "Lightworks is a native macOS application and independent command-line interface (CLI) for exploring how light bends, travels through and interacts with translucent materials. Drawing on the gold standard of modern knowledge about light, it brings refraction, absorption, scattering, dispersion and surface behavior into interactive experiments with up to eight independently adjustable lights. Both products share a Metal rendering engine, portable scenes and high-resolution PNG export, while the CLI also provides analytic optical calculations and reproducible experiments. The visual simulation uses physically inspired approximations rather than an exact physical solver.",
  "github-readme-chrome-extension": "ReadMe GLP (ReadMe GitHub Live) is a lightweight live documentation editor for GitHub, delivered as a Chrome extension. It turns GitHub's own editing screen into an editable rendered document, so headings, paragraphs, tables, code and checklists can be changed directly as they appear. Edits flow into GitHub's existing source editor and normal save process, with no separate application, service or account required.",
  "chatgpt-chat-save-chrome-extension": "ChatStore is a browser extension and comprehensive ChatGPT conversation downloader designed for detailed preservation of individual conversations. Its comparative development research examined 26 alternatives and found none matching its depth of preservation. With reported near-instant, on-demand capture, there is no need to wait for the official account export, which can take up to seven days. Branching messages, available files, resource relationships and source evidence are retained locally, so complex AI projects can be continued rather than merely reread.",
  "colosseum": "Colosseum is a modern development platform with a web application, command-line interface (CLI) and ChatGPT plugin framework for exposing an organized library of utilities and references to your (externally-hosted, enterprise-grade) AI model. Through one secure connection, the implementation brings together local software, cloud services, research, documents and specialized capabilities, supported by a searchable catalog, organized collections, extensible integrations and fine-grained permissions. The framework allows the user to store a wide-ranging supply of resources available to the model while safeguarding unapproved modifications or removals.",
  "apple-hig-reader": "Apple HIGs Reader makes Apple's Human Interface Guidelines searchable and readable, preserving source links, media references and useful context. It demonstrates a freely hosted reference architecture on Google Apps Script, implementing Model Context Protocol (MCP) directly through a native /exec/mcp route and an /exec compatibility fallback. AI assistants can discover topics, search navigation metadata and retrieve paginated Markdown with attribution and rendering diagnostics. On-demand conversion and caching keep request volume low. A single Google Apps Script project hosts the entire reader, without external infrastructure, databases or paid APIs.",
  "terminal-scalars": "Terminal Scalars is a library for building exceptionally detailed command-line interfaces (CLIs) and interactive terminal user interfaces (TUIs) in Apple's native Terminal. Its foundation is a precise map of the thousands of characters Terminal can display, down to their shapes, spacing, the fonts that produce them and even characters that display nothing. By retaining underlying drawing information rather than relying on screenshots, it gives developers extraordinarily fine control over native terminal typography, layout and interactive features. Scripts are also included for the purpose of deploying your own customizable Google-hosted MCP server using Google Apps Script; all you need is a Google Drive account.",
  "unicode-plus": "Unicode Plus is the terminal counterpart to LaTeXceL, a command-line interface (CLI) bringing quick and simple LaTeX notation into everyday command-line work. Supported expressions and symbol commands become readable Unicode text immediately, without a typesetting engine or images. Its verified symbol catalog and reusable converter have broader applications beyond the terminal, with planned integration into other projects that need convenient LaTeX rendering. A companion Mac utility reveals the actual fonts behind the characters you see.",
  "liquid-plexiglass-26": "Liquid Plexiglass 26 is the most faithful reconstruction of macOS 26 Tahoe Liquid Glass on the internet. It includes the entire public interface for macOS 26 Tahoe Liquid Glass and is 100% resolution independent, preserving continuous geometry and optical behavior at any scale or level of magnification. Instead of imitating its appearance from screenshots, it reconstructs the mathematical behavior from direct measurements of native graphics internals, recovered shader operations and reproducible tests. Its Rust and WebGPU libraries bring the material outside macOS while preserving the intricacies of Apple's native optical behavior.",
  "3d-liquid-glass-26-swift-package": "COE (Coefficient of Expansion¹) is a Swift package designed to give developers greater, more reliable control over the three-dimensional visual character of Liquid Glass. Its design draws on a high-fidelity reconstruction of Liquid Glass and a carefully selected set of rigorously grounded principles of spatial optics. By bringing these foundations together, COE seeks to provide a coherent means of shaping the depth, geometry and optical behavior of digital glass, enabling developers to explore sophisticated spatial effects while preserving the material's distinctive visual character.",
  "thin-airbrush": "Thin Airbrush is a Google-hosted Model Context Protocol (MCP) server that gives AI assistants direct access to the original Rust document engine and image-processing kernels of PhotoCraft. Its headless WebAssembly engine runs entirely in Google Apps Script, exposing 986 fixture-qualified native commands and 22 typed raster operations for layered editing, retouching, color correction, masks, vector and text editing, smart objects and document import and export. Durable document sessions and adapted Adobe photo-editing workflows support autonomous, multi-step creative work through a single private credential, without a browser editor, local runtime, external compute service or paid API.",
  "protocol-monitor-pruner": "Protocol Monitor Pruner is a project for Chrome's comparatively new and little-known Protocol Monitor, with a polished Chrome extension in development for direct in-browser control and an independent command-line interface (CLI) for local control. Few specialized tools exist for this area. The CLI already isolates selected messages, preserves their exact original JSON bytes and converts large exports into compact, searchable archives on your computer. Both implementations will live in one repository, sharing code where appropriate while remaining independently usable alternatives for investigation and long-term preservation.",
  "app-caviar": "App Caviar is an iOS app that provides users with an exceedingly simple interface for developing and deploying iOS apps directly from their phone, without involving a computer or the need for programming experience. The app includes a basic, but highly capable, framework for the user to select and customize fully functional, visually appealing, and aesthetically cohesive screens. It also features an in-app homegrown AI assistant used to intelligently analyze, modify, and implement the structures, components and properties that make up an app, guiding creators from an initial idea through building a working app, all the way through its publication on the App Store. From the platform’s principled and low-level sub-surface foundation, App Caviar allows people to translate ideas into wholly customizable, production-grade apps within minutes, all without ever writing a single line of code.",
  "ozoning-board": "Ozoning Board is a lightweight MCP for building Vite and React applications entirely in-memory, hosted entirely for free on Google servers. Its architecture leverages Google Apps Script's generous usage allowances, backwards-compatible Agent2Agent (A2A) protocols, and recently expanded¹ support for self-contained WASM loader functions to optimize highly efficient Server-Side Rendering (SSR) and cheaply provide AI assistants with both extensive access to build tools and the option of remembered collaborative environments. It rivals the vast majority of cloud-compute tools, since nearly all require payment or impose restrictive free-tier limits; this implementation only requires a user to have a Google Drive account.",
  "hidden-functions": "Hidden Functions is a Google Sheets add-on project that provides an intuitive way to discover, understand and incorporate spreadsheet functions, including the hidden functions that Google does not openly document. In fact, this add-on exposes the largest collection of hidden Google Sheets functions on the internet. Such functions are integrated together with familiar spreadsheet functions into one accessible interface, so users can quickly realize and implement efficient designs relevant to the functions of their spreadsheet, saving them from the cumbersome efforts of optimization.",
  "latexcel": "LaTeXceL is an Excel add-in and Google Sheets add-on project for incorporating rendered LaTeX directly into workbooks and spreadsheets. In Excel, it makes sophisticated mathematical notation accessible alongside financial models, engineering calculations, scientific analyses and reports: equations, fractions, symbols and complex expressions can be entered in familiar LaTeX syntax rather than assembled manually from characters or images. The same convenient rendered LaTeX integration extends to Google Sheets."
});
// Footnotes are separate from the selectable editorial paragraph.
export const PROJECT_DESCRIPTION_FOOTNOTES=Object.freeze({
  "ozoning-board":"¹ expanded June 2026",
  "3d-liquid-glass-26-swift-package":"¹ A measure used in glassblowing for reliably tracking the extrusion of glass as it endures intemperate conditions"
});
// Fail at catalog import/build, not after an overlong title has rendered.
PROJECT_SHOWCASE.forEach(project=>validateProjectTitle(project.name));
const PHOTO_ROUTES=Object.freeze([
 "projects","colosseum/readme","colosseum/utilities","colosseum/collections",
 "colosseum/providers","colosseum/permissions","colosseum/diagnostics","settings"
]);
// Preserve the curated order within each status group. A linked repository
// does not silently promote an explicitly Review or In Progress project to Ready.
export function projectShowcaseStatus(project){
 if(project.status==="ready")return "Ready";
 if(project.status==="review")return "Review";
 if(project.status==="in-progress")return "In Progress";
 if(project.status==="coming-soon")return "Coming Soon";
 return project.repository||project.docs===true?"Ready":"Coming Soon";
}
const STATUS_ORDER=Object.freeze({"Ready":0,"Review":1,"In Progress":2,"Coming Soon":3});
// Home icon slots are independent of editorial badge changes.
const HOME_RANK=new Map(["bootscript","lightworks","github-readme-chrome-extension","apple-hig-reader","unicode-plus","protocol-monitor-pruner","ozoning-board","chatgpt-chat-save-chrome-extension","liquid-plexiglass-26","3d-liquid-glass-26-swift-package","hidden-functions","latexcel","colosseum","terminal-scalars","thin-airbrush","app-caviar"].map((slug,index)=>[slug,index]));
export function sortHomeProjectShowcase(projects){
 return [...projects].sort((a,b)=>{
  const ar=HOME_RANK.get(a.slug),br=HOME_RANK.get(b.slug);
  if(ar!==undefined||br!==undefined)return (ar??Infinity)-(br??Infinity);
  return STATUS_ORDER[projectShowcaseStatus(a)]-STATUS_ORDER[projectShowcaseStatus(b)];
 });
}
// Curated Projects display order is independent of badge state and Home slots.
const SHOWCASE_RANK=new Map([
  ["colosseum",0],
  ["bootscript",1],
  ["app-caviar",2],
  ["hidden-functions",3],
  ["terminal-scalars",4],
  ["latexcel",5],
  ["apple-hig-reader",6],
  ["ozoning-board",7],
  ["unicode-plus",8],
  ["github-readme-chrome-extension",9],
  ["protocol-monitor-pruner",10],
  ["chatgpt-chat-save-chrome-extension",11],
  ["liquid-plexiglass-26",12],
  ["thin-airbrush",13],
  ["lightworks",14],
  ["3d-liquid-glass-26-swift-package",15]
]);
export function sortProjectShowcase(projects){
  return [...projects].sort((a,b)=>{
    const ar=SHOWCASE_RANK.get(a.slug),br=SHOWCASE_RANK.get(b.slug);
    if(ar!==undefined||br!==undefined)return (ar??Infinity)-(br??Infinity);
    return STATUS_ORDER[projectShowcaseStatus(a)]-STATUS_ORDER[projectShowcaseStatus(b)];
  });
}
// Stable per-project choices. Unassigned items keep their current marker and wallpaper.
// Existing published artwork remains linked to original sources; Terminal Scalars uses the full-resolution gallery photograph of P3010_8.
export const PROJECT_CARD_ICONS=Object.freeze({
  "colosseum":"colosseum-lucide.v2",
  "bootscript":"paint-roller",
  "lightworks":"lightworks.v3",
  "github-readme-chrome-extension":"readme-glp.v2",
  "chatgpt-chat-save-chrome-extension":"folder-bookmark",
  "terminal-scalars":"terminal-scalars.v3",
  "unicode-plus":"unicode-plus.v2",
  "liquid-plexiglass-26":"lens",
  "3d-liquid-glass-26-swift-package":"move-3d",
  "apple-hig-reader":"apple-higs-reader.v4",
  "thin-airbrush":"thin-airbrush.v2",
  "protocol-monitor-pruner":"protocol-monitor-pruner.v2",
  "app-caviar":"opacity",
  "ozoning-board":"treehouse-ozoning.v4",
  "hidden-functions":"hidden-functions",
  "latexcel":"latexcel"
});
/* One public source for project icon asset URLs. Both the Projects cards
 * and the Home mosaic reference this same lookup and exact same SVG file.
 * Styling owns black-on-Home vs white-on-Projects; SVGs stay unmodified. */
export function publicProjectIconSource(slug){
 const icon=PROJECT_CARD_ICONS[slug];
 // A replaced SVG may retain its stable stem. A content-based URL prevents
 // the browser from reusing an older decoded icon from another route.
 return icon?"/assets/project-icons/"+icon+".svg?v="+PROJECT_ICON_REVISIONS[icon]:null;
}
export const PROJECT_CARD_IMAGES=Object.freeze({
  // Carl Holsøe, Still Life with Classical Column and Statue (Wikimedia Commons, public domain).
  "bootscript":"/assets/project-art/bootscript-holsoe-still-life.v1.webp",
  "lightworks":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/The_Calling_of_Saint_Matthew-Caravaggo_%281599-1600%29.jpg/960px-The_Calling_of_Saint_Matthew-Caravaggo_%281599-1600%29.jpg",
  // Claude Monet, Misty Morning on the Seine in Blue, 1897.
  "github-readme-chrome-extension":"/assets/project-art/readme-glp-monet-misty-seine-blue.v1.webp",
  // Utagawa Hiroshige, Writing Table with Silver Rabbit paperweight, 1819.
  "chatgpt-chat-save-chrome-extension":"/assets/project-art/chatstore-hiroshige-writing-table.v2.webp",
  // Yoshida Hiroshi, Nakabusa River, 1926 (cropped to the printed image).
  "thin-airbrush":"/assets/project-art/thin-airbrush-yoshida-nakabusa-river.v1.webp",
  "colosseum":"https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Cole_Thomas_The_Course_of_Empire_The_Arcadian_or_Pastoral_State_1836.jpg/960px-Cole_Thomas_The_Course_of_Empire_The_Arcadian_or_Pastoral_State_1836.jpg",
  "apple-hig-reader":"https://thisishell-assets.s3.amazonaws.com/uploads/interview/image/784/990RiccardoManzotti.jpg",
  // Source: https://dam-media.fra1.digitaloceanspaces.com/Mohr2020_22_P3010_8_b0152949c4.jpg
  "terminal-scalars":"/assets/project-art/terminal-scalars-liquid-symmetry.v3.webp",
  "app-caviar":"/assets/project-art/app-caviar-source.v2.webp",
  // Norman Rockwell, Shadow Artist, 1920. Smithsonian American Art Museum exhibition.
  "hidden-functions":"/assets/project-art/hidden-functions-rockwell-shadow-artist.v3.jpg",
  "latexcel":"https://upload.wikimedia.org/wikipedia/commons/2/21/Night_Windows_Hopper_MOMA_1928.jpg",
  "unicode-plus":"https://d3d00swyhr67nd.cloudfront.net/w1200h1200/collection/NTI/DYP/NTI_DYP_453771-001.jpg",
  "protocol-monitor-pruner":"https://most-famous-paintings.com/media-resize/960/artworks/images-full/76/18/76183ece8e74b1c3404d66a0bc2e70a6.jpg.webp",
  // Rembrandt, 1633; Isabella Stewart Gardner Museum, PD-Art.
  // https://commons.wikimedia.org/wiki/File:Rembrandt_van_Rijn_-_Christ_in_the_Storm_on_the_Sea_of_Galilee_-_P21s24_-_private_collection.jpg
  "liquid-plexiglass-26":"/assets/project-art/liquid-plexiglass-26-rembrandt-storm.v2.webp",
  // Juan Sánchez Cotán, Museo de Bellas Artes de Granada, PD-Art.
  // https://commons.wikimedia.org/wiki/File:MBAGR-bodegoncardo.jpg
  "3d-liquid-glass-26-swift-package":"/assets/project-art/3d-liquid-glass-cotan-cardo.v2.webp",
  "ozoning-board":"/assets/project-art/ozoning-board-el-khasne.v1.webp"
});

const PUBLIC_WALLPAPER_FALLBACKS=Object.freeze([
 "302138334c5973c7fed71a26037e19a8b94fce8433fecce8bad1454474c36a08.webp",
 "ade03e6d5958ddb9e1e5098ad67d46b7f4c801057aa77c85510d846ef8f75091.png",
 "c49181be2b93fe24a44774a7c6f4253f23ec3bf0cfc369a318e420d7418f9eb2.jpg",
 "dcb3d4f1e42bf3aebab2186768a598d17a8aad76e9620a150e268938eee01441.jpg",
 "65dbc89fe23cd47bbcdb76d419fde8168f93e4b6af9f70c533732cf7ee6015c7.jpg",
 "8f54a531db0e7382a7a18c27e0daf5283bfaa8e655fae9da460f21242a3a1ec6.jpg",
 "3203fcc740876cc48c489699ee3f00e5c069fa9a3825cc7afaf2680b836c22cd.jpg",
 "ca6bf0317dcb6806a536f5d41b8c54cf34446a196e8a5f7265dc5f10c7f3b957.avif"
]);
export function publicProjectImage(project,index){
 return PROJECT_CARD_IMAGES[project.slug]||
   "/wallpapers/"+PUBLIC_WALLPAPER_FALLBACKS[index%PUBLIC_WALLPAPER_FALLBACKS.length];
}

/* GPU image uploads require origin-clean decoded artwork. The remote
 * entries use a narrow slug-only first-party route, not an arbitrary proxy. */
export function publicProjectArtworkSource(project,index){
 const source=publicProjectImage(project,index);
 return source.startsWith("https://")?"/project-artwork/"+project.slug:source;
}

/* Public URLs use names rather than historical internal asset identifiers. */
export function publicProjectSlug(project){
 return project.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
}
export function publicProjectHref(project){return "/projects#"+publicProjectSlug(project);}
export function projectFromPublicHash(hash){
 let slug;
 try{slug=decodeURIComponent(String(hash||"").replace(/^#/,"")).toLowerCase();}
 catch{return null;}
 if(!slug)return null;
 // Preserve the previous public detail URL after the display-name change.
 if(slug==="3d-liquid-glass")slug="coe";
 return PROJECT_SHOWCASE.find(project=>publicProjectSlug(project)===slug||project.slug===slug)||null;
}
