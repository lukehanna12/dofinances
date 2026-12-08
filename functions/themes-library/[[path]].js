// Only immutable, verified LP26 browser assets are exposed by this route.
export async function onRequest({request,env,params}){
 const parts=params.path;
 if(!["GET","HEAD"].includes(request.method)||!Array.isArray(parts)||parts.length!==2||!/^[a-f0-9]{40}$/.test(parts[0])||!/^[A-Za-z0-9_-]+\.(mjs|wgsl)$/.test(parts[1]))return new Response("Not found",{status:404});
 if(!env.THEMES_LP26)return new Response("Release storage unavailable",{status:503});
 const value=await env.THEMES_LP26.get("release:"+parts[0]+":"+parts[1],"arrayBuffer");
 if(!value)return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
 return new Response(request.method==="HEAD"?null:value,{headers:{"Content-Type":parts[1].endsWith(".mjs")?"text/javascript; charset=utf-8":"text/plain; charset=utf-8","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff"}});
}
