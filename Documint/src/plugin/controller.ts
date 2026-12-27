import type { GenerationOptions, GenerationResult, ProgressStep } from '@/types/messages';
import type { RootManifest } from '@/types/schemas';
import type { RawExtractionResult } from '@/types/raw';
import { extractColorStyles, extractTextStyles, extractEffectStyles, extractGridStyles } from './extractor/styles';
import { extractColorVariables, extractSpacingVariables, extractBorderRadiusVariables, extractBorderWidthVariables } from './extractor/variables';
import { extractComponents } from './extractor/components';
import { assembleFoundations } from './assembler/foundations';
import { renderFigmaPage } from './renderer/figma-page';
import { generateComponentDocumentation } from './documentation-engine';

function buildVariableIdToNameMap(colorVariables: any[], spacingVariables: any[]): Record<string, string> {
  const map: Record<string, string> = {};

  colorVariables?.forEach((v: any) => {
    if (v.id && v.name) {
      map[v.id] = v.name;
    }
  });

  spacingVariables?.forEach((v: any) => {
    if (v.id && v.name) {
      map[v.id] = v.name;
    }
  });

  return map;
}

// Safely serialize objects using JSON round-trip to ensure only JSON-serializable data
function serializeForPostMessage(obj: any): any {
  try {
    const jsonStr = JSON.stringify(obj, (key, value) => {
      // Skip functions, symbols, and Figma objects
      if (typeof value === 'function' || typeof value === 'symbol') {
        return undefined;
      }
      // Skip very large arrays that might contain DOM or Figma refs
      if (Array.isArray(value) && value.length > 1000) {
        return undefined;
      }
      return value;
    });

    return JSON.parse(jsonStr);
  } catch (error) {
    console.error('Serialization error:', error);
    return { valid: false, error: 'Serialization failed' };
  }
}

// Resolve a raw Figma selection down to the components to document. Passes
// through COMPONENT / COMPONENT_SET as-is, and resolves an INSTANCE to its
// main component — or, when that main is a variant, to its parent
// COMPONENT_SET — so selecting a placed instance on the canvas works too.
async function resolveSelectionToComponents(selection: readonly any[]): Promise<any[]> {
  const out: any[] = [];
  const seen = new Set<string>();
  const add = (n: any) => {
    if (n && n.id && !seen.has(n.id)) {
      seen.add(n.id);
      out.push(n);
    }
  };

  for (const node of selection) {
    if (!node) continue;
    if (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') {
      add(node);
    } else if (node.type === 'INSTANCE') {
      // mainComponent is write-only under dynamic-page document access
      // (Figma's current default), so it must be read asynchronously.
      let main: any = null;
      try { main = await node.getMainComponentAsync(); } catch (_) { main = null; }
      if (main) {
        add(main.parent && main.parent.type === 'COMPONENT_SET' ? main.parent : main);
      }
    }
  }
  return out;
}

// Entry point: document the currently selected component(s) as a Figma spec
// page (Specs-plugin-style). Accepts a COMPONENT, COMPONENT_SET, or an INSTANCE
// of one; the UI keeps the Generate button disabled until something is selected.
export async function generateDocumentation(
  selection: readonly any[],
  options: GenerationOptions,
  onProgress: (step: ProgressStep, index: number, total: number) => void
): Promise<GenerationResult> {
  const componentSelection = await resolveSelectionToComponents(selection);
  if (componentSelection.length === 0) {
    throw new Error('Select a component, component set, or an instance of one to document.');
  }

  const total = 5;

  try {
    onProgress('EXTRACTING_STYLES', 0, total);
    const colorStyles = await extractColorStyles();
    const textStyles = await extractTextStyles();
    const effectStyles = await extractEffectStyles();
    const gridStyles = await extractGridStyles();

    onProgress('EXTRACTING_VARIABLES', 1, total);
    const colorVariables = await extractColorVariables();
    const spacingVariables = await extractSpacingVariables();
    const borderRadiusVariables = await extractBorderRadiusVariables();
    const borderWidthVariables = await extractBorderWidthVariables();

    onProgress('EXTRACTING_COMPONENTS', 2, total);
    const { components, variantsByComponentId } = extractComponents(componentSelection);

    const currentPage = figma.currentPage;
    if (!currentPage) {
      throw new Error('No active page in Figma');
    }

    const selectedNodeIds = componentSelection.map((n: any) => n.id as string);

    const raw: RawExtractionResult = {
      colorStyles,
      textStyles,
      effectStyles,
      gridStyles,
      colorVariables,
      typographyVariables: [],
      spacingVariables,
      borderRadiusVariables,
      borderWidthVariables,
      components,
      variantsByComponentId,
      selectedNodeIds,
      fileKey: (figma as any).fileKey ?? '',
      fileName: figma.root.name,
      pageId: currentPage.id,
      pageName: currentPage.name,
    };

    onProgress('BUILDING_SCHEMA', 3, total);
    const foundations = assembleFoundations(raw);

    const result = await generateComponentDocumentation(
      componentSelection,
      options,
      { components, variantsByComponentId, colorVariables, spacingVariables, variableIdToNameMap: buildVariableIdToNameMap(colorVariables, spacingVariables) },
      foundations
    );

    if (!result.valid) {
      throw new Error(result.error || 'Invalid selection');
    }

    // Actual variant counts from Figma
    const actualVariantCounts: Record<string, number> = {};
    componentSelection.forEach((node) => {
      actualVariantCounts[node.id] = (variantsByComponentId[node.id] || []).length;
    });

    // Compact manifest for the JSON export / UI
    const componentsForManifest = result.components?.map((comp) => {
      const sourceComponent = componentSelection.find((c) => c.name === comp.name);
      const actualVariants = sourceComponent ? (variantsByComponentId[sourceComponent.id] || []) : [];

      return {
        id: comp.name,
        name: comp.name,
        description: comp.description,
        category: 'unknown' as const,
        anatomy: comp.anatomy.map((part) => ({
          partName: part.name,
          nodeId: '',
          role: 'unknown' as const,
        })),
        variantGroups: comp.variantGroups.map((group) => ({
          property: group.name,
          type: 'variant' as const,
          values: group.values,
        })),
        variants: actualVariants.map((v) => ({
          id: v.id,
          combination: Object.fromEntries(
            Object.entries(v.componentProperties || {}).map(([key, value]: [string, any]) => [
              key,
              String(value?.value ?? value ?? ''),
            ])
          ),
          nodeId: v.id,
        })),
        states: comp.states.map((s) => s.name),
        tokenBindings: {
          colors: comp.tokenBindings.colors.map((t) => t.value),
          typography: comp.tokenBindings.typography.map((t) => t.value),
          spacing: comp.tokenBindings.spacing.map((t) => t.value),
          effects: [],
        },
        accessibilityNotes: {
          role: 'unknown' as const,
          keyboardInteraction: comp.accessibility.interactionClarity,
          ariaAttributes: [],
        },
        usageGuidelines: {
          when: comp.usage.whenToUse,
          whenNot: comp.usage.whenNotToUse,
          antiPatterns: comp.usage.donts,
        },
        doExamples: [],
        dontExamples: [],
      };
    }) || [];

    const manifest: RootManifest = {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      source: {
        fileKey: (figma as any).fileKey ?? '',
        fileName: figma.root.name,
        pageId: figma.currentPage.id,
        pageName: figma.currentPage.name,
        selectionIds: selectedNodeIds,
      },
      domains: {
        foundations: { colors: [], typography: [], spacing: [], borderRadius: [], borderWidth: [], elevation: [], grids: [] },
        components: { components: componentsForManifest },
        metadata: {
          pluginVersion: '1.0.0',
          schemaVersion: '1.0.0',
          generatedAt: new Date().toISOString(),
          source: {
            fileKey: (figma as any).fileKey ?? '',
            fileName: figma.root.name,
            selectionIds: selectedNodeIds,
          },
          counts: {
            colorTokens: 0,
            typographyTokens: 0,
            spacingTokens: 0,
            gridTokens: 0,
            components: result.components?.length || 0,
            variants: Object.values(actualVariantCounts).reduce((sum, c) => sum + c, 0),
            tokenBindings: 0,
          },
          exportFormats: ['figmaPage'],
        },
        health: {
          overallScore: 0,
          breakdown: {
            foundationsScore: 0,
            componentsScore: 0,
            tokenCoverageScore: 0,
            namingConsistencyScore: 0,
          },
          warnings: [],
          missingFields: [],
          namingPatterns: { detected: [], consistent: true, recommendation: '' },
        },
      },
    };

    // Render the Figma spec page (always — it is the plugin's output).
    onProgress('RENDERING_FIGMA_PAGE', 4, total);
    const selectedComp = componentSelection[0];
    const figmaPageId = await renderFigmaPage(result.components || [], selectedComp, foundations, {
      includeAnatomy: options.includeAnatomy,
      includeProps: options.includeProps,
      includeAccessibility: options.includeAccessibility,
      includeFoundations: options.includeFoundations,
      includeModes: options.includeModes,
      themeFromDesignSystem: options.themeFromDesignSystem,
      includeHealth: options.includeHealth,
      includeResize: options.includeResize,
      includeRedlines: options.includeRedlines,
    });

    const exports: GenerationResult['exports'] = {};
    if (figmaPageId) exports.figmaPageId = figmaPageId;
    if (options.exportDataJson) exports.json = JSON.stringify(serializeForPostMessage(manifest), null, 2);

    return {
      manifest: serializeForPostMessage(manifest),
      exports,
    };
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Unknown error during documentation generation'
    );
  }
}
