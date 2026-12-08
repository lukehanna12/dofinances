// Each original viewport is an independently required live GPU test.
// Adding a row here automatically adds it to the CI schedule.
export const detailCases=Object.freeze([
 {id:"apex-desktop",site:"apex",path:"/projects/bootscript",width:900,height:720,density:1,mobile:false,seconds:23},
 {id:"template-desktop",site:"studio",path:"/project-template",width:900,height:720,density:1,mobile:false,seconds:13},
 {id:"themes-desktop",site:"studio",path:"/themes",width:900,height:720,density:1,mobile:false,seconds:13},
 {id:"apex-mobile",site:"apex",path:"/projects/bootscript",width:390,height:740,density:3,mobile:true,seconds:50},
 {id:"themes-mobile",site:"studio",path:"/themes",width:390,height:740,density:3,mobile:true,seconds:30}
]);
