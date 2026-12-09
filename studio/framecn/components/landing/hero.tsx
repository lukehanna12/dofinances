import * as React from "react";
import Link from "@/components/studio-link";

import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { SITE } from "@/constants/site";

export const Hero = () => (
  <section
    aria-labelledby="framecn-overview-title"
    className="container-page flex flex-col items-center pt-8 text-center md:pt-16"
  >
    <h2 id="framecn-overview-title" className="heading-display max-w-3xl">
      {SITE.DESCRIPTION.SHORT}.
    </h2>
    <p className="text-muted-foreground mt-5 max-w-xl text-base leading-7 text-pretty md:text-lg">
      Replace this overview with the project’s purpose, capabilities and intended audience.
    </p>
    <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
      <Button
        nativeButton={false}
        render={<Link href={ROUTES.COMPONENTS} />}
        variant="secondary"
        className="rounded-full"
      >
        Explore features
      </Button>
      <Button
        nativeButton={false}
        render={<Link href={ROUTES.PRICING} />}
        variant="gradient"
        className="rounded-full"
      >
        Getting started
      </Button>
    </div>
  </section>
);
