/* Excel task-pane adapter. No workbook read or write until user action. */
globalThis.LatexcelHost=(()=>{
 "use strict";
 let canInsert=false;
 async function ready(){
   if(typeof Office==="undefined")throw Error("Open this add-in in Microsoft Excel.");
   const info=await Office.onReady();
   if(info?.host!==Office.HostType.Excel)throw Error("Open this add-in in Microsoft Excel.");
   const supports=(name,version)=>Office.context.requirements.isSetSupported(name,version);
   if(!supports("SharedRuntime","1.1")||!supports("CustomFunctionsRuntime","1.2")||!supports("ExcelApi","1.1"))
     throw Error("This Excel client does not support the required runtime or workbook APIs. Update Excel or use a supported Microsoft 365 client.");
   canInsert=supports("ExcelApi","1.9");
 }
 async function snapshot(ctx){
   let range;
   try{range=ctx.workbook.getSelectedRange();}
   catch(error){if(error?.code==="InvalidSelection")throw Error("Select exactly one cell.");throw error;}
   range.load("address,rowCount,columnCount");
   range.worksheet.load("id");
   await ctx.sync();
   if(range.rowCount!==1||range.columnCount!==1)throw Error("Select exactly one cell.");
   range.load("values,formulas");await ctx.sync();
   const value=range.values[0][0],formula=range.formulas[0][0];
   return {range,value,formula:typeof formula==="string"&&formula.startsWith("=")?formula:"",occupied:value!==""&&value!==null||typeof formula==="string"&&formula.startsWith("="),address:range.address,token:JSON.stringify([range.worksheet.id,range.address,value,formula])};
 }
 async function read(){return Excel.run(async ctx=>{const {range,...s}=await snapshot(ctx);return s;});}
 async function write(req){
   if(!req||typeof req!=="object"||!req.payload)throw Error("Invalid insertion request.");
   return Excel.run(async ctx=>{
     const s=await snapshot(ctx);
     if(s.token!==req.target)throw Error("Selection changed. Retry at the intended cell.");
     if(req.mode!=="png"&&s.occupied&&req.overwrite!==true)throw Error("The target cell is occupied.");
     const p=req.payload;
     if(req.mode==="source"){
       s.range.values=[[Latexcel.workbookLiteral(p.tex)]];
     }else if(req.mode==="function"){
       const formula=Latexcel.functionFormula("excel",p.name,p.args);
       Latexcel.assertDistinctReferences(s.address,p.args.filter(a=>a&&typeof a==="object").map(a=>a.address));
       s.range.formulas=[[formula]];
     }else if(req.mode==="external"){
       if(p.consent!==true)throw Error("External rendering requires consent.");
       if(p.reference)Latexcel.assertDistinctReferences(s.address,[p.reference]);
       s.range.formulas=[[p.reference?Latexcel.imageFormulaReference(p.reference,"excel"):Latexcel.imageFormula(Latexcel.renderInput(p.tex),"excel")]];
     }else if(req.mode==="png"){
       if(!canInsert)throw Error("ExcelApi 1.9 is required for image insertion.");
       Latexcel.pngPayload(p);
       s.range.load("top,left");await ctx.sync();
       const shape=s.range.worksheet.shapes.addImage(p.base64);
       shape.left=s.range.left;shape.top=s.range.top;
       shape.width=Math.max(1,Math.min(500,p.displayWidth*.75));
       shape.height=Math.max(1,shape.width*p.height/p.width);
       shape.name="LaTeXceL "+Date.now();
       shape.altTextTitle="LaTeXceL equation";
       shape.altTextDescription=Latexcel.text(p.tex||"Mathematical expression");
     }else throw Error("Unsupported insertion mode.");
     await ctx.sync();
   });
 }
 return {kind:"excel",label:"Excel",get canInsertImage(){return canInsert;},ready,read,write};
})();
