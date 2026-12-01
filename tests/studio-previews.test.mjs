import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,readdirSync,existsSync,rmSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {packageStudio,decorateEditor} from "../scripts/package-studio-previews.mjs";
test("Studio deploy contains only the requested previews and public assets",()=>{
  const dir=mkdtempSync(join(tmpdir(),"studio-package-"));
  try{
    packageStudio(dir);
    assert.deepEqual(readdirSync(dir).sort(),["404.html","_headers","_redirects","_routes.json","assets","favicon.svg","index.html","landing-page.html","project-example.html"]);
    for(const page of ["landing-page","project-example"]){
      const html=readFileSync(join(dir,page+".html"),"utf8");
      assert.ok(html.includes('data-studio-preview="'+page+'"'));
      assert.ok(html.includes('id="cta6-mosaic"'));
      assert.ok(html.includes('href="/favicon.svg"'));
      assert.ok(html.includes('id="studio-preview-toggle"'));
      assert.ok(html.includes('href="/svg-editor/"'));
    }
    assert.deepEqual(readdirSync(join(dir,"assets/project-icons")).sort(),readdirSync(new URL("../sites/_apex/assets/project-icons/",import.meta.url)).sort());
    const router=readFileSync(join(dir,"assets/public-home-transition.js"),"utf8");
    assert.ok(router.includes('if(push||path!=="/projects"'));
    const entry=readFileSync(join(dir,"assets/public-projects-entry.js"),"utf8");
    assert.ok(entry.includes('const project=projectFromPublicHash("#bootscript")'));
    assert.ok(entry.includes('const showGallery=()=>{}'));
    assert.deepEqual(JSON.parse(readFileSync(join(dir,"_routes.json"),"utf8")).include,["/login","/login/"]);
    mkdirSync(join(dir,"svg-editor"));
    writeFileSync(join(dir,"svg-editor/index.html"),'<html><head><title>SVGOMG</title></head><body>Editor</body></html>');
    decorateEditor(dir);
    assert.ok(readFileSync(join(dir,"svg-editor/index.html"),"utf8").includes('id="studio-preview-toggle"'));
    // Gulp's minifier omits optional HTML tags in the actual editor build.
    writeFileSync(join(dir,"svg-editor/index.html"),'<!doctype html><title>SVGOMG</title><main>Editor</main>');
    decorateEditor(dir);
    const minified=readFileSync(join(dir,"svg-editor/index.html"),"utf8");
    assert.match(minified,/^<!doctype html><link rel="stylesheet"/);
    assert.ok(minified.includes('id="studio-preview-toggle"'));
    assert.ok(minified.includes('<script src="/assets/studio-preview.js"></script>'));
    assert.ok(!existsSync(join(dir,"app")));
    assert.ok(!existsSync(join(dir,"gallery")));
  }finally{rmSync(dir,{recursive:true,force:true})}
});
