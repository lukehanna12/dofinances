import * as React from "react";
// Project snippets are short shell commands. Preserve upstream code-frame layout;
// the syntax content is local and does not need a server-side highlighter.
export const highlightCode=(code:string,_language:string,_options:unknown)=>(
  <pre className="overflow-x-auto p-3 font-mono text-xs leading-6"><code>{code}</code></pre>
);
