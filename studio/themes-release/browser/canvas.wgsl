// The fragment and compute routes share evaluateQuery. No geometry texture.
struct Frame {base:Query, view:vec4<f32>, localOrigin:vec4<f32>, gridOrigin:vec4<f32>, path:vec4<f32>}
@group(0) @binding(6) var<uniform> frame:Frame;
@vertex fn vertexMain(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{
 var p=array<vec2<f32>,3>(vec2<f32>(-1,-1),vec2<f32>(3,-1),vec2<f32>(-1,3));
 return vec4<f32>(p[i],0,1);
}
fn encodeSRGB(x:vec3<f32>)->vec3<f32>{
 let c=clamp(x,vec3<f32>(0),vec3<f32>(1));
 return select(1.055*pow(c,vec3<f32>(1.0/2.4))-0.055,12.92*c,c<=vec3<f32>(0.0031308));
}
@fragment fn fragmentMain(@builtin(position) pos:vec4<f32>)->@location(0) vec4<f32>{
 let n=u32(frame.view.w);let rate=frame.view.z;var out=vec4<f32>(0);
 for(var j=0u;j<n;j++){for(var i=0u;i<n;i++){
  let delta=(floor(pos.xy)+(vec2<f32>(f32(i),f32(j))+.5)/f32(n))/rate;
  var q=frame.base;let p=frame.localOrigin.xy+delta;
  q.pointSize=vec4<f32>(p,q.pointSize.zw);
  // Edge offsets are independently rebased on the host before f32 conversion.
  // Do not reconstruct them by subtracting large, rounded center coordinates.
  q.edgeOffsets=frame.base.edgeOffsets+vec4<f32>(delta.x,-delta.x,delta.y,-delta.y);
  q.pointer=vec4<f32>(frame.localOrigin.zw+delta,q.pointer.zw);
  let g=frame.gridOrigin.xy+delta/scene.step.xy;
  let cell=vec2<i32>(frame.gridOrigin.zw)+vec2<i32>(floor(g));
  q.source=vec4<f32>(fract(g),q.source.zw);q.sourceCell=vec4<f32>(vec2<f32>(cell),0,0);
  if(q.geometry.y==7.0){q.pathPoint=vec4<f32>((p-frame.path.xy)/frame.path.w,frame.path.zw);}
  let v=evaluateQuery(q);
  // Invalid vector queries are deliberately transparent, not guessed geometry.
  let a=max(0.0,v.color.a);out+=vec4<f32>(encodeSRGB(v.color.rgb)*a,a);
 }}
 return out/f32(n*n);
}
