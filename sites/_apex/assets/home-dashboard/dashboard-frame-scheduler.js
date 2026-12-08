// Latest-invalidation frame gate: one submission and one coalesced wake.
export function createHomeFrameGate(wake){
  let inFlight=false,pending=false;
  return {
    defer(){if(!inFlight)return false;pending=true;return true;},
    submit(completion,onError){
      inFlight=true;
      completion.then(()=>{inFlight=false;if(pending){pending=false;wake();}},error=>{inFlight=false;pending=false;onError(error);});
    }
  };
}
