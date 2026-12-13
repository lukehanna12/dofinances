// Browser-side startup evidence, captured without logging credentials, query
// strings, cookies, request bodies, or page text. This is observational only.
export async function observeBrowserStartup(socket,command){
 const requests=new Map(),failures=[],exceptions=[];
 const bounded=(list,value)=>{if(list.length>=30)list.shift();list.push(value);};
 function safeURL(raw){try{const url=new URL(raw);return /^(https?:)$/.test(url.protocol)?url.origin+url.pathname:null;}catch{return null;}}
 function failure(record){if(record.url&&["Document","Script","Stylesheet","Fetch","XHR","Wasm"].includes(record.type))bounded(failures,record);}
 const receive=event=>{
  let m;try{m=JSON.parse(event.data);}catch{return;}
  const p=m.params||{};
  if(m.method==="Network.requestWillBeSent"){
   if(requests.size>=2048)requests.delete(requests.keys().next().value);
   requests.set(p.requestId,{url:safeURL(p.request?.url),type:p.type});
  }else if(m.method==="Network.responseReceived"){
   const entry={url:safeURL(p.response?.url),type:p.type};
   if(p.response?.status>=400)failure({...entry,status:p.response.status});
  }else if(m.method==="Network.loadingFailed"){
   const entry=requests.get(p.requestId)||{};
   if(!p.canceled&&p.errorText!=="net::ERR_ABORTED")failure({...entry,type:p.type||entry.type,error:String(p.errorText||"").slice(0,120)});
   requests.delete(p.requestId);
  }else if(m.method==="Network.loadingFinished")requests.delete(p.requestId);
  else if(m.method==="Runtime.exceptionThrown"){
   const d=p.exceptionDetails||{};
   bounded(exceptions,{url:safeURL(d.url),line:d.lineNumber,column:d.columnNumber,kind:d.exception?.className||d.text||"exception"});
  }
 };
 socket.addEventListener("message",receive);
 await command("Network.enable");
 return {reset(){requests.clear();failures.length=0;exceptions.length=0;},snapshot(){return {failures:[...failures],exceptions:[...exceptions]};},close(){socket.removeEventListener("message",receive);}};
}
