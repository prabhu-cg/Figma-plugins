# Documint

**Turn a Figma component into a spec page, right next to your design.**

Select a component, component set or instance, choose a type of spec, and press **Generate spec**. Documint draws the page on your canvas, to the right of your work.

## Types of spec

| Type | Sections |
|---|---|
| Overview | Anatomy, properties and variants, accessibility |
| Developer handoff | Overview, plus redlines, resizing and token coverage |
| Full documentation | Handoff, plus foundations and variable modes |

You can switch any section on or off. Regenerating a spec adds a Changes section when something has changed.

Accessibility notes are inferred from the component and need a human review.

## Settings

- **Use my brand color:** theme the spec with a color from your file
- **Download JSON:** also save the documentation as a data file
- **Appearance:** light, dark or match Figma

## Privacy

Documint runs inside Figma and makes no network requests (`networkAccess: none`). It stores your appearance choice on your machine, and a small snapshot on each documented component (in your file) so the next spec can list changes.

## Development

```bash
npm install
npm run build      # output in dist/
npm test
npm run typecheck
```

In the Figma desktop app, choose **Plugins → Development → Import plugin from manifest** and pick `manifest.json`.

## Publishing to the monorepo

`main` holds several plugins, each in its own folder, so don't merge this branch into it. Clone the repository once to `~/Documents/Personal/.documint-monorepo`, then:

```bash
npm run publish:monorepo -- --dry-run          # preview
npm run publish:monorepo -- "Commit message"   # commit and push Documint/
```

## Support

Report problems at <https://github.com/prabhu-cg/Figma-plugins/issues>.

## License

MIT
