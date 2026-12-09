// FrameCN component-detail.tsx: exact fact-row, action-row, heading classes.
// FrameCN code-block-command.tsx: exact nested frame and command tab classes.
// All Frame, Button, Badge and Tabs implementations are the original source.
import * as React from "react";
import {ArrowUpRightIcon,ArrowRightIcon,ChevronRightIcon} from "lucide-react";
import {Frame,FrameContent,FrameHeader} from "@/components/ui/frame";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "@/components/ui/tabs";
import {CopyButton} from "@/components/copy-button";
import Link from "@/components/studio-link";

const summary="A reusable project detail page. Replace this overview with the project’s purpose, capabilities and intended audience.";
function Facts({title,rows}){
  return <Frame>
    {title&&<FrameHeader className="text-foreground text-sm font-medium">{title}</FrameHeader>}
    <FrameContent render={<dl/>} className="divide-y text-sm">
      {rows.map(([label,value])=><div key={label} className="flex items-center justify-between gap-4 px-3 py-2">
        <dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 text-right">{value}</dd>
      </div>)}
    </FrameContent>
  </Frame>;
}
function Panel({title,description,children}){
  return <section className="bg-card flex min-w-0 flex-col rounded-xl border framecn-panel px-4 py-5 sm:px-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-semibold tracking-[-0.02em]">{title}</h2>
        {description&&<p className="text-muted-foreground mt-2 text-sm leading-6">{description}</p>}
      </div>
    </header>
    <div className="mt-5 flex min-w-0 flex-col gap-3">{children}</div>
  </section>;
}
function Overview(){return <Panel title="Overview" description={summary}>
  <div className="flex flex-wrap items-center gap-2">
    <Button size="sm" variant="gradient" nativeButton={false} render={<Link href="#features"/>}>Explore features <ArrowRightIcon/></Button>
    <CopyButton value={summary} variant="outline" size="sm" showTooltip={false}>Copy overview</CopyButton>
  </div>
  <Facts title="Project details" rows={[
    ["Type","Project template"],["Status",<Badge variant="secondary"><span aria-hidden="true" className="framecn-status-dot"/>In review</Badge>],
    ["Environment","Web"],["Requirements","Project specific"],["Source size","Not specified"]
  ]}/>
</Panel>}
const features=[
 ["Project overview","Purpose, intended audience and scope."],
 ["Project capabilities","Primary functionality and supporting features."],
 ["Implementation","Architecture, requirements and setup instructions."],
 ["Validation","Measured performance and representative usage."]
];
function Features(){return <Panel title="Features" description="The project’s primary capabilities.">
  <Frame><FrameContent className="divide-y">
    {features.map(([name,description],i)=><div className="flex min-w-0 items-center gap-4 px-3 py-3" key={name}>
      <span className="text-muted-foreground text-xs tabular-nums">{String(i+1).padStart(2,"0")}</span>
      <div className="min-w-0 flex-1"><h3 className="text-sm font-medium">{name}</h3>
        <p className="text-muted-foreground mt-0.5 text-xs leading-5">{description}</p></div>
    </div>)}
  </FrameContent></Frame>
</Panel>}
const steps=[
 ["Prepare","Identify requirements and install declared dependencies."],
 ["Implement","Build using the documented architecture and interfaces."],
 ["Validate","Run relevant checks and review resulting behavior."]
];
function HowItWorks(){return <Panel title="How it works" description="A concise implementation sequence.">
  <Frame><FrameHeader className="text-foreground text-sm font-medium">Workflow</FrameHeader>
    <FrameContent className="divide-y">
      {steps.map(([title,description],i)=><div className="flex items-start gap-4 px-3 py-3.5" key={title}>
        <span className="bg-muted text-muted-foreground inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums">{String(i+1).padStart(2,"0")}</span>
        <div className="min-w-0"><h3 className="text-sm font-medium">{title}</h3><p className="text-muted-foreground mt-1 text-xs leading-5">{description}</p></div>
      </div>)}
    </FrameContent>
  </Frame>
  <div className="flex justify-end"><Button variant="secondary" size="sm" nativeButton={false} render={<Link href="#getting-started"/>}>Getting started <ChevronRightIcon/></Button></div>
</Panel>}
const commands={setup:"npm install --no-audit --no-fund",build:"node scripts/package-studio-previews.mjs dist",verify:"npm run check"};
function CommandPanel(){
  const [current,setCurrent]=React.useState("setup");
  return <Frame className="px-0.5 pt-0 pb-0.5 text-sm">
    <Tabs className="gap-0" onValueChange={setCurrent} value={current}>
      <FrameHeader className="h-10 min-h-0 px-2 py-0">
        <TabsList className="bg-transparent [--tabs-radius:0px] [--tabs-padding:0px] [--tabs-border-width:0px] [--tabs-item-radius:var(--radius-md)]">
          {Object.keys(commands).map(key=><TabsTrigger key={key} className="data-active:border-input data-active:bg-card h-7 border border-transparent pt-0.5 data-active:shadow-none" value={key}>{key==="setup"?"Setup":key==="build"?"Build":"Verify"}</TabsTrigger>)}
        </TabsList>
        <CopyButton className="static ms-auto size-7 bg-transparent opacity-70 hover:bg-muted hover:opacity-100 focus-visible:bg-muted focus-visible:opacity-100" value={commands[current]} tooltip="Copy command"/>
      </FrameHeader>
      <FrameContent className="overflow-x-auto">
        {Object.entries(commands).map(([key,value])=><TabsContent key={key} className="mt-0 px-4 py-3.5" value={key}>
          <pre className="whitespace-pre-wrap break-all"><code data-slot="code-block" data-language="bash" className="font-mono text-sm/none"><span className="text-muted-foreground select-none">$ </span>{value}</code></pre>
        </TabsContent>)}
      </FrameContent>
    </Tabs>
  </Frame>;
}
function GettingStarted(){return <Panel title="Getting started" description="Example commands from the Studio repository. Replace these with the actual project’s setup steps.">
  <Facts rows={[["Runtime","Node.js 22+"],["Package manager","npm"]]}/><CommandPanel/>
</Panel>}
function Performance(){return <Panel title="Performance" description="Record measured results alongside their test conditions.">
  <Frame><FrameContent className="overflow-hidden">
    <table className="w-full border-collapse text-left text-sm">
      <thead className="bg-muted/60 text-muted-foreground text-xs"><tr><th className="px-3 py-2 font-medium">Measurement</th><th className="px-3 py-2 text-right font-medium">Result</th></tr></thead>
      <tbody className="divide-y">
        {["Startup time","Rendering latency","Memory usage","Test coverage"].map(name=><tr key={name}><td className="px-3 py-2.5">{name}</td><td className="text-muted-foreground px-3 py-2.5 text-right text-xs">Not measured</td></tr>)}
      </tbody>
    </table>
  </FrameContent></Frame>
</Panel>}
const examples=[
 ["Landing Page","Public Studio landing preview.","/landing-page"],
 ["Canvas","Interactive glass and typography editor.","/canvas"],
 ["Themes","Existing shared project-detail preview.","/themes"]
];
function Examples(){return <Panel title="Examples" description="Existing Studio surfaces.">
  <Frame><FrameContent className="divide-y overflow-hidden">
    {examples.map(([name,description,href])=><a key={href} href={href} target="_blank" rel="noopener noreferrer" className="hover:bg-accent/50 flex min-w-0 items-center gap-4 px-3 py-3 transition-colors -outline-offset-2 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring">
      <div className="min-w-0 flex-1"><h3 className="text-sm font-medium">{name}</h3><p className="text-muted-foreground mt-0.5 text-xs leading-5">{description}</p></div>
      <ArrowUpRightIcon aria-hidden className="text-muted-foreground size-4 shrink-0"/>
    </a>)}
  </FrameContent></Frame>
</Panel>}
export const projectSections=[Overview,Features,HowItWorks,GettingStarted,Performance,Examples];
