import type {
  ComponentDocumentation,
  AnatomyPart,
  VariantGroup,
  ComponentState,
  ComponentProperty,
  TokenBinding,
  AccessibilityInfo,
  UsageGuidelines,
  AssumptionNote,
  ExtractionContext,
} from './types';
import { inferAccessibilityRole, inferKeyboardInteraction, inferAriaAttributes, roleUsageGuidance } from '../inference/anatomy-mapper';

// Parse naming convention: "Button/Primary/Small" → segments
function parseComponentName(name: string): string[] {
  return name.split('/').map((s) => s.trim()).filter(Boolean);
}

// Extract variant groups from component properties
function extractVariantGroups(componentProperties: Record<string, any>): VariantGroup[] {
  const groups: VariantGroup[] = [];

  for (const [key, prop] of Object.entries(componentProperties)) {
    if (prop && typeof prop === 'object') {
      // Handle VARIANT type (main variant properties)
      if (prop.type === 'VARIANT') {
        // Support both variantOptions (Figma API) and defaultValue (test/legacy)
        const values = prop.variantOptions || prop.defaultValue || [];
        if (Array.isArray(values) && values.length > 0) {
          // `name` must exactly match the key Figma uses in a variant node's
          // own `variantProperties` map (e.g. instance.variantProperties) so
          // that variant lookups by property name actually resolve — do not
          // reformat/capitalize it here.
          groups.push({
            name: key,
            values: values,
          });
        }
      }
      // Skip BOOLEAN and other types - they're not primary variants
    }
  }

  return groups;
}

// Pull the individual property values out of a variant node. Figma exposes
// them already parsed on `variantProperties` ({ state: 'focused', size: 'lg' });
// fall back to parsing the node name, which is either the variant `key=value,
// key=value` form or a hierarchical `Button/Primary/Hover` path.
function extractVariantTokens(v: any): string[] {
  const tokens: string[] = [];

  const vp = v?.variantProperties;
  if (vp && typeof vp === 'object') {
    for (const val of Object.values(vp)) {
      if (typeof val === 'string' && val.trim()) tokens.push(val.trim());
    }
  }

  const name: string = v?.name || '';
  if (name.includes('=')) {
    // "type=solid, size=lg, state=focused" → ['solid', 'lg', 'focused']
    name.split(',').forEach((pair) => {
      const val = pair.split('=')[1];
      if (val && val.trim()) tokens.push(val.trim());
    });
  } else {
    // Hierarchical "Button/Primary/Hover" → ['Button', 'Primary', 'Hover']
    parseComponentName(name).forEach((part) => tokens.push(part));
  }

  return tokens;
}

// Infer states from variant names or predefined states
function inferStates(variants: any[], componentName: string): ComponentState[] {
  const stateNames = new Set<string>();
  // Keyed by the authored variant value (lowercased). Includes the common
  // spellings designers actually use — e.g. both `focus` and `focused`,
  // `active`/`pressed`, `selected` — so matching is by value, not by which
  // property the value happens to live under.
  const predefinedStates: Record<string, string> = {
    default: 'Base appearance',
    hover: 'On pointer hover',
    focus: 'Keyboard focus state',
    focused: 'Keyboard focus state',
    active: 'Pressed or selected state',
    pressed: 'Pressed state',
    selected: 'Selected state',
    disabled: 'Non-interactive state',
    loading: 'In-progress state',
    error: 'Error state',
    readonly: 'Read-only state',
  };

  // Match each variant's property values against known state keywords.
  variants.forEach((v) => {
    extractVariantTokens(v).forEach((token) => {
      const lower = token.toLowerCase();
      if (predefinedStates[lower]) {
        stateNames.add(lower);
      }
    });
  });

  // Always include default if nothing else found
  if (stateNames.size === 0) {
    stateNames.add('default');
  }

  return Array.from(stateNames)
    .sort()
    .map((name) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      description: predefinedStates[name] || 'Custom state',
    }));
}

// Extract full physical component tree - all nested children recursively.
// `children` may be the concatenated children of several variants (see the
// call site for component sets), so de-duplication is by normalized part name
// rather than node id: the same logical part (e.g. "Label") appears once per
// variant with a different id, but should surface as a single anatomy entry.
// Unioning across variants also captures parts that only exist in some
// variants — e.g. an icon present only in the leading/trailing/icon-only
// variants but absent from the default `icon=none` variant.
function extractAnatomy(children: any[], isComponentSet: boolean = false): AnatomyPart[] {
  const anatomy: AnatomyPart[] = [];
  const processedNames = new Set<string>();

  // Recursively extract all structural nodes from the physical tree
  function extractRecursively(nodes: any[], depth: number = 0): void {
    if (!nodes || nodes.length === 0) return;

    const STRUCTURAL_TYPES = new Set(['FRAME', 'GROUP', 'INSTANCE', 'COMPONENT', 'TEXT', 'VECTOR', 'RECTANGLE', 'ELLIPSE', 'BUTTON']);

    nodes.forEach((node) => {
      if (!node || !node.name) return;

      // Skip variant instances (names contain =)
      if (node.name.includes('=')) return;

      const nameKey = node.name.trim().toLowerCase();

      if (STRUCTURAL_TYPES.has(node.type)) {
        if (!processedNames.has(nameKey)) {
          processedNames.add(nameKey);

          // Use explicit description if available, otherwise just the node name
          const description = node.description?.trim() || '';

          anatomy.push({
            name: node.name,
            description,
            nodeId: node.id,
            nodeType: node.type,
            depth,
          });
        }

        // Recurse regardless of whether this node was newly added, so parts
        // nested under an already-seen container (e.g. an icon inside a
        // Container that a previous variant also contributed) are still found.
        if (node.children && Array.isArray(node.children)) {
          extractRecursively(node.children, depth + 1);
        }
      }
    });
  }

  extractRecursively(children);
  return anatomy;
}


// Helper: Convert component property value to readable string
// For instances, tries to get the component name; for everything else, uses the raw value
function formatPropertyValue(value: any, key: string): string {
  if (value === null || value === undefined) return '';

  // String and number values (most common)
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);

  // Boolean values
  if (typeof value === 'boolean') return value ? 'true' : 'false';

  // Object values (instances from INSTANCE_SWAP)
  if (typeof value === 'object') {
    // Try to extract meaningful component name
    if (value.name && typeof value.name === 'string') return value.name;
    if (value.mainComponent && value.mainComponent.name) return value.mainComponent.name;
    if (value.component && value.component.name) return value.component.name;

    // If it's a node reference object, try to get type info
    if (value.type && typeof value.type === 'string') {
      return value.type; // e.g., "COMPONENT", "INSTANCE"
    }

    // Skip pure ID objects (just {id: "..."})
    return '';
  }

  return '';
}

// Infer properties from variant combinations
function inferProperties(variants: any[]): ComponentProperty[] {
  const properties: ComponentProperty[] = [];
  const propertyMap = new Map<string, Set<string>>();

  variants.forEach((v) => {
    if (v.componentProperties) {
      Object.entries(v.componentProperties).forEach(([key, value]) => {
        if (!propertyMap.has(key)) {
          propertyMap.set(key, new Set());
        }
        if (value !== null && value !== undefined) {
          const formatted = formatPropertyValue(value, key);
          if (formatted) {
            propertyMap.get(key)!.add(formatted);
          }
        }
      });
    }
  });

  propertyMap.forEach((values, name) => {
    const sortedValues = Array.from(values).sort();
    if (sortedValues.length > 0) {
      properties.push({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        values: sortedValues,
      });
    }
  });

  return properties;
}

// Hybrid token detection: Figma variables first, then naming convention inference
function extractTokenBindings(
  component: any,
  context: ExtractionContext
): { colors: TokenBinding[]; spacing: TokenBinding[]; typography: TokenBinding[] } {
  const bindings = {
    colors: [] as TokenBinding[],
    spacing: [] as TokenBinding[],
    typography: [] as TokenBinding[],
  };

  // Tier 1: Check for Figma bound variables
  if (component.boundVariables) {
    Object.entries(component.boundVariables).forEach(([key, value]: [string, any]) => {
      if (value && typeof value === 'object' && value.id) {
        // Look up variable name from the map, fallback to formatted ID
        let tokenName = value.id;
        if (context.variableIdToNameMap && context.variableIdToNameMap[value.id]) {
          tokenName = context.variableIdToNameMap[value.id];
        } else {
          // Format the ID as "var(id)" if no mapping found
          tokenName = `var(${value.id})`;
        }

        const binding: TokenBinding = {
          element: key,
          value: tokenName,
          isToken: true,
        };

        if (key.includes('color') || key.includes('fill')) {
          bindings.colors.push(binding);
        } else if (key.includes('padding') || key.includes('margin') || key.includes('gap')) {
          bindings.spacing.push(binding);
        } else if (key.includes('font') || key.includes('text')) {
          bindings.typography.push(binding);
        }
      }
    });
  }

  return bindings;
}

// Extract accessibility info - evidence-based observations
function extractAccessibilityInfo(
  component: any,
  category: string,
  states: ComponentState[],
  anatomy: AnatomyPart[]
): AccessibilityInfo {
  const stateNames = states.map((s) => s.name.toLowerCase());

  // Role, keyboard interaction, and ARIA attributes reuse the same
  // name/state-based inference as the other generation pipeline so both
  // stay in sync — see src/plugin/inference/anatomy-mapper.ts.
  const role = inferAccessibilityRole(component.name || '');
  const interactionClarity = inferKeyboardInteraction(role);
  const ariaAttributes = inferAriaAttributes(role, states.map((s) => s.name));

  // Contrast observation
  let contrastObservation = 'Not verified';
  if (component.fills && component.fills.length > 0) {
    contrastObservation = 'Verify color contrast at implementation time';
  }

  // Focus state observation
  if (stateNames.some((s) => s.includes('focus'))) {
    contrastObservation += ' — focus state variant detected';
  }

  return {
    role,
    ariaAttributes,
    contrast: contrastObservation,
    interactionClarity,
  };
}

// Enforce character limit on usage guideline items
function enforceCharLimit(items: string[], maxChars: number = 85): string[] {
  return items.map(item => {
    if (item.length > maxChars) {
      return item.substring(0, maxChars - 1) + '…';
    }
    return item;
  });
}

// Extract all technical specifications from component (recursive)
function extractComponentSpecs(component: any, states: ComponentState[]): {
  textElements: Array<{ name: string; fontSize: number; width: number; maxChars: number }>;
  icons: Array<{ name: string; width: number; height: number }>;
  componentSize: { width: number; height: number } | null;
  itemSpacing: number | null;
  supportedStates: string[];
} {
  const specs = {
    textElements: [] as Array<{ name: string; fontSize: number; width: number; maxChars: number }>,
    icons: [] as Array<{ name: string; width: number; height: number }>,
    componentSize: null as { width: number; height: number } | null,
    itemSpacing: null as number | null,
    supportedStates: [] as string[],
  };

  try {
    // Extract component size
    if (component.width && component.height) {
      specs.componentSize = {
        width: Math.round(component.width),
        height: Math.round(component.height),
      };
    }

    // Extract item spacing
    if (component.itemSpacing) {
      specs.itemSpacing = Math.round(component.itemSpacing);
    }

    // Recursively extract text and icon elements from all descendants (with deduplication)
    const seenTextElements = new Set<string>();
    const seenIcons = new Set<string>();

    function extractDescendants(nodes: any[]): void {
      if (!nodes || nodes.length === 0) return;

      for (const node of nodes) {
        if (!node) continue;

        const nodeName = (node.name || '').toLowerCase();
        const nodeWidth = node.width ? Math.round(node.width) : 0;
        const nodeHeight = node.height ? Math.round(node.height) : 0;
        const fontSize = node.fontSize ? Math.round(node.fontSize) : 0;

        // Extract TEXT nodes (deduplicate by name+fontSize)
        if (node.type === 'TEXT' && fontSize > 0) {
          const key = `${node.name}|${fontSize}|${nodeWidth}`;
          if (!seenTextElements.has(key)) {
            seenTextElements.add(key);
            const charWidth = fontSize * 0.55;
            const maxChars = nodeWidth > 0 ? Math.round(nodeWidth / charWidth) : 50;
            specs.textElements.push({
              name: node.name || 'Text',
              fontSize,
              width: nodeWidth,
              maxChars: Math.max(10, maxChars),
            });
          }
        }

        // Extract ICON elements (deduplicate by name+dimensions)
        if (nodeName.includes('icon') && (nodeWidth > 0 || nodeHeight > 0)) {
          const key = `${node.name}|${nodeWidth}|${nodeHeight}`;
          if (!seenIcons.has(key)) {
            seenIcons.add(key);
            specs.icons.push({
              name: node.name || 'Icon',
              width: nodeWidth || 16,
              height: nodeHeight || 16,
            });
          }
        }

        // Recurse into children
        if (node.children && Array.isArray(node.children)) {
          extractDescendants(node.children);
        }
      }
    }

    // Start recursive extraction from component children
    if (component.children && Array.isArray(component.children)) {
      extractDescendants(component.children);
    }

    // Extract supported states
    const stateNames = states.map((s: ComponentState) => (s.name || '').toLowerCase());
    if (stateNames.some((s: string) => s.includes('default'))) specs.supportedStates.push('default');
    if (stateNames.some((s: string) => s.includes('hover'))) specs.supportedStates.push('hover');
    if (stateNames.some((s: string) => s.includes('disabled') || s.includes('disable'))) specs.supportedStates.push('disabled');
    if (stateNames.some((s: string) => s.includes('press') || s.includes('active'))) specs.supportedStates.push('active');
    if (stateNames.some((s: string) => s.includes('focus'))) specs.supportedStates.push('focus');
    if (stateNames.some((s: string) => s.includes('loading') || s.includes('load'))) specs.supportedStates.push('loading');
  } catch (_) {
    // Silent fail
  }

  return specs;
}

// Build usage guidance. The Dos/Don'ts are measured strictly from what was
// actually extracted from the component (char limits, icon/component sizes,
// spacing) — no fabricated per-type boilerplate. The when-to-use / when-not-to
// -use lists are a separate, clearly-labelled tier: general principle-based
// guidance keyed off the *confidently* inferred control role (roleUsageGuidance),
// drawn from WAI-ARIA APG / Material / HIG. When the role is `unknown` the
// role-based inference is not confident, so those lists stay empty and nothing
// generic is shown (safeguard: gate on confident role detection).
function buildDynamicUsageGuidelines(component: any, states: ComponentState[]): UsageGuidelines {
  const CHAR_LIMIT = 85;
  const specs = extractComponentSpecs(component, states);
  const dos: string[] = [];
  const donts: string[] = [];

  for (const textElem of specs.textElements) {
    dos.push(`Keep ${textElem.name} within ${textElem.maxChars} characters`);
    donts.push(`Exceed ${textElem.maxChars} character limit on ${textElem.name}`);
  }
  for (const icon of specs.icons) {
    dos.push(`Maintain ${icon.width}x${icon.height}px size for ${icon.name}`);
    donts.push(`Resize ${icon.name} beyond ${icon.width}x${icon.height}px`);
  }
  if (specs.componentSize) {
    dos.push(`Never resize below ${specs.componentSize.width}x${specs.componentSize.height}px`);
  }
  if (specs.itemSpacing) {
    dos.push(`Maintain ${specs.itemSpacing}px spacing consistency`);
  }

  // General, principle-based when-to-use guidance — only for a confidently
  // detected role (never for `unknown`).
  const role = inferAccessibilityRole(component.name || '');
  const roleGuidance = role !== 'unknown' ? roleUsageGuidance(role) : null;

  return {
    whenToUse: roleGuidance?.whenToUse || [],
    whenNotToUse: roleGuidance?.whenNotToUse || [],
    dos: enforceCharLimit(dos.slice(0, 6), CHAR_LIMIT),
    donts: enforceCharLimit(donts.slice(0, 6), CHAR_LIMIT),
    guidanceRole: roleGuidance ? role : undefined,
    guidanceSources: roleGuidance?.sources,
  };
}

// Extract layout and design properties from Figma component
function extractLayoutProperties(component: any): any {
  const layout: any = {};

  // Auto Layout properties
  if (component.layoutMode && component.layoutMode !== 'NONE') {
    layout.autoLayout = {
      enabled: true,
      direction: component.layoutMode, // HORIZONTAL or VERTICAL
      spacing: component.itemSpacing ?? 0,
      padding: {
        top: component.paddingTop ?? 0,
        right: component.paddingRight ?? 0,
        bottom: component.paddingBottom ?? 0,
        left: component.paddingLeft ?? 0,
      },
      alignment: component.primaryAxisAlignItems || 'AUTO',
      justifyContent: component.primaryAxisSizingMode || 'AUTO',
    };
  }

  // Size constraints
  if (component.constraints) {
    layout.constraints = {
      horizontal: component.constraints.horizontal || 'STRETCH',
      vertical: component.constraints.vertical || 'STRETCH',
    };
  }

  // Dimensions
  if (component.width || component.height) {
    layout.dimensions = {
      width: component.width,
      height: component.height,
    };
  }

  // Fill colors
  if (component.fills && Array.isArray(component.fills) && component.fills.length > 0) {
    layout.fills = component.fills.map((fill: any) => {
      if (fill.type === 'SOLID' && fill.color) {
        const { r, g, b, a } = fill.color;
        const hex = `#${Math.round(r * 255).toString(16).padStart(2, '0')}${Math.round(g * 255).toString(16).padStart(2, '0')}${Math.round(b * 255).toString(16).padStart(2, '0')}`;
        return {
          type: 'solid',
          color: hex,
          opacity: a !== undefined ? Math.round(a * 100) : 100,
        };
      }
      return null;
    }).filter(Boolean);
  }

  // Strokes
  if (component.strokes && Array.isArray(component.strokes) && component.strokes.length > 0) {
    layout.strokes = component.strokes.map((stroke: any) => {
      if (stroke.type === 'SOLID' && stroke.color) {
        const { r, g, b, a } = stroke.color;
        const hex = `#${Math.round(r * 255).toString(16).padStart(2, '0')}${Math.round(g * 255).toString(16).padStart(2, '0')}${Math.round(b * 255).toString(16).padStart(2, '0')}`;
        return {
          type: 'solid',
          color: hex,
          width: stroke.strokeWeight || 1,
          opacity: a !== undefined ? Math.round(a * 100) : 100,
          align: stroke.strokeAlign || 'CENTER',
        };
      }
      return null;
    }).filter(Boolean);
  }

  // Corner radius
  if (component.cornerRadius) {
    layout.borderRadius = component.cornerRadius;
  }

  // Individual corner radius
  if (component.topLeftRadius || component.topRightRadius || component.bottomLeftRadius || component.bottomRightRadius) {
    layout.individualRadius = {
      topLeft: component.topLeftRadius || 0,
      topRight: component.topRightRadius || 0,
      bottomLeft: component.bottomLeftRadius || 0,
      bottomRight: component.bottomRightRadius || 0,
    };
  }

  // Effects (shadow, blur)
  if (component.effects && Array.isArray(component.effects) && component.effects.length > 0) {
    layout.effects = component.effects.map((effect: any) => ({
      type: effect.type,
      visible: effect.visible !== false,
      blurRadius: effect.radius,
      offsetX: effect.offset?.x,
      offsetY: effect.offset?.y,
      color: effect.color?.toString(),
    })).filter((e: any) => e.visible);
  }

  // Opacity
  if (component.opacity !== undefined && component.opacity < 1) {
    layout.opacity = Math.round(component.opacity * 100);
  }

  // Blend mode
  if (component.blendMode && component.blendMode !== 'PASS_THROUGH') {
    layout.blendMode = component.blendMode;
  }

  return layout;
}

// Collect assumptions made during extraction
function collectAssumptions(
  component: any,
  variants: any[],
  context: ExtractionContext
): AssumptionNote[] {
  const assumptions: AssumptionNote[] = [];

  if (variants.length === 0) {
    assumptions.push({
      category: 'Variants',
      description: 'No variants detected; component treated as single instance',
    });
  }

  const hasTokenBindings = component.boundVariables && Object.keys(component.boundVariables).length > 0;
  if (!hasTokenBindings) {
    assumptions.push({
      category: 'Tokens',
      description: 'No Figma variables bound; token values inferred from naming conventions',
    });
  }

  if (!component.description || component.description.trim() === '') {
    assumptions.push({
      category: 'Description',
      description: 'Component description not provided; using generated default',
    });
  }

  return assumptions;
}

export function extractComponentDocumentation(
  component: any,
  variants: any[],
  context: ExtractionContext,
  isComponentSet: boolean = false
): ComponentDocumentation {
  const description = component.description?.trim() || 'Figma component for application UI.';

  // For component sets, extract layout properties from first variant instead of wrapper
  const layoutPropertiesSource = isComponentSet && variants.length > 0 ? variants[0] : component;

  // Extract anatomy: for component sets, union the children of ALL variants so
  // parts that only appear in some variants (e.g. an icon present only in the
  // leading/trailing/icon-only variants) are still captured; extractAnatomy
  // de-dupes by part name. For a single component, use its own children.
  const anatomySource = isComponentSet && variants.length > 0
    ? variants.flatMap((v: any) => v.children || [])
    : (component.children || []);
  const anatomy = extractAnatomy(anatomySource, isComponentSet);
  const states = inferStates(variants, component.name);

  // Generate all variant combinations from groups
  const variantGroups = extractVariantGroups(component.componentPropertyDefinitions || {});
  const variantCombinations = generateVariantCombinations(variantGroups);

  // Get pageName from component or from context's componentIdToPageName map
  const pageName = component.pageName || context.componentIdToPageName?.[component.id];

  return {
    id: component.id,
    name: component.name,
    description,
    pageName,
    anatomy,
    variantGroups,
    variantCombinations,
    states,
    properties: inferProperties(variants),
    tokenBindings: extractTokenBindings(component, context),
    layoutProperties: extractLayoutProperties(layoutPropertiesSource),
    accessibility: extractAccessibilityInfo(component, component.name, states, anatomy),
    usage: buildDynamicUsageGuidelines(component, states),
    assumptions: collectAssumptions(component, variants, context),
  };
}

// Generate all variant combinations from variant groups
function generateVariantCombinations(groups: VariantGroup[]): string[] {
  if (groups.length === 0) return [];

  const combinations: string[] = [];

  function generateCombos(index: number, current: string[]): void {
    if (index === groups.length) {
      combinations.push(current.join(', '));
      return;
    }

    const group = groups[index];
    for (const value of group.values) {
      generateCombos(index + 1, [...current, `${group.name}=${value}`]);
    }
  }

  generateCombos(0, []);
  return combinations;
}
