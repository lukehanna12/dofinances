function once(s,a,b){if(s.split(a).length!==2)throw Error("Studio corner contract changed: "+a.slice(0,120));return s.replace(a,b);}
export function cornerRenderer(gpu){
 gpu='import {liveMosaicShader,materialLanes} from "../mosaic-states.js";\n'+gpu;
 gpu=once(gpu,'applyMosaicMaterial(applyMosaicEdits(sources[2],readMosaicEdits()),readMosaicMaterial())','liveMosaicShader(sources[2])');
 gpu=once(gpu,'const ctas=[...document.querySelectorAll(HOME_CTA_SELECTOR)].slice(0,3);','if(document.body.dataset.studioCanvas==="true")return [...document.querySelectorAll("[data-canvas-specimen],[data-studio-sidebar-toggle]")];\n    const ctas=[...document.querySelectorAll(HOME_CTA_SELECTOR)].filter(n=>getComputedStyle(n).display!=="none").slice(0,3);');
 gpu=once(gpu,'if(action)ctas.push(action);','if(action)ctas.push(action);\n      if(document.body.dataset.studioPreview==="landing-page"&&document.body.dataset.studioCanvas!=="true"&&document.body.dataset.homeLayout==="corner")ctas.push(...document.querySelectorAll("[data-studio-extra-clock]"));');
 gpu=once(gpu,'if(node?.hasAttribute("data-studio-projects-clock")||','if(node?.hasAttribute("data-studio-extra-clock")||node?.hasAttribute("data-studio-projects-clock")||');
 gpu=once(gpu,'||tile.hasAttribute("data-studio-projects-clock");','||tile.hasAttribute("data-studio-projects-clock")||tile.hasAttribute("data-studio-extra-clock");');
 gpu=once(gpu,'selectedMaterial==="clock-text"&&(node===glyphMaskOwner||node===studioClock?.owner)','selectedMaterial==="clock-text"&&(node===glyphMaskOwner||node===studioClock?.owner||extraClocks.has(node))');
 gpu=once(gpu,'const homeCtas=panes[0]?.hasAttribute("data-home-cta-glass")===true;','const homeCtas=panes[0]?.hasAttribute("data-home-cta-glass")===true||document.body.dataset.studioPreview==="landing-page"&&panes.some(n=>n.id==="dashboard-title"||n.hasAttribute("data-canvas-specimen"));');
 gpu=once(gpu,'Number.parseFloat(getComputedStyle(panes[0].parentElement).opacity)||0','Number.parseFloat(getComputedStyle(document.querySelector(".cta6-bottom-action")).opacity)||0');
 gpu=once(gpu,'let studioScreenBrand=null;','let studioScreenBrand=null;const extraClocks=new Map();let extraGroups=new Map();');
 gpu=once(gpu,'  function syncStudioProjectsClock(panes){',`  function syncExtraClocks(panes){
    if(document.body.dataset.studioPreview!=="landing-page")return;
    let changed=false;const retired=[];
    for(const [owner,clock] of extraClocks){if(!panes.includes(owner)){extraClocks.delete(owner);owner.removeAttribute("data-glass-text-ready");retired.push(clock.texture);changed=true;}}
    for(const owner of panes.filter(n=>n.hasAttribute("data-studio-extra-clock"))){
      const previous=extraClocks.get(owner);
      try{const next=syncStudioScreen(owner,previous);if(!next){owner.removeAttribute("data-glass-text-ready");if(previous){extraClocks.delete(owner);retired.push(previous.texture);changed=true;}continue;}
        extraClocks.set(owner,next);owner.dataset.glassTextReady="";
        if(previous?.texture!==next.texture){changed=true;if(previous)retired.push(previous.texture);}
      }catch(error){owner.removeAttribute("data-glass-text-ready");if(previous){extraClocks.delete(owner);retired.push(previous.texture);changed=true;}console.warn("Studio corner clock",String(error));}
    }
    if(changed)rebindGlassGroups();
    for(const texture of retired)texture.destroy();
  }
  function syncStudioProjectsClock(panes){`);
 gpu=once(gpu,'    syncStudioProjectsClock(panes);','    syncStudioProjectsClock(panes);syncExtraClocks(panes);');
 gpu=once(gpu,'    const screenClock=node===studioClock?.owner?studioClock:node===glyphMaskOwner?studioScreenBrand:null;','    const screenClock=node===studioClock?.owner?studioClock:node===glyphMaskOwner?studioScreenBrand:extraClocks.get(node);\n      if(extraClocks.has(node)){const z=projectHeadingScale(node);tileData[p+2]=screenClock.width*z;tileData[p+3]=screenClock.height*z;screenClock.receipt.slot=i;screenClock.receipt.scale=z;}');
 gpu=once(gpu,'node!==glyphMaskOwner&&node!==studioClock?.owner?0:','node!==glyphMaskOwner&&node!==studioClock?.owner&&!extraClocks.has(node)?0:');
 gpu=once(gpu,'node===studioClock?.owner?homeGroupOpacity:1','node===studioClock?.owner||extraClocks.has(node)?homeGroupOpacity:1');
 gpu=once(gpu,'owner===studioScreenBrand?.owner?studioScreenBrand:null','owner===studioScreenBrand?.owner?studioScreenBrand:extraClocks.get(owner)');
 gpu=once(gpu,'owner===studioClock?.owner?3:2','owner===studioClock?.owner?3:owner.hasAttribute("data-studio-extra-clock")?3:2');
 gpu=once(gpu,'if(node.hasAttribute("data-studio-projects-clock")||node.id==="dashboard-title"','if(node.hasAttribute("data-studio-extra-clock")||node.hasAttribute("data-studio-projects-clock")||node.id==="dashboard-title"');
 gpu=once(gpu,'        continue;\n      }\n      if(touchCtaPaint.matches&&node.hasAttribute("data-home-cta-glass"))','        if(extraClocks.has(node)){const receipt=extraClocks.get(node).receipt;receipt.glow=gain;receipt.tint=Array.from(tintData.subarray(clockSlot*4,clockSlot*4+4));if(audit.studioCornerClocks?.[node.dataset.studioExtraClock])Object.assign(audit.studioCornerClocks[node.dataset.studioExtraClock],receipt);}\n        continue;\n      }\n      if(touchCtaPaint.matches&&node.hasAttribute("data-home-cta-glass"))');
 gpu=once(gpu,'    studioClockCompositeGroup=studioClock?.texture&&compositeSceneView?','    extraGroups=new Map([...extraClocks].map(([owner,clock])=>[owner,{base:device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer,sceneView,emptyDetailView,false,clock.texture)}),composite:compositeSceneView?device.createBindGroup({layout:glassPipeline.getBindGroupLayout(0),entries:entries(globalsBuffer,compositeSceneView,emptyDetailView,false,clock.texture)}):null}]));\n    studioClockCompositeGroup=studioClock?.texture&&compositeSceneView?');
 gpu=once(gpu,'if(audit.homeCtaGlass?.count){','if(audit.homeCtaGlass){');
 gpu=once(gpu,'if(actionVisible&&!studioLateEmission){','if(!studioLateEmission)drawExtraClocks(pass,studioBrand);\n        if(actionVisible&&!studioLateEmission){');
 gpu=once(gpu,'if(actionVisible&&studioClockCompositeGroup){brand.setBindGroup','drawExtraClocks(brand,true);\n        if(actionVisible&&studioClockCompositeGroup){brand.setBindGroup');
 gpu=once(gpu,'  function render(){',`  function drawExtraClocks(pass,composite){
    for(const [owner,clock] of extraClocks){const slot=tileCount+clock.receipt.slot,group=extraGroups.get(owner)?.[composite?"composite":"base"];
      if(group&&homeVisibleRuns(slot,1).length){pass.setBindGroup(0,group);pass.draw(6,1,0,slot);}
    }
  }
  function render(){`);
 gpu=once(gpu,'    let studioClip=studioBrand', '    if(canvasStudy&&audit.canvasStudy)audit.canvasStudy.specimenVisible=Boolean(actionVisible);\n    let studioClip=studioBrand');
 gpu=once(gpu,'    if(studioClip&&actionVisible){','    if(extraClocks.size)studioClip=null;\n    if(studioClip&&actionVisible){');
 gpu=once(gpu,'      audit.authGlass=null;audit.projectGlass=null;','      audit.studioCornerClocks=Object.fromEntries([...extraClocks].map(([owner,clock])=>[owner.dataset.studioExtraClock,{...clock.receipt}]));\n      audit.authGlass=null;audit.projectGlass=null;');
 gpu=once(gpu,'studioClock?.texture?.destroy();','studioClock?.texture?.destroy();for(const clock of extraClocks.values())clock.texture.destroy();extraClocks.clear();');
 // All Studio clock records have dynamic material lanes; no change to the
 // shared shader's struct layout or other surface records.
 gpu=once(gpu,'iconData=new Float32Array(instanceCount*GLASS_ICON_FLOATS);','iconData=new Float32Array(instanceCount*GLASS_ICON_FLOATS*(document.body.dataset.studioPreview==="landing-page"?3:1));');
 gpu=once(gpu,'          if(referenceActive&&owner===glyphMaskOwner)referenceIconData.set(lanes,slot*GLASS_ICON_FLOATS);','          if(owner.__studioMosaic){const offset=instanceCount*GLASS_ICON_FLOATS+slot*40;const values=materialLanes(owner.__studioMosaic);if(owner.hasAttribute("data-studio-extra-clock")&&audit.studioCornerClocks?.[owner.dataset.studioExtraClock])audit.studioCornerClocks[owner.dataset.studioExtraClock].materialLanes=values;iconData.set(values,offset);if(continuous)referenceIconData.set(values,offset);}\n          if(referenceActive&&owner===glyphMaskOwner)referenceIconData.set(lanes,slot*GLASS_ICON_FLOATS);');
 // A Canvas specimen uses the same authored-source texture and Mosaic glyph
 // pipeline without the moving squares or their optical emission.
 gpu=once(gpu,'    const allowTrack=homeActive()&&!rendererProfile.suspendHomeTrack(document.body)&&','    const canvasStudy=document.body.dataset.studioCanvas==="true"&&document.body.dataset.canvasStudy==="specimen";\n    const allowTrack=!canvasStudy&&homeActive()&&!rendererProfile.suspendHomeTrack(document.body)&&');
 gpu=once(gpu,'const homeRuns=mosaicLayoutDirty?[]:homeVisibleRuns(0,tileCount);','const homeRuns=mosaicLayoutDirty||canvasStudy?[]:homeVisibleRuns(0,tileCount);');
 gpu=once(gpu,'if(studioBrand&&!homeCompositeActive)studioEmission.draw(underlay,"underlay");','if(studioBrand&&!homeCompositeActive&&!canvasStudy)studioEmission.draw(underlay,"underlay");');
 gpu=once(gpu,'studioEmission?.draw(pass,"display");','if(!canvasStudy)studioEmission?.draw(pass,"display");');
 gpu=once(gpu,'const studioLateEmission=studioBrand&&homeCompositeActive&&Boolean(emission.active);','const studioLateEmission=!canvasStudy&&studioBrand&&homeCompositeActive&&Boolean(emission.active);');
 gpu=once(gpu,'    audit.homeDrawCull={submitted:homeDrawCount,','    if(document.body.dataset.studioCanvas==="true")audit.canvasStudy={active:canvasStudy,backdrop:document.body.dataset.canvasBackdrop||"photo",target:document.body.dataset.canvasTarget||"action",sourceEntries:baseSourceEntries.length,drawnSquares:homeDrawCount};\n    audit.homeDrawCull={submitted:homeDrawCount,');
 return gpu;
}
