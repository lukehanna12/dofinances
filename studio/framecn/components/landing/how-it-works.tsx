import * as React from "react";
import { CopyButton } from "@/components/copy-button";
import { SectionHeading } from "@/components/landing/section-heading";
import { highlightCode } from "@/lib/highlight-code";

// Commands are actual repository entrypoints, shown as an illustrative project workflow.
const STEPS = [
  {
    code: "npm install --no-audit --no-fund",
    description: "Install the project’s declared dependencies before assembling a preview.",
    file: "Terminal",
    language: "bash",
    title: "Prepare the project",
  },
  {
    code: "node scripts/package-studio-previews.mjs dist",
    description: "Assemble the public Studio shell and the project detail surface.",
    file: "Terminal",
    language: "bash",
    title: "Assemble the preview",
  },
  {
    code: "npm run check",
    description: "Run the repository’s regression suite before publishing changes.",
    file: "Terminal",
    language: "bash",
    title: "Verify the result",
  },
];

export const HowItWorks = () => {
  const highlighted = STEPS.map((step) =>
    highlightCode(step.code, step.language, { lineNumbers: false })
  );

  return (
    <section
      aria-labelledby="how-title"
      className="container-page pt-16 md:pt-24"
    >
      <SectionHeading id="how-title" title="How it works" />
      {/* Subgrid rows keep step numbers, titles, descriptions and code frames aligned across columns. */}
      <ol className="mt-10 grid gap-8 lg:grid-cols-3 lg:gap-x-4 lg:gap-y-0">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="flex min-w-0 flex-col lg:row-span-4 lg:grid lg:grid-rows-subgrid"
          >
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="heading-subtitle mt-2">{step.title}</h3>
            <p className="text-muted-foreground mt-2 text-sm leading-6">
              {step.description}
            </p>
            <figure
              data-rehype-pretty-code-figure=""
              className="mx-0 mt-5 flex flex-col md:mx-0 [&>div]:flex-1 [&>div>pre]:h-full"
            >
              <figcaption
                data-rehype-pretty-code-title=""
                className="flex items-center justify-between gap-2 pr-2"
              >
                <span className="truncate font-normal">{step.file}</span>
                <CopyButton
                  value={step.code}
                  tooltip="Copy code"
                  className="text-muted-foreground static size-7 bg-transparent opacity-70 hover:bg-muted hover:opacity-100 focus-visible:bg-muted focus-visible:opacity-100"
                />
              </figcaption>
              <div>{highlighted[index]}</div>
            </figure>
          </li>
        ))}
      </ol>
    </section>
  );
};
