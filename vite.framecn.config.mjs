import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {defineConfig} from "vite";
import tailwindcss from "@tailwindcss/vite";
const root=fileURLToPath(new URL(".",import.meta.url));
export default defineConfig({
  plugins:[tailwindcss()],
  publicDir:false,
  base:"/assets/framecn/",
  resolve:{alias:{"@":resolve(root,"studio/framecn")}},
  build:{
    outDir:"dist/assets/framecn",emptyOutDir:true,sourcemap:false,
    rollupOptions:{preserveEntrySignatures:"strict",input:resolve(root,"studio/framecn/entry.jsx"),
      output:{entryFileNames:"entry.js",chunkFileNames:"chunk-[hash].js",assetFileNames:"[name]-[hash][extname]"}}
  }
});
