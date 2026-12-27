# Documint: Figma Community publishing pack

Prepared 27/Dec/2026, version 1.0.0.

**Status: not ready to submit yet.** Code checks pass, but steps 1–3 under "Before you submit" need Figma desktop.

## Listing copy

**Name:** Documint

**Tagline:** Component specs, drawn on your canvas. Anatomy, properties, variants and accessibility.

**Description:**

> Documint turns a component into a spec page, right next to your design.
>
> Select a component, component set or instance, pick a type of spec and press Generate spec.
>
> **Three types of spec**
> • Overview: anatomy, properties, variants and accessibility
> • Developer handoff: adds redlines, resizing and token coverage
> • Full documentation: adds your file's foundations and every variable mode
>
> **What you get**
> • A numbered anatomy diagram with one card per part
> • A properties table and a preview of each variant
> • Accessibility guidance and text contrast checks
> • A Changes section when you regenerate after edits
>
> **Options:** switch any section on or off, theme the spec with your brand color, download JSON, and use light or dark mode.
>
> **Private:** runs inside Figma and makes no network requests.
>
> Accessibility notes are inferred from the component. Review them before shipping.

**Suggested category:** Design systems or documentation (pick from the list in the Publish dialog).

**Tags:** documentation, specs, design system, handoff, anatomy, redlines, accessibility, tokens, variants, components

**Support contact:** https://github.com/prabhu-cg/Figma-plugins/issues (the repository is public)

**Version notes:** First release.

## Assets (`publishing/assets/`)

| File | Size | Use |
|---|---|---|
| `icon-128.png` | 128 × 128 | Plugin icon |
| `cover.png` | 1920 × 1080 | Thumbnail |
| `carousel-1.png` | 1920 × 1080 | Choosing a type of spec |
| `carousel-2.png` | 1920 × 1080 | Developer handoff |
| `carousel-3.png` | 1920 × 1080 | Full documentation, dark mode |
| `carousel-4.png` | 1920 × 1080 | Settings |

The window images are browser renders of the built plugin UI with a sample selection called "Button".

**Still needed:** one or two images of a real generated spec. Add them first in the carousel; they show what people get.

## Data and security answers

- Network access: none (`"allowedDomains": ["none"]`).
- Data collected or sent: none. No analytics, accounts or API keys.
- Stored locally: the appearance choice (`figma.clientStorage`).
- Stored in the user's file: a snapshot on each documented component, used for the Changes section.
- Permissions requested: none.

## Before you submit

1. **Get a plugin ID.** `manifest.json` has a placeholder (`design-to-doc-plugin`). In Figma desktop choose Plugins → Development → New plugin, then copy the generated `id` into `manifest.json`.
2. **Test in Figma** (import `manifest.json` as a development plugin):
   - [ ] Component set with variant, boolean, text and instance-swap properties: all three types of spec
   - [ ] A lone component, and a placed instance
   - [ ] A component using a team library's variables and styles: names appear, not just hex values
   - [ ] A file with Light and Dark modes: Modes and contrast sections
   - [ ] Change the component and regenerate: Changes section appears
   - [ ] Cancel during generation: no spec is left behind
   - [ ] Download JSON and Use my brand color
   - [ ] Dark, Light and System appearance; reopen to check it is remembered
3. **Capture spec images** from that test at 1920 × 1080.
4. Turn on two-factor authentication for your Figma account (required to publish).
5. Publish from Figma desktop: Plugins → Development → your plugin → Publish. Figma reviews it before listing.

## Decide before publishing

- **Name:** "Documint" is already used by a document-generation service (documint.me). Check you are comfortable with that, or rename.
- **License:** the README says MIT, but the repository has no `LICENSE` file. Add one with the copyright name you want.
- **Playground file:** optional. Figma suggests one with a sample component.

## Validation done

- Type check, unit tests and production build pass.
- An end-to-end test generates a spec with every section on, against a fake Figma that offers only the calls allowed under `documentAccess: dynamic-page`. It is not real Figma: layout and visual output are untested by it.
- `npm audit --omit=dev`: 0 vulnerabilities.

## Figma references

- [Publish classic plugins to the Community](https://help.figma.com/hc/en-us/articles/360042293394-Publish-classic-plugins-to-the-Figma-Community)
- [Plugin and widget review guidelines](https://help.figma.com/hc/en-us/articles/360039958914-Plugin-and-widget-review-guidelines)
- [Plugin manifest](https://developers.figma.com/docs/plugins/manifest)

Check field limits and categories in the Publish dialog; they were not confirmed from Figma's documentation.
