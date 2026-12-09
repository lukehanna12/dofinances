# Studio Project Template: FrameCN detail interface

Source: shadcn-labs/framecn, revision fd22510b6a2e889145061e3c45ce118c0304bbb9 (Colosseum 00017e, MIT).

Actual upstream Frame, FrameContent, FrameHeader, Button, Badge, Tabs,
TabsList, TabsTrigger, TabsContent and copy-button implementation.
Fact rows and action treatments follow components/component-detail.tsx;
command tabs follow components/code-block-command.tsx; the section rail
follows components/app-sidebar.tsx. The marketing hero, showcase, FAQ
and unrelated icon thumbnails are no longer mounted.

Appearance adaptation: FrameCN's upstream dark palette is warm charcoal.
The project body deliberately selects the authenticated DoFinances
near-black canvas, layered neutral grays, white primary actions and 1px white
inset highlights. A single 5px muted-yellow status dot is the only accent
in the body. The non-glass hero badges are neutralized without changing
its artwork or optical rendering.
FrameCN nested geometry, typography, control sizes and gradient-shadow
recipe remain. The original glass hero, title, header, scroll controller
and navigation lifecycle remain unchanged. Content is illustrative;
commands are taken from the Studio repository.

The separate bundle is staged only in the Studio Pages artifact. Themes,
Canvas, Landing and apex do not mount it.

Typography requirements: owner-authored Colosseum utility e8a701 v1.0.0.
No eyebrow headings, decorative overlines, or monospace human prose.
Ordinal list markers use proportional tabular numerals; literal terminal
commands retain Geist Mono. Live browser assertions check effective fonts,
heading order, and the single accent element.
