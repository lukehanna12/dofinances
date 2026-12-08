// Exact finite BGRA8 trilinear sampler; no hardware sampler or implicit float rounding.
struct Query { a:vec4<u32>, b:vec4<u32>, blend:vec4<u32> }
@group(0) @binding(0) var<storage,read> source:array<u32>;
@group(0) @binding(1) var<storage,read> queries:array<Query>;
@group(0) @binding(2) var<storage,read_write> output:array<vec4<u32>>;
fn q24round(q:u32,r:u32,den:u32)->u32{
 let s=max(10u,31u-countLeadingZeros(max(q,1u)))-10u;
 let step=1u<<s;let base=q>>s;
 let twice=2u*((q&(step-1u))*den+r);let mid=step*den;
 let up=select(0u,1u,twice>mid||(twice==mid&&(base&1u)==1u));
 return (base+up)<<s;
}
fn sampleHalf(code:u32)->u32{
 // code is q4 encoded intensity; divide by 4080 exactly.
 let a=code*65536u;let b=(a%4080u)*256u;
 return q24round((a/4080u)*256u+b/4080u,b%4080u,4080u);
}
fn halfWord(q:u32)->u32{
 if(q<1024u){return q;}
 let msb=31u-countLeadingZeros(q);
 return ((msb-9u)<<10u)|((q>>(msb-10u))&1023u);
}

fn codes(i:u32)->vec4<u32>{
 let v=source[i];return vec4<u32>(v&255u,(v>>8u)&255u,(v>>16u)&255u,v>>24u);
}
fn weighted(level:vec4<u32>,qy:u32,r:u32)->vec4<u32>{
 let x=level.w>>8u;let y=qy>>8u;
 let p=level.w&255u;let q=qy&255u;
 let x1=min(x+1u,level.y-1u);let y1=min(y+1u,level.z-1u);
 let a=((256u-p)*(256u-q)*r+32u)/64u;
 let b=(p*(256u-q)*r+32u)/64u;
 let c=(256u-p)*r*4u-a;let d=p*r*4u-b;
 return codes(level.x+y*level.y+x)*a+codes(level.x+y*level.y+x1)*b+codes(level.x+y1*level.y+x)*c+codes(level.x+y1*level.y+x1)*d;
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3<u32>){
 let i=id.x;if(i>=arrayLength(&queries)){return;}
 let q=queries[i];let p=q.blend.z;
 let v=(weighted(q.a,q.blend.x,64u-p)+weighted(q.b,q.blend.y,p)+vec4<u32>(2048u))/vec4<u32>(4096u);
 output[i]=vec4<u32>(halfWord(sampleHalf(v.z)),halfWord(sampleHalf(v.y)),halfWord(sampleHalf(v.x)),halfWord(sampleHalf(v.w)));
}

// Public Float32 return and independently submitted public byte blit.
// Integer long division produces a correctly rounded binary32 word without
// optional f16, approximate GPU division or a baked conversion table.
struct FloatDivision { bits:u32, direction:i32 }
fn floatRatio(code:u32,den:u32)->FloatDivision{
 if(code==0u){return FloatDivision(0u,0);}
 var n=code;var e=0;
 loop {if(n>=den){break;}n*=2u;e-=1;}
 // den <= 8192; normalized n < 2*den. Split the remaining five bits.
 let first=n*262144u;
 let low=(first%den)*32u;
 let sig=(first/den)*32u+low/den;
 let rem=low%den;
 let up=2u*rem>den||(2u*rem==den&&(sig&1u)==1u);
 let rounded=sig+select(0u,1u,up);
 let bits=(u32(e+127)<<23u)+(rounded-8388608u);
 let direction=select(select(-1,1,up),0,rem==0u);
 return FloatDivision(bits,direction);
}
fn floatDivision(code:u32)->FloatDivision{return floatRatio(code,4080u);}
fn publicByte(code:u32)->u32{
 let b=code/16u;let r=code%16u;
 if(r!=8u){return b+select(0u,1u,r>8u);}
 // The stored Float32 operand can be just above/below the exact byte
 // midpoint, despite the exact rational Q4 code being a tie.
 let dir=floatDivision(code).direction;
 return b+select(0u,1u,dir>0||(dir==0&&(b&1u)==1u));
}
// Explicit encoded public source variants. Query.blend.w selects format:
// 0 BGRA8, 1 BGRA8_sRGB, 2 XR, 3 XR_sRGB. XR uses two packed words/texel.
fn signedDecode(x:f32)->f32{
 let a=abs(x);
 return sign(x)*select(pow((a+0.055)/1.055,2.4),a/12.92,a<=0.04045);
}
fn encodedTap(i:u32,format:u32)->vec4<i32>{
 if(format<2u){
  let c=codes(i);
  if(format==0u){return vec4<i32>(c);}
  return vec4<i32>(vec3<i32>(floor(vec3<f32>(signedDecode(f32(c.x)/255.0),signedDecode(f32(c.y)/255.0),signedDecode(f32(c.z)/255.0))*4095.0+0.5)),i32(c.w));
 }
 let a=source[2u*i];let b=source[2u*i+1u];
 let c=vec4<i32>(i32((a>>6u)&1023u),i32(a>>22u),i32((b>>6u)&1023u),i32(b>>22u));
 let alpha=clamp(c.w,384,894);
 if(format==2u){return vec4<i32>(c.xyz,alpha);}
 let d=vec3<f32>(c.xyz-vec3<i32>(384))/510.0;
 return vec4<i32>(vec3<i32>(floor(vec3<f32>(signedDecode(d.x),signedDecode(d.y),signedDecode(d.z))*8192.0+0.5)),alpha);
}
fn encodedWeighted(level:vec4<u32>,qy:u32,r:u32,format:u32)->vec4<i32>{
 let x=level.w>>8u;let y=qy>>8u;let p=level.w&255u;let q=qy&255u;
 let x1=min(x+1u,level.y-1u);let y1=min(y+1u,level.z-1u);
 let a=((256u-p)*(256u-q)*r+32u)/64u;
 let b=(p*(256u-q)*r+32u)/64u;
 let c=(256u-p)*r*4u-a;let d=p*r*4u-b;
 let sh=array<u32,4>(0u,4u,3u,7u)[format];let shift=vec4<u32>(sh,sh,sh,0u);
 return ((encodedTap(level.x+y*level.y+x,format)*i32(a))>>shift)+
 ((encodedTap(level.x+y*level.y+x1,format)*i32(b))>>shift)+
 ((encodedTap(level.x+y1*level.y+x,format)*i32(c))>>shift)+
 ((encodedTap(level.x+y1*level.y+x1,format)*i32(d))>>shift);
}
struct EncodedResult {code:vec4<i32>,den:vec4<u32>}
fn encodedResult(q:Query)->EncodedResult{
 let p=q.blend.z;let format=q.blend.w;
 let t=encodedWeighted(q.a,q.blend.x,64u-p,format)+encodedWeighted(q.b,q.blend.y,p,format);
 var code=(t+vec4<i32>(2048))>>vec4<u32>(12u);var den=vec4<u32>(4080u);
 if(format==1u){den=vec4<u32>(4095u,4095u,4095u,4080u);}
 if(format>=2u){
  code.w=((t.w+4096)>>13u)-3072;
  code=vec4<i32>((t.xyz+vec3<i32>(256))>>vec3<u32>(9u),code.w);
  if(format==2u){code=vec4<i32>(code.xyz-vec3<i32>(6144),code.w);den=vec4<u32>(8160u,8160u,8160u,4080u);}
  else{den=vec4<u32>(8192u,8192u,8192u,4080u);}
 }
 return EncodedResult(code.zyxw,den.zyxw);
}
fn signedFloat(code:i32,den:u32)->u32{
 return floatRatio(u32(abs(code)),den).bits|select(0u,0x80000000u,code<0);
}
fn signedHalf(code:i32,den:u32,away:bool)->u32{
 let c=u32(abs(code));let a=c*65536u;let b=(a%den)*256u;
 let q=(a/den)*256u+b/den;let r=b%den;
 var value=q24round(q,r,den);
 if(away){
  let shift=max(10u,31u-countLeadingZeros(max(q,1u)))-10u;
  let step=1u<<shift;let base=q>>shift;
  value=(base+select(0u,1u,2u*((q&(step-1u))*den+r)>=step*den))<<shift;
 }
 return halfWord(value)|select(0u,32768u,code<0);
}
// Retained public scalar output thresholds, shared with the qualified
// fixed-target output codec. They are not a spatial reconstruction.
const srgbStoreThresholds=array<u32,255>(
 956303361u,968887297u,979373569u,982518017u,984615681u,986713345u,990382209u,991431041u,
 992479873u,993528705u,995626369u,996675201u,997724033u,999033025u,999557441u,1000606273u,
 1001655105u,1002179521u,1003228353u,1004277185u,1005326017u,1006374849u,1007028321u,1007814945u,
 1008339361u,1009125985u,1009650401u,1010437025u,1010961441u,1011748065u,1012534689u,1013321313u,
 1014107937u,1014894561u,1015482481u,1015875793u,1016269105u,1016793521u,1017317937u,1017711249u,
 1018235665u,1018760081u,1019284497u,1019940017u,1020464433u,1020988849u,1021644369u,1022168785u,
 1022824305u,1023445001u,1023772761u,1024100521u,1024428281u,1024756041u,1025083801u,1025477113u,
 1025804873u,1026198185u,1026591497u,1026984809u,1027378121u,1027771433u,1028164745u,1028558057u,
 1029016921u,1029410233u,1029869097u,1030327961u,1030786825u,1031245689u,1031704553u,1031981101u,
 1032243309u,1032472741u,1032734949u,1032997157u,1033226589u,1033488797u,1033783781u,1034045989u,
 1034308197u,1034603181u,1034865389u,1035160373u,1035455357u,1035750341u,1036045325u,1036340309u,
 1036668069u,1036963053u,1037290813u,1037618573u,1037946333u,1038274093u,1038601853u,1038929613u,
 1039290149u,1039617909u,1039978445u,1040263187u,1040443455u,1040623723u,1040803991u,1041000647u,
 1041180915u,1041377571u,1041574227u,1041770883u,1041967539u,1042164195u,1042360851u,1042573895u,
 1042770551u,1042983595u,1043196639u,1043409683u,1043622727u,1043852159u,1044065203u,1044294635u,
 1044524067u,1044737111u,1044966543u,1045212363u,1045441795u,1045687615u,1045917047u,1046162867u,
 1046408687u,1046654507u,1046900327u,1047162535u,1047408355u,1047670563u,1047932771u,1048194979u,
 1048457187u,1048647698u,1048778802u,1048918100u,1049057398u,1049196696u,1049335994u,1049475292u,
 1049614590u,1049762082u,1049901380u,1050048872u,1050196364u,1050343856u,1050499542u,1050647034u,
 1050802720u,1050950212u,1051105898u,1051261584u,1051417270u,1051581150u,1051736836u,1051900716u,
 1052064596u,1052228476u,1052392356u,1052556236u,1052728310u,1052900384u,1053064264u,1053236338u,
 1053416606u,1053588680u,1053760754u,1053941022u,1054121290u,1054301558u,1054481826u,1054662094u,
 1054850556u,1055030824u,1055219286u,1055407748u,1055596210u,1055784672u,1055981328u,1056169790u,
 1056366446u,1056563102u,1056759758u,1056964608u,1057062937u,1057165362u,1057263690u,1057366115u,
 1057472637u,1057575062u,1057677487u,1057784009u,1057890531u,1057997053u,1058103575u,1058210097u,
 1058320716u,1058431335u,1058541954u,1058652573u,1058763192u,1058873811u,1058988527u,1059099146u,
 1059213862u,1059332675u,1059447391u,1059562107u,1059680920u,1059799733u,1059918546u,1060037359u,
 1060156172u,1060279082u,1060397895u,1060520805u,1060643715u,1060770722u,1060893632u,1061020639u,
 1061143549u,1061270556u,1061397563u,1061528667u,1061655674u,1061786778u,1061917882u,1062048986u,
 1062180090u,1062315291u,1062446395u,1062581596u,1062716797u,1062851998u,1062987199u,1063126497u,
 1063265795u,1063405093u,1063544391u,1063683689u,1063822987u,1063966382u,1064109777u,1064253172u,
 1064396567u,1064539962u,1064687454u,1064834946u,1064982438u,1065129930u,1065277422u,
 );
fn srgbStore(code:i32)->u32{
 let word=signedFloat(code,4095u);
 var lo=0u;var hi=255u;
 loop {if(lo>=hi){break;}let mid=(lo+hi)/2u;if(srgbStoreThresholds[mid]<=word){lo=mid+1u;}else{hi=mid;}}
 return lo;
}
// Resolve normalized source coordinates and mip selection inside WGSL;
// explicit level metadata is in texel units, not logical/output density.
struct OwnedQuery { texture:vec4<u32>, coordinate:vec4<f32> }
@group(0) @binding(3) var<storage,read> ownedLevels:array<vec4<u32>>;
@group(0) @binding(4) var<storage,read> ownedQueries:array<OwnedQuery>;
fn encodedAxis(u:f32,n:u32)->u32{
 if(u<=0.0){return 0u;}
 let limit=(n-1u)*256u;
 if(u>=1.0){return limit;}
 let bits=bitcast<u32>(u*f32(n));
 if(bits<0x3f000000u){return 0u;}
 let shift=142u-(bits>>23u);
 let mantissa=(bits&0x7fffffu)|0x800000u;
 return min(((mantissa+(1u<<(shift-1u)))>>shift)-128u,limit);
}
fn resolvedOwnedQuery(i:u32)->Query{
 let q=ownedQueries[i];let last=q.texture.y-1u;
 let l=clamp(q.coordinate.z,0.0,f32(last));
 let lod=u32(floor(unpack2x16float(pack2x16float(vec2<f32>(l,0.0))).x*64.0));
 let a=ownedLevels[q.texture.x+lod/64u];let b=ownedLevels[q.texture.x+min(lod/64u+1u,last)];
 return Query(vec4<u32>(a.xyz,encodedAxis(q.coordinate.x,a.y)),vec4<u32>(b.xyz,encodedAxis(q.coordinate.x,b.y)),
 vec4<u32>(encodedAxis(q.coordinate.y,a.z),encodedAxis(q.coordinate.y,b.z),lod%64u,q.texture.z));
}
@compute @workgroup_size(64)
fn ownedEncodedFloat(@builtin(global_invocation_id) id:vec3<u32>){
 let i=id.x;if(i>=arrayLength(&ownedQueries)){return;}
 let v=encodedResult(resolvedOwnedQuery(i));var out=vec4<u32>(0u);
 for(var j=0u;j<4u;j++){out[j]=signedFloat(v.code[j],v.den[j]);}
 output[i]=out;
}
@compute @workgroup_size(64)
fn ownedEncodedHalf(@builtin(global_invocation_id) id:vec3<u32>){
 let i=id.x;if(i>=arrayLength(&ownedQueries)){return;}
 let q=resolvedOwnedQuery(i);let v=encodedResult(q);var out=vec4<u32>(0u);
 for(var j=0u;j<4u;j++){out[j]=signedHalf(v.code[j],v.den[j],q.blend.w==3u&&j<3u);}
 output[i]=out;
}
@compute @workgroup_size(64)
fn ownedBlitByte(@builtin(global_invocation_id) id:vec3<u32>){
 let i=id.x;if(i>=arrayLength(&ownedQueries)){return;}
 let q=resolvedOwnedQuery(i);let v=encodedResult(q).code;
 if(q.blend.w==1u){output[i]=vec4<u32>(srgbStore(v.z),srgbStore(v.y),srgbStore(v.x),publicByte(u32(v.w)));}
 else{output[i]=vec4<u32>(publicByte(u32(v.z)),publicByte(u32(v.y)),publicByte(u32(v.x)),publicByte(u32(v.w)));}
}

// Existing target-derived half-code thresholds for the public XR store.
const xrStoreThresholds=array<u32,639>(
 1025u,2560u,3840u,4225u,4480u,4737u,5185u,5312u,5441u,5568u,5824u,5953u,
 6080u,6177u,6305u,6368u,6433u,6496u,6624u,6689u,6752u,6817u,6945u,7008u,
 7073u,7185u,7216u,7280u,7313u,7377u,7408u,7472u,7536u,7600u,7633u,7697u,
 7761u,7825u,7889u,7953u,8017u,8081u,8145u,8201u,8233u,8280u,8312u,8344u,
 8393u,8425u,8457u,8504u,8536u,8585u,8632u,8664u,8713u,8760u,8809u,8841u,
 8888u,8937u,8984u,9033u,9080u,9129u,9193u,9228u,9253u,9276u,9308u,9333u,
 9365u,9388u,9420u,9445u,9477u,9509u,9541u,9564u,9596u,9628u,9660u,9692u,
 9724u,9756u,9788u,9829u,9861u,9893u,9932u,9964u,10005u,10037u,10076u,10108u,
 10149u,10188u,10220u,10251u,10270u,10291u,10310u,10331u,10350u,10374u,10395u,10414u,
 10435u,10459u,10478u,10502u,10523u,10547u,10566u,10590u,10614u,10638u,10662u,10686u,
 10710u,10734u,10758u,10782u,10806u,10835u,10859u,10883u,10910u,10934u,10963u,10987u,
 11014u,11043u,11070u,11099u,11123u,11150u,11182u,11211u,11238u,11266u,11279u,11295u,
 11310u,11326u,11339u,11355u,11370u,11386u,11402u,11418u,11431u,11447u,11463u,11482u,
 11498u,11514u,11530u,11546u,11563u,11579u,11598u,11614u,11631u,11650u,11666u,11683u,
 11702u,11719u,11738u,11755u,11774u,11794u,11811u,11830u,11850u,11867u,11887u,11906u,
 11926u,11946u,11963u,11983u,12003u,12023u,12043u,12063u,12086u,12106u,12126u,12146u,
 12167u,12187u,12210u,12231u,12251u,12274u,12292u,12303u,12314u,12325u,12336u,12347u,
 12359u,12370u,12381u,12393u,12404u,12416u,12428u,12439u,12451u,12463u,12475u,12487u,
 12499u,12511u,12523u,12536u,12548u,12560u,12573u,12585u,12598u,12611u,12624u,12636u,
 12649u,12662u,12675u,12689u,12702u,12715u,12728u,12742u,12755u,12769u,12783u,12796u,
 12810u,12824u,12838u,12852u,12866u,12880u,12894u,12908u,12923u,12937u,12952u,12966u,
 12981u,12996u,13010u,13025u,13040u,13055u,13070u,13086u,13101u,13116u,13131u,13147u,
 13162u,13178u,13194u,13210u,13225u,13241u,13257u,13273u,13289u,13306u,13317u,13325u,
 13334u,13342u,13350u,13358u,13367u,13375u,13384u,13392u,13401u,13409u,13418u,13426u,
 13435u,13444u,13453u,13461u,13470u,13479u,13488u,13497u,13506u,13515u,13524u,13533u,
 13542u,13551u,13561u,13570u,13579u,13589u,13598u,13607u,13617u,13626u,13636u,13645u,
 13655u,13665u,13674u,13684u,13694u,13704u,13714u,13723u,13733u,13743u,13753u,13763u,
 13773u,13784u,13794u,13804u,13814u,13824u,13835u,13845u,13856u,13866u,13877u,13887u,
 13898u,13908u,13919u,13930u,13940u,13951u,13962u,13973u,13984u,13995u,14006u,14017u,
 14028u,14039u,14050u,14061u,14072u,14084u,14095u,14106u,14118u,14129u,14141u,14152u,
 14164u,14175u,14187u,14199u,14210u,14222u,14234u,14246u,14258u,14270u,14282u,14294u,
 14306u,14318u,14330u,14339u,14345u,14352u,14358u,14364u,14370u,14376u,14383u,14389u,
 14395u,14401u,14408u,14414u,14421u,14427u,14433u,14440u,14446u,14453u,14459u,14466u,
 14472u,14479u,14485u,14492u,14499u,14505u,14512u,14519u,14525u,14532u,14539u,14546u,
 14553u,14559u,14566u,14573u,14580u,14587u,14594u,14601u,14608u,14615u,14622u,14629u,
 14636u,14643u,14650u,14657u,14664u,14672u,14679u,14686u,14693u,14701u,14708u,14715u,
 14722u,14730u,14737u,14745u,14752u,14760u,14767u,14774u,14782u,14790u,14797u,14805u,
 14812u,14820u,14828u,14835u,14843u,14851u,14858u,14866u,14874u,14882u,14890u,14897u,
 14905u,14913u,14921u,14929u,14937u,14945u,14953u,14961u,14969u,14977u,14985u,14993u,
 15002u,15010u,15018u,15026u,15034u,15043u,15051u,15059u,15068u,15076u,15084u,15093u,
 15101u,15110u,15118u,15127u,15135u,15144u,15152u,15161u,15170u,15178u,15187u,15196u,
 15204u,15213u,15222u,15231u,15239u,15248u,15257u,15266u,15275u,15284u,15293u,15302u,
 15311u,15320u,15329u,15338u,15347u,15356u,15363u,15367u,15372u,15377u,15381u,15386u,
 15390u,15395u,15400u,15404u,15409u,15414u,15419u,15423u,15428u,15433u,15437u,15442u,
 15447u,15452u,15457u,15461u,15466u,15471u,15476u,15481u,15486u,15491u,15496u,15500u,
 15505u,15510u,15515u,15520u,15525u,15530u,15535u,15540u,15545u,15550u,15555u,15560u,
 15565u,15571u,15576u,15581u,15586u,15591u,15596u,15601u,15607u,15612u,15617u,15622u,
 15627u,15633u,15638u,15643u,15648u,15654u,15659u,15664u,15670u,15675u,15680u,15686u,
 15691u,15696u,15702u,15707u,15713u,15718u,15723u,15729u,15734u,15740u,15745u,15751u,
 15756u,15762u,15767u,15773u,15779u,15784u,15790u,15795u,15801u,15807u,15812u,15818u,
 15824u,15829u,15835u,15841u,15846u,15852u,15858u,15864u,15869u,15875u,15881u,15887u,
 15893u,15899u,15904u,15910u,15916u,15922u,15928u,15934u,15940u,15946u,15952u,15958u,
 15964u,15970u,15976u,15982u,15988u,15994u,16000u,16006u,16012u,16018u,16024u,16030u,
 16036u,16042u,16049u,
 );
fn xrSRGBStore(w:u32)->u32{
 let m=w&32767u;var lo=0u;var hi=639u;
 loop{if(lo>=hi){break;}let mid=(lo+hi)/2u;if(xrStoreThresholds[mid]<=m){lo=mid+1u;}else{hi=mid;}}
 return u32(select(384+i32(lo),max(0,384-i32(lo)),(w&32768u)!=0u))<<6u;
}
fn xrLinearStore(w:u32)->u32{
 // The admitted XR half operands have magnitude <2, hence a negative
 // binary exponent. Evaluate 384 +/- 510*half exactly in integer parts.
 let e=(w>>10u)&31u;let m=(w&1023u)+select(0u,1024u,e!=0u);
 let shift=select(24u,25u-e,e!=0u);
 let p=m*510u;let whole=p>>shift;let rem=p&((1u<<shift)-1u);
 let base=select(384+i32(whole),384-i32(whole),(w&32768u)!=0u);
 let up=2u*rem>(1u<<shift)||(2u*rem==(1u<<shift)&&(base&1)!=0);
 let code=base+select(0,select(1,-1,(w&32768u)!=0u),up);
 return u32(clamp(code,0,1023))<<6u;
}
@compute @workgroup_size(64)
fn ownedBlitXR(@builtin(global_invocation_id) id:vec3<u32>){
 let i=id.x;if(i>=arrayLength(&ownedQueries)){return;}
 let q=resolvedOwnedQuery(i);let v=encodedResult(q);var o=vec4<u32>(0u);
 for(var j=0u;j<4u;j++){
  let c=array<u32,4>(2u,1u,0u,3u)[j];let srgb=q.blend.w==3u&&c<3u;
  let w=signedHalf(v.code[c],v.den[c],srgb);
  o[j]=select(xrLinearStore(w),xrSRGBStore(w),srgb);
 }
 output[i]=o;
}
