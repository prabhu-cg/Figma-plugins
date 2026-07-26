# Archived: Markdown export

These files were removed from the active plugin when Documint was refocused to
a Specs-plugin-style, Figma-page-only output. They are preserved here (outside
`src/`, so they are excluded from the build and typecheck) for possible reuse.

- `renderer-markdown.ts` — originally `src/plugin/renderer/markdown.ts`
  (`renderMarkdown(manifest)` — rendered a manifest to a Markdown string).
- `markdown-generator.ts` — originally
  `src/plugin/documentation-engine/generators/markdown-generator.ts`
  (`generateMarkdown(components, foundations, includeFoundations, iconLibrary)`).

To restore: move the files back to their original paths, re-add the imports in
`src/plugin/controller.ts` and `src/plugin/documentation-engine/index.ts`, and
re-introduce the Markdown option in the UI (`GenerationOptions.exportMarkdown`,
the IdleScreen card, and the download handling in `App.tsx`).
