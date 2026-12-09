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
neutral black/gray palette and its existing 1px white inset highlights.
FrameCN nested geometry, typography, control sizes and gradient-shadow
recipe remain. The original glass hero, title, header, scroll controller
and navigation lifecycle remain unchanged. Content is illustrative;
commands are taken from the Studio repository.

The separate bundle is staged only in the Studio Pages artifact. Themes,
Canvas, Landing and apex do not mount it.
