// Observe page requests without modifying production behavior. This evidence
// is used only by reviewed, self-contained local fixture scopes, never live.
export async function observeFixtureNetwork(socket,command,origin){
 let requests=0,external=0,invalid=0;
 const onMessage=event=>{
  let msg;try{msg=JSON.parse(event.data);}catch{invalid++;return;}
  if(msg.method!=="Network.requestWillBeSent")return;
  requests++;
  try{
   const url=new URL(msg.params.request.url);
   if(["data:","blob:","about:"].includes(url.protocol))return;
   if(url.origin!==origin)external++;
  }catch{invalid++;}
 };
 socket.addEventListener("message",onMessage);
 await command("Network.enable");
 return ()=>{
  socket.removeEventListener("message",onMessage);
  const result={localOnly:requests>0&&external===0&&invalid===0,requests,external,invalid};
  console.error("CI_NETWORK "+JSON.stringify(result));
  return result;
 };
}
