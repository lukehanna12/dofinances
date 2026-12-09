# Studio Project Template: FrameCN source integration

Source: shadcn-labs/framecn, revision fd22510b6a2e889145061e3c45ce118c0304bbb9 (Colosseum 00017e, MIT).

The actual FrameCN React components (Frame/FrameContent/Header/Footer, Card,
Button, Badge, Accordion, SectionHeading) are used directly. The landing Hero,
Showcase, CatalogCard, HowItWorks and FAQ retain the upstream component class
strings and layout. Changes to these files are confined to project content,
local anchor navigation, the host's existing media, synchronous short command
snippets, and copy feedback without upstream analytics/portal tooltips. No
Editframe demo/pro content or generated mockup is included. The original
homepage, CSS and adapted component originals are kept under upstream/ with
their content hashes. Upstream palette, radii, typography utilities, frame and
code-frame rules are compiled using Tailwind and scoped to shadow roots.
Geist / Geist Mono variable fonts are installed from local npm assets.
The existing native section rail, hero, glass title, GPU and shell lifecycles
remain owned by Studio. The placeholder content is explicitly illustrative.

The separate Vite build is emitted into Studio's staged Pages artifact only.
Themes and the apex deployment do not import or mount it.
