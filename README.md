# Segel — proposal site

Static marketing / proposal site for Segel. No build step, no dependencies.

## Run

```
python3 -m http.server 4173 --directory web
```

Then open <http://localhost:4173>. Any static host works — drop `web/` on
Vercel, Netlify or Firebase Hosting as-is.

## Structure

```
web/
  index.html          the whole page; SVG icon sprite at the top
  styles/
    tokens.css        every colour, font, radius, shadow and duration
    base.css          reset, typography, layout primitives
    components.css    .btn .card .pill .table .eyebrow .stat .step
    sections.css      composition + breakpoints + motion
  scripts/main.js     sticky header shading, scroll reveal
```

## Rules the code follows

- **Tokens are the only source of colour.** Nothing outside `tokens.css`
  hardcodes a hex value. Rebranding is one file.
- **Components never restyle each other.** `sections.css` places components;
  it does not reach inside them.
- **Motion is opt-out safe.** Everything respects `prefers-reduced-motion`, and
  `.reveal` only hides content when the `js` class is present, so the page is
  fully readable with JavaScript disabled.
- **Content is sourced.** Every figure comes from `Segel_Proposal_v2_2.pdf` or
  `Segel_Feature_Requirements_v2.md`. Nothing is invented — see the Sources note
  in the footer.

## Deliberate content decisions

- The stack section follows **spec §0** (Next.js PWA), not the PDF's Flutter
  line. §0 supersedes it.
- MVP / Stretch badges in the AI table match spec §6 and §8 exactly.
- The alert example carries the app's own fixed footer,
  "اتأكد من الدكتور — Confirm with your doctor", because the proposal is
  explicit that flags never read as diagnoses.
