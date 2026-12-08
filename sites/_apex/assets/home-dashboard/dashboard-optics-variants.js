// One compile per variant on the same device. The latest route, not the
// completion order, determines activation. No frame draws with a wrong pair.
export function createOpticsVariants({initial,initialPair,desired,build,activate,wake,fail}){
 const pairs=new Map([[initial,Promise.resolve(initialPair)]]),ready=new Map([[initial,initialPair]]);
 let active=initial,pending=null;
 function obtain(key){
  if(!pairs.has(key)){
   const task=Promise.resolve().then(()=>build(key)).then(pair=>{ready.set(key,pair);return pair;},error=>{pairs.delete(key);throw error;});
   pairs.set(key,task);
  }
  return pairs.get(key);
 }
 function install(key,pair){if(active!==key){activate(pair,key);active=key;}}
 async function prepare(){
  for(;;){const key=desired();try{const pair=await obtain(key);if(key===desired()){install(key,pair);return;}}catch(error){if(key===desired())throw error;}}
 }
 function ensure(){
  const key=desired();
  if(key===active)return true;
  if(ready.has(key)){install(key,ready.get(key));return true;}
  if(!pending)pending=prepare().then(()=>{pending=null;wake();},error=>{pending=null;fail(error);});
  return false;
 }
 return {ensure,prepare,prefetch:obtain,active:()=>active};
}
