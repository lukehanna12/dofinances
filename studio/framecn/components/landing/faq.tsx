import * as React from "react";
import { SectionHeading } from "@/components/landing/section-heading";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQ = [
  {question:"What belongs in a project overview?",answer:"A concise statement of the purpose, intended audience and problem the project addresses."},
  {question:"What should the feature previews show?",answer:"Representative artwork, screenshots or demos that illustrate real capabilities of the project."},
  {question:"How should implementation details be presented?",answer:"Document the actual architecture, dependencies and commands required to run or verify the project."},
  {question:"What performance information should be included?",answer:"Use measured results with their conditions, hardware and methodology. Avoid unsupported claims."},
  {question:"Can this template be used for other projects?",answer:"Yes. The contents are illustrative; replace the sample overview, metadata and examples with project-specific information."},
];

export const Faq = () => (
  <section aria-labelledby="faq-title" className="container-page section-y">
    <SectionHeading id="faq-title" title="Examples and notes" />
    <Accordion className="mx-auto mt-10 w-full max-w-3xl">
      {FAQ.map((item) => (
        <AccordionItem key={item.question} value={item.question}>
          <AccordionTrigger>{item.question}</AccordionTrigger>
          <AccordionContent>{item.answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  </section>
);
