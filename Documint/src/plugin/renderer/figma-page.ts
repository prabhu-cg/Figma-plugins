import { variableById, localCollections, preloadLookups } from '../figma-lookup';
import {
  createDocHeader,
  createDocSection,
  createPropertyGrid,
  createPropertyCards,
  createTokenChip,
  formatSpecValue,
  createPropsTable,
  createFrame,
  createText,
  createDivider,
  loadFont,
  DESIGN,
  specIconForLabel,
} from './figma-primitives';
import { renderAnatomy, renderLayoutTable, countParts } from './anatomy';
import { closestVariant } from './variants';
import { farRightPosition, type Box } from './geometry';
import {
  renderHealthSection,
  renderChangesSection,
  renderResizeSection,
  renderContrastSection,
  auditContrastSet,
  renderRedlineSection,
  buildSnapshot,
  loadSnapshot,
  saveSnapshot,
} from './figma-insights';
import { inferAnatomyRole, possibleAriaAttributes } from '../inference/anatomy-mapper';

const DOC_MIN_WIDTH = 960;
const DOC_MAX_WIDTH = 1440;
const DOC_PADDING = 48;

// Cap for the anatomy DIAGRAM only — a leader-line callout diagram can't stay
// legible past ~20 numbered badges, so beyond this the diagram annotates the
// first N parts and points readers to the full list. The list itself is NOT

// ── Utilities ─────────────────────────────────────────────────────────────────

function safeGet<T>(fn: () => T): T | undefined {
  try { return fn(); } catch (_) { return undefined; }
}

function calculateAdjacentPosition(node: any): { x: number; y: number } {
  return {
    x: (node.x || 0) + (node.width || 400) + 48,
    y: node.y || 0,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b]
    .map(c => Math.round(c * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

// ── Doc theming ───────────────────────────────────────────────────────────────
// The spec's accent (header bar, kicker, pills, badges) reads from the shared
// DESIGN.colors.primary/secondary tokens. By default these are the built-in
// brand palette; with `themeFromDesignSystem` on, the primary is derived from
// the file's own color tokens so the doc matches the design system it documents.

const BRAND_PRIMARY = { r: 0.7804, g: 0.2706, b: 0.0157 }; // #C74504
const BRAND_SECONDARY = { r: 1, g: 0.9804, b: 0.9373 };    // #FFFAEF

function hexToRgb01(hex: string): { r: number; g: number; b: number } | null {
  if (!hex) return null;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const int = parseInt(h, 16);
  return { r: ((int >> 16) & 255) / 255, g: ((int >> 8) & 255) / 255, b: (int & 255) / 255 };
}

function tintTowardWhite(c: { r: number; g: number; b: number }, amt: number) {
  return { r: c.r + (1 - c.r) * amt, g: c.g + (1 - c.g) * amt, b: c.b + (1 - c.b) * amt };
}

// Pick an accent color from the file's foundation color tokens. Prefers a token
// named like primary/brand/accent; otherwise the most saturated usable color
// (not near-white/black, has some chroma). Returns null when nothing suitable.
function deriveAccentFromFoundations(foundations: any): { r: number; g: number; b: number } | null {
  const colors = foundations?.colors;
  if (!Array.isArray(colors) || colors.length === 0) return null;

  const items = colors
    .map((t: any) => {
      const rgb = hexToRgb01(t?.value?.hex || '');
      if (!rgb) return null;
      return { rgb, name: `${t?.tokenName || ''} ${t?.label || ''}`.toLowerCase() };
    })
    .filter(Boolean) as Array<{ rgb: { r: number; g: number; b: number }; name: string }>;
  if (items.length === 0) return null;

  const chroma = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  const lightness = (c: { r: number; g: number; b: number }) => (Math.max(c.r, c.g, c.b) + Math.min(c.r, c.g, c.b)) / 2;

  const usable = items.filter((it) => {
    const l = lightness(it.rgb);
    return l > 0.12 && l < 0.9 && chroma(it.rgb) > 0.15;
  });
  const pool = usable.length ? usable : items;

  const named = pool.find((it) => /primary|brand|accent|cta|action/.test(it.name));
  if (named) return named.rgb;

  return pool.reduce((best, it) => (chroma(it.rgb) > chroma(best.rgb) ? it : best), pool[0]).rgb;
}

const colorChroma = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
const colorLightness = (c: { r: number; g: number; b: number }) => (Math.max(c.r, c.g, c.b) + Math.min(c.r, c.g, c.b)) / 2;
const isVividColor = (c: { r: number; g: number; b: number }) =>
  colorLightness(c) > 0.12 && colorLightness(c) < 0.9 && colorChroma(c) > 0.18;

// Sample the most prominent accent color from the documented component's own
// SOLID fills. This works even when the file's color tokens come from a remote
// library (so local foundations are empty) — the component still carries its
// real brand colors. Picks the vivid color that covers the most fill area.
function deriveAccentFromComponent(selectedNode: any): { r: number; g: number; b: number } | null {
  if (!selectedNode) return null;

  const tally: Array<{ c: { r: number; g: number; b: number }; area: number }> = [];
  const budget = { n: 600 };

  const visit = (node: any): void => {
    if (!node || budget.n <= 0) return;
    budget.n--;
    const fills = safeGet(() => node.fills);
    if (Array.isArray(fills)) {
      const w = safeGet(() => node.width);
      const h = safeGet(() => node.height);
      const area = typeof w === 'number' && typeof h === 'number' ? Math.max(1, w * h) : 1;
      for (const f of fills as any[]) {
        if (f && f.type === 'SOLID' && f.visible !== false && f.color && isVividColor(f.color)) {
          const c = { r: f.color.r, g: f.color.g, b: f.color.b };
          const existing = tally.find((t) => Math.abs(t.c.r - c.r) < 0.02 && Math.abs(t.c.g - c.g) < 0.02 && Math.abs(t.c.b - c.b) < 0.02);
          if (existing) existing.area += area;
          else tally.push({ c, area });
        }
      }
    }
    const children = safeGet(() => node.children);
    if (Array.isArray(children)) {
      for (const child of children as any[]) {
        if (budget.n <= 0) break;
        visit(child);
      }
    }
  };

  visit(selectedNode);
  if (tally.length === 0) return null;
  // Prefer the vivid color with the largest total fill area; break ties by chroma.
  return tally.sort((a, b) => (b.area - a.area) || (colorChroma(b.c) - colorChroma(a.c)))[0].c;
}

function applyDocTheme(foundations: any, selectedNode: any, useDesignSystem: boolean): boolean {
  let matched = false;
  let primary = BRAND_PRIMARY;
  let secondary = BRAND_SECONDARY;

  if (useDesignSystem) {
    // Component fills first (reflect the documented component's real colors,
    // and survive library-based files); then the file's own foundation tokens.
    const derived = deriveAccentFromComponent(selectedNode) || deriveAccentFromFoundations(foundations);
    if (derived) {
      primary = derived;
      secondary = tintTowardWhite(derived, 0.92); // light wash of the accent
      matched = true;
    }
  }

  DESIGN.colors.primary = primary;
  DESIGN.colors.secondary = secondary;
  return matched;
}

// Resolve fill variable name from boundVariables (returns null if not bound)
function getFillVariableName(node: any, fillIndex: number): string | null {
  try {
    const bv = safeGet(() => node.boundVariables);
    if (!bv) return null;
    const fillBindings = (bv as any).fills;
    if (!fillBindings || !Array.isArray(fillBindings)) return null;
    const binding = fillBindings[fillIndex];
    if (!binding) return null;
    const id = (binding as any).id;
    if (!id) return null;
    const variable = variableById(id);
    return variable ? variable.name : null;
  } catch (_) {
    return null;
  }
}

// Resolve stroke variable name from boundVariables (returns null if not bound)
function getStrokeVariableName(node: any, strokeIndex: number): string | null {
  try {
    const bv = safeGet(() => node.boundVariables);
    if (!bv) return null;
    const strokeBindings = (bv as any).strokes;
    if (!strokeBindings || !Array.isArray(strokeBindings)) return null;
    const binding = strokeBindings[strokeIndex];
    if (!binding) return null;
    const id = (binding as any).id;
    if (!id) return null;
    const variable = variableById(id);
    return variable ? variable.name : null;
  } catch (_) {
    return null;
  }
}

// ── Node spec extraction ──────────────────────────────────────────────────────

interface NodeSpec { label: string; value: string; }

interface NodeSpecs {
  position: NodeSpec[];
  autoLayout: NodeSpec[];
  appearance: NodeSpec[];
  typography: NodeSpec[];
}

function extractNodeSpecs(node: any): NodeSpecs {
  const position: NodeSpec[] = [];
  const autoLayout: NodeSpec[] = [];
  const appearance: NodeSpec[] = [];
  const typography: NodeSpec[] = [];

  // ── Position ─────────────────────────────────────────────────────────────
  const nx = safeGet(() => node.x);
  const ny = safeGet(() => node.y);
  if (nx !== undefined) position.push({ label: 'X', value: `${Math.round(nx as number)}` });
  if (ny !== undefined) position.push({ label: 'Y', value: `${Math.round(ny as number)}` });

  const rotation = safeGet(() => node.rotation);
  if (rotation !== undefined && Math.abs(rotation as number) > 0.01) {
    position.push({ label: 'Rotation', value: `${Math.round(rotation as number)}°` });
  }

  const constraints = safeGet(() => node.constraints);
  if (constraints) {
    const ch = (constraints as any).horizontal;
    const cv = (constraints as any).vertical;
    if (ch && ch !== 'SCALE') position.push({ label: 'Constraint H', value: String(ch).toLowerCase().replace(/_/g, ' ') });
    if (cv && cv !== 'SCALE') position.push({ label: 'Constraint V', value: String(cv).toLowerCase().replace(/_/g, ' ') });
  }

  // ── Auto Layout ───────────────────────────────────────────────────────────
  const lm = safeGet(() => node.layoutMode);
  if (lm && lm !== 'NONE') {
    autoLayout.push({ label: 'Direction', value: lm === 'HORIZONTAL' ? 'Horizontal' : 'Vertical' });

    const wrap = safeGet(() => node.layoutWrap);
    if (wrap === 'WRAP') autoLayout.push({ label: 'Wrap', value: 'Wrap' });

    // Width with sizing mode
    const wSizing = safeGet(() => node.layoutSizingHorizontal);
    const nw = safeGet(() => node.width);
    const minW = safeGet(() => node.minWidth);
    const maxW = safeGet(() => node.maxWidth);
    if (wSizing) {
      let wVal = wSizing === 'FIXED' ? `${Math.round((nw as number) ?? 0)}px` : String(wSizing).charAt(0) + String(wSizing).slice(1).toLowerCase();
      if (minW !== null && minW !== undefined) wVal += `  min ${minW}`;
      if (maxW !== null && maxW !== undefined) wVal += `  max ${maxW}`;
      autoLayout.push({ label: 'Width', value: wVal });
    } else if (nw !== undefined) {
      autoLayout.push({ label: 'Width', value: `${Math.round(nw as number)}px` });
    }

    // Height with sizing mode
    const hSizing = safeGet(() => node.layoutSizingVertical);
    const nh = safeGet(() => node.height);
    const minH = safeGet(() => node.minHeight);
    const maxH = safeGet(() => node.maxHeight);
    if (hSizing) {
      let hVal = hSizing === 'FIXED' ? `${Math.round((nh as number) ?? 0)}px` : String(hSizing).charAt(0) + String(hSizing).slice(1).toLowerCase();
      if (minH !== null && minH !== undefined) hVal += `  min ${minH}`;
      if (maxH !== null && maxH !== undefined) hVal += `  max ${maxH}`;
      autoLayout.push({ label: 'Height', value: hVal });
    } else if (nh !== undefined) {
      autoLayout.push({ label: 'Height', value: `${Math.round(nh as number)}px` });
    }

    // Alignment
    const pri = safeGet(() => node.primaryAxisAlignItems);
    const ctr = safeGet(() => node.counterAxisAlignItems);
    if (pri && typeof pri !== 'symbol') autoLayout.push({ label: 'Primary axis align', value: String(pri).toLowerCase().replace(/_/g, ' ') });
    if (ctr && typeof ctr !== 'symbol') autoLayout.push({ label: 'Counter axis align', value: String(ctr).toLowerCase().replace(/_/g, ' ') });

    // Gap
    const gap = safeGet(() => node.itemSpacing);
    if (typeof gap === 'number') autoLayout.push({ label: 'Gap', value: `${gap}px` });
    const counterGap = safeGet(() => node.counterAxisSpacing);
    if (typeof counterGap === 'number' && counterGap > 0) autoLayout.push({ label: 'Row gap', value: `${counterGap}px` });

    // Padding
    const pt = (safeGet(() => node.paddingTop) as number) ?? 0;
    const pr = (safeGet(() => node.paddingRight) as number) ?? 0;
    const pb = (safeGet(() => node.paddingBottom) as number) ?? 0;
    const pl = (safeGet(() => node.paddingLeft) as number) ?? 0;
    if (pt + pr + pb + pl > 0) {
      if (pt === pr && pr === pb && pb === pl) {
        autoLayout.push({ label: 'Padding', value: `${pt}px` });
      } else if (pt === pb && pl === pr) {
        autoLayout.push({ label: 'Padding', value: `↕ ${pt}px  ↔ ${pr}px` });
      } else {
        autoLayout.push({ label: 'Padding', value: `↑${pt}  →${pr}  ↓${pb}  ←${pl}` });
      }
    }

    const clip = safeGet(() => node.clipsContent);
    if (clip === true) autoLayout.push({ label: 'Clip content', value: 'Yes' });

  } else {
    // No auto-layout: plain dimensions
    const nw = safeGet(() => node.width);
    const nh = safeGet(() => node.height);
    if (nw !== undefined) autoLayout.push({ label: 'Width', value: `${Math.round(nw as number)}px` });
    if (nh !== undefined) autoLayout.push({ label: 'Height', value: `${Math.round(nh as number)}px` });
  }

  // ── Appearance ────────────────────────────────────────────────────────────
  // Fills (prefer variable name over raw hex)
  const fills = safeGet(() => node.fills);
  if (fills && typeof fills !== 'symbol' && Array.isArray(fills)) {
    (fills as any[]).filter((f: any) => f.visible !== false).forEach((f: any, idx: number) => {
      if (f.type === 'SOLID') {
        const varName = getFillVariableName(node, idx);
        const op = (f.opacity ?? 1) < 1 ? `  ${Math.round((f.opacity ?? 1) * 100)}%` : '';
        if (varName) {
          appearance.push({ label: 'Fill', value: `${varName}${op}` });
        } else {
          const hex = rgbToHex(f.color.r, f.color.g, f.color.b);
          appearance.push({ label: 'Fill', value: `${hex}${op}` });
        }
      } else if (typeof f.type === 'string' && f.type.includes('GRADIENT')) {
        appearance.push({ label: 'Fill', value: f.type.replace(/_/g, ' ').toLowerCase() });
      } else if (f.type === 'IMAGE') {
        appearance.push({ label: 'Fill', value: 'Image fill' });
      }
    });
  }

  // Strokes
  const strokes = safeGet(() => node.strokes);
  if (strokes && typeof strokes !== 'symbol' && Array.isArray(strokes)) {
    (strokes as any[]).filter((s: any) => s.visible !== false).forEach((s: any, idx: number) => {
      if (s.type === 'SOLID') {
        const varName = getStrokeVariableName(node, idx);
        const hex = rgbToHex(s.color.r, s.color.g, s.color.b);
        const op = (s.opacity ?? 1) < 1 ? `  ${Math.round((s.opacity ?? 1) * 100)}%` : '';
        const sw = safeGet(() => node.strokeWeight);
        const sa = safeGet(() => node.strokeAlign);
        const wPart = sw !== undefined ? `  ${Math.round(sw * 10) / 10}px` : '';
        const aPart = sa && typeof sa !== 'symbol' ? `  ${String(sa).toLowerCase()}` : '';
        const colorPart = varName ? varName : hex;
        appearance.push({ label: 'Stroke', value: `${colorPart}${op}${wPart}${aPart}` });
      }
    });
  }

  // Corner radius — name each corner explicitly instead of using arrow
  // glyphs, so the direction of every value is unambiguous.
  const cr = safeGet(() => node.cornerRadius);
  if (cr !== undefined && typeof cr === 'number' && cr > 0) {
    appearance.push({ label: 'Corner radius', value: `All corners: ${cr}px` });
  } else {
    const tl = (safeGet(() => node.topLeftRadius) as number) ?? 0;
    const tr = (safeGet(() => node.topRightRadius) as number) ?? 0;
    const brc = (safeGet(() => node.bottomRightRadius) as number) ?? 0;
    const bl = (safeGet(() => node.bottomLeftRadius) as number) ?? 0;
    const corners = [
      { name: 'Top-left', v: tl },
      { name: 'Top-right', v: tr },
      { name: 'Bottom-right', v: brc },
      { name: 'Bottom-left', v: bl },
    ].filter((c) => c.v > 0);
    if (corners.length > 0) {
      // Collapse to one line when every rounded corner shares the same value.
      const allEqual = corners.length === 4 && corners.every((c) => c.v === corners[0].v);
      const value = allEqual
        ? `All corners: ${corners[0].v}px`
        : corners.map((c) => `${c.name}: ${c.v}px`).join('\n');
      appearance.push({ label: 'Corner radius', value });
    }
  }

  // Opacity
  const opacity = safeGet(() => node.opacity);
  if (opacity !== undefined && (opacity as number) < 1) {
    appearance.push({ label: 'Opacity', value: `${Math.round((opacity as number) * 100)}%` });
  }

  // Effects
  const effects = safeGet(() => node.effects);
  if (effects && typeof effects !== 'symbol' && Array.isArray(effects)) {
    (effects as any[]).filter((e: any) => e.visible !== false).forEach((e: any) => {
      if (e.type === 'DROP_SHADOW' || e.type === 'INNER_SHADOW') {
        const lbl = e.type === 'DROP_SHADOW' ? 'Drop shadow' : 'Inner shadow';
        const r = Math.round((e.color?.r ?? 0) * 255);
        const g = Math.round((e.color?.g ?? 0) * 255);
        const b = Math.round((e.color?.b ?? 0) * 255);
        const a = Number(e.color?.a ?? 1).toFixed(2);
        appearance.push({ label: lbl, value: `${e.offset?.x ?? 0}px ${e.offset?.y ?? 0}px ${e.radius ?? 0}px  rgba(${r},${g},${b},${a})` });
      } else if (e.type === 'LAYER_BLUR') {
        appearance.push({ label: 'Blur', value: `${e.radius}px` });
      } else if (e.type === 'BACKGROUND_BLUR') {
        appearance.push({ label: 'Bg blur', value: `${e.radius}px` });
      }
    });
  }

  // Blend mode
  const blendMode = safeGet(() => node.blendMode);
  if (blendMode && typeof blendMode !== 'symbol' && blendMode !== 'NORMAL' && blendMode !== 'PASS_THROUGH') {
    appearance.push({ label: 'Blend mode', value: String(blendMode).toLowerCase().replace(/_/g, ' ') });
  }

  // ── Typography ────────────────────────────────────────────────────────────
  if (safeGet(() => node.type) === 'TEXT') {
    const fn = safeGet(() => node.fontName);
    if (fn && typeof fn !== 'symbol') {
      typography.push({ label: 'Font', value: `${(fn as any).family}  ${(fn as any).style}` });
    }
    const fs = safeGet(() => node.fontSize);
    if (fs !== undefined && typeof fs !== 'symbol') typography.push({ label: 'Size', value: `${fs}px` });
    const lh = safeGet(() => node.lineHeight);
    if (lh && typeof lh !== 'symbol') {
      const lhv = lh as any;
      if (lhv.unit === 'PIXELS') typography.push({ label: 'Line height', value: `${Math.round(lhv.value)}px` });
      else if (lhv.unit === 'PERCENT') typography.push({ label: 'Line height', value: `${Math.round(lhv.value)}%` });
      else if (lhv.unit === 'AUTO') typography.push({ label: 'Line height', value: 'Auto' });
    }
    const ls = safeGet(() => node.letterSpacing);
    if (ls && typeof ls !== 'symbol' && (ls as any).value !== 0) {
      typography.push({ label: 'Letter spacing', value: `${(ls as any).value}${(ls as any).unit === 'PIXELS' ? 'px' : '%'}` });
    }
    const td = safeGet(() => node.textDecoration);
    if (td && typeof td !== 'symbol' && td !== 'NONE') {
      typography.push({ label: 'Decoration', value: String(td).toLowerCase() });
    }
    const tc = safeGet(() => node.textCase);
    if (tc && typeof tc !== 'symbol' && tc !== 'ORIGINAL') {
      typography.push({ label: 'Transform', value: String(tc).toLowerCase().replace(/_/g, ' ') });
    }
  }

  return { position, autoLayout, appearance, typography };
}

// ── Component property definitions (all types) ────────────────────────────────

interface CompPropDef {
  key: string;        // raw property key (incl. #id suffix) — required by instance.setProperties()
  label: string;
  value: string;
  kind: string;
  values?: string[];  // possible values, for props that can be visually diffed (Variant/Boolean)
  defaultValue?: string;
}

function extractAllComponentProperties(node: any): CompPropDef[] {
  const props: CompPropDef[] = [];
  try {
    const defs = safeGet(() => node.componentPropertyDefinitions);
    if (!defs || typeof defs !== 'object') return props;

    for (const [key, def] of Object.entries(defs as Record<string, any>)) {
      const kind = def.type as string;
      const cleanKey = key.replace(/#\d+:?\d*$/g, '').replace(/_/g, ' ').trim();

      if (kind === 'VARIANT') {
        const values: string[] = def.variantOptions || [];
        props.push({ key, label: cleanKey, value: values.join('  ·  ') || '—', kind: 'Variant', values, defaultValue: def.defaultValue !== undefined ? String(def.defaultValue) : values[0] });
      } else if (kind === 'BOOLEAN') {
        const defaultVal = def.defaultValue !== undefined ? (def.defaultValue ? 'true' : 'false') : '—';
        props.push({ key, label: cleanKey, value: defaultVal, kind: 'Boolean', values: ['true', 'false'], defaultValue: defaultVal });
      } else if (kind === 'TEXT') {
        const val = def.defaultValue !== undefined ? String(def.defaultValue) : '—';
        props.push({ key, label: cleanKey, value: val || '(empty)', kind: 'Text', defaultValue: val || '(empty)' });
      } else if (kind === 'INSTANCE_SWAP') {
        const preferred: any[] = def.preferredValues || [];
        const val = preferred.length > 0
          ? preferred.map((p: any) => p.key || p.name || '—').join(', ')
          : '—';
        props.push({ key, label: cleanKey, value: val, kind: 'Instance' });
      }
    }
  } catch (_) {}
  return props;
}

// ── Property exhibits ────────────────────────────────────────────────────────
//
// For each variant option / boolean toggle: render the component with only that
// property changed, and list exactly what differs from the default — layer
// shown/hidden, fill, size, text — then outline the affected layers on the art.

const MAX_OPTIONS = 8;

/** An instance showing one option of a variant property. */
function optionInstance(defsSource: any, specSource: any, key: string, value: string): { instance: any; alsoChanged: string[] } | null {
  const variants = (Array.from(safeGet(() => defsSource.children) || []) as any[])
    .filter((c) => c.type === 'COMPONENT');
  const base = (safeGet(() => specSource.variantProperties) || {}) as Record<string, string>;
  const match = closestVariant(variants, base, key, value);
  if (!match) return null;
  try {
    return { instance: match.variant.createInstance(), alsoChanged: match.alsoChanged };
  } catch (_) {
    return null;
  }
}

/** Sizes are the one property whose names (sm, md) say nothing without numbers. */
function optionHeights(defsSource: any, specSource: any, key: string, options: string[]): string[] | null {
  const heights: string[] = [];
  for (const value of options) {
    const option = optionInstance(defsSource, specSource, key, value);
    if (!option) return null;
    heights.push(`${Math.round(option.instance.height)}px`);
    option.instance.remove();
  }
  return heights;
}

async function renderPropsSection(
  docContainer: FrameNode,
  defsSource: any,
  specSource: any,
  sectionWidth: number
): Promise<void> {
  const allProps = extractAllComponentProperties(defsSource);
  if (allProps.length === 0) return;

  const section = await createDocSection(docContainer, 'Properties', sectionWidth);
  await createPropsTable(section, allProps.map((p) => {
    if (p.kind === 'Text') return { name: p.label, options: 'Any text' };
    if (p.kind === 'Instance') return { name: p.label, options: 'Any component' };
    const values = p.kind === 'Boolean' ? ['true', 'false'] : (p.values || []);
    const heights = p.kind === 'Variant' && /size/i.test(p.label)
      ? optionHeights(defsSource, specSource, p.key, values)
      : null;
    const options = values.map((v, i) => {
      const name = p.kind === 'Boolean' ? (v === 'true' ? 'On' : 'Off') : v;
      const height = heights ? ` ${heights[i]}` : '';
      return `${name}${height}${v === p.defaultValue ? ' (default)' : ''}`;
    });
    return { name: p.label, options: options.join('  ·  ') };
  }));
}

/** Each variant property: its options side by side, changed from the default. */
async function renderVariantsSection(
  docContainer: FrameNode,
  defsSource: any,
  specSource: any,
  sectionWidth: number
): Promise<void> {
  const props = extractAllComponentProperties(defsSource)
    .filter((p) => p.kind === 'Variant' && (p.values?.length || 0) >= 2);
  if (props.length === 0 || typeof specSource?.createInstance !== 'function') return;

  const section = await createDocSection(docContainer, 'Variants', sectionWidth);
  const GAP = DESIGN.spacing.lg;

  for (const prop of props) {
    const block = createFrame(section, `Variant: ${prop.label}`, { autoLayout: true, layoutMode: 'VERTICAL', spacing: DESIGN.spacing.md });
    block.layoutSizingHorizontal = 'FILL';
    createText(block, prop.label, {
      fontSize: DESIGN.typography.sizes.lg,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';

    const made: Array<{ value: string; instance: any; alsoChanged: string[] }> = [];
    (prop.values || []).slice(0, MAX_OPTIONS).forEach((value) => {
      const option = optionInstance(defsSource, specSource, prop.key, value);
      if (option) made.push({ value, ...option });
    });
    if (made.length === 0) { block.remove(); continue; }

    // Columns and one shared scale, so options stay comparable in size.
    const maxW = Math.max(...made.map((m) => m.instance.width));
    const fits = Math.floor((sectionWidth + GAP) / (Math.max(maxW + 32, 180) + GAP));
    const cols = Math.max(1, Math.min(4, made.length, fits));
    const cardW = Math.floor((sectionWidth - GAP * (cols - 1)) / cols);
    const scale = Math.min(1, (cardW - 32) / maxW);

    const grid = createFrame(block, 'Options', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: GAP });
    grid.layoutSizingHorizontal = 'FILL';
    grid.layoutWrap = 'WRAP';
    grid.counterAxisSpacing = GAP;

    made.forEach(({ value, instance, alsoChanged }) => {
      const card = createFrame(grid, value, { width: cardW, autoLayout: true, layoutMode: 'VERTICAL', spacing: DESIGN.spacing.sm });
      const well = createFrame(card, 'Artwork', {
        autoLayout: true,
        layoutMode: 'VERTICAL',
        padding: DESIGN.spacing.lg,
        background: DESIGN.colors.background,
        cornerRadius: DESIGN.radius.md,
      });
      well.layoutSizingHorizontal = 'FILL';
      well.counterAxisAlignItems = 'CENTER';
      well.appendChild(instance);
      if (scale < 1) instance.rescale(scale);
      const name = value === prop.defaultValue ? `${value} (default)` : value;
      const note = alsoChanged.length ? ` · shown with ${alsoChanged.join(', ')}` : '';
      createText(card, name + note, {
        fontSize: DESIGN.typography.sizes.sm,
        color: DESIGN.colors.textSecondary,
        width: cardW,
      }).layoutSizingHorizontal = 'FILL';
    });
  }
}

// ── Unique token names ────────────────────────────────────────────────────────

function uniqueTokenNames(bindings: any[], limit = 6): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const t of bindings) {
    const n = (t.tokenName || t.name || t.token || '').trim();
    if (n && !seen.has(n)) { seen.add(n); result.push(n); }
    if (result.length >= limit) break;
  }
  return result;
}

// ── Positioning ──────────────────────────────────────────────────────────────

const DOC_MARGIN = 200;

// Specs always sit in a row to the far right of the page, clear of all frames.
function placeDocFarRight(currentPage: PageNode, doc: FrameNode): void {
  const others = ((currentPage.children || []) as any[]).filter((n) => n !== doc);
  const boxOf = (n: any) => safeGet(() => n.absoluteBoundingBox) as Box | undefined;
  const boxes = (list: any[]) => list.map(boxOf).filter((b): b is Box => !!b);
  const position = farRightPosition(
    boxes(others),
    boxes(others.filter((n) => String(n.name).endsWith('— Specs'))),
    DOC_MARGIN
  );
  if (!position) return;
  doc.x = position.x;
  doc.y = position.y;
}

// Bring the newly generated doc into view — without this, a doc placed
// beside a component far from the user's current scroll position (or, with
// the previous positioning logic, anywhere on the page) is effectively
// invisible until the user manually hunts for it.
function focusViewportOnDoc(page: PageNode, docContainer: FrameNode): void {
  try {
    page.selection = [docContainer];
    figma.viewport.scrollAndZoomIntoView([docContainer]);
  } catch (_) { /* viewport API unavailable in this context — skip */ }
}

// ── Main render ───────────────────────────────────────────────────────────────

// ── Foundations section ──────────────────────────────────────────────────────

// A checked option must never vanish silently: when a section has nothing to
// show, say why in a quiet note instead of omitting it.
async function renderEmptySection(
  docContainer: FrameNode,
  title: string,
  subtitle: string,
  sectionWidth: number,
  reason: string
): Promise<void> {
  const section = await createDocSection(docContainer, title, sectionWidth, subtitle);
  const box = createFrame(section, 'Empty Note', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    padding: DESIGN.spacing.lg,
    background: DESIGN.colors.background,
    cornerRadius: DESIGN.radius.md,
  });
  box.layoutSizingHorizontal = 'FILL';
  const t = createText(box, reason, {
    fontSize: DESIGN.typography.sizes.base,
    fontWeight: DESIGN.typography.weights.regular,
    color: DESIGN.colors.textSecondary,
    lineHeight: DESIGN.typography.lineHeights.base,
  });
  t.textAutoResize = 'HEIGHT';
  t.layoutSizingHorizontal = 'FILL';
}

async function renderFoundationsSection(docContainer: FrameNode, foundations: any, sectionWidth: number): Promise<void> {
  const colors = Array.isArray(foundations?.colors) ? foundations.colors : [];
  const typography = Array.isArray(foundations?.typography) ? foundations.typography : [];
  const spacingTokens = [
    ...(Array.isArray(foundations?.spacing) ? foundations.spacing : []),
    ...(Array.isArray(foundations?.borderRadius) ? foundations.borderRadius : []),
  ];

  const FOUNDATIONS_SUB = 'Colors, type and spacing tokens used by the selection.';
  if (colors.length === 0 && typography.length === 0 && spacingTokens.length === 0) {
    await renderEmptySection(
      docContainer, 'Foundations', FOUNDATIONS_SUB, sectionWidth,
      'No color, text or spacing styles or variables were found in this file. If your tokens live in a published library, they are not readable from here — define local styles or variables to see them listed.'
    );
    return;
  }

  const section = await createDocSection(docContainer, 'Foundations', sectionWidth, FOUNDATIONS_SUB);

  if (colors.length > 0) {
    createText(section, 'Colors', {
      fontSize: DESIGN.typography.sizes.sm,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    });
    const chipRow = createFrame(section, 'Color Chips', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN.spacing.sm,
    });
    chipRow.layoutSizingHorizontal = 'FILL';
    chipRow.layoutWrap = 'WRAP';
    chipRow.counterAxisSpacing = DESIGN.spacing.sm;
    for (const c of colors.slice(0, 24)) {
      await createTokenChip(chipRow, c.label || c.tokenName, c.value?.hex || '', { color: c.value?.rgb });
    }
  }

  if (typography.length > 0) {
    createText(section, 'Typography', {
      fontSize: DESIGN.typography.sizes.sm,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    });
    await createPropertyGrid(
      section,
      typography.slice(0, 24).map((t: any) => ({
        label: t.label || t.tokenName,
        value: `${t.fontFamily} ${t.fontWeight} · ${t.fontSize}/${t.lineHeight?.value ?? '—'}${t.lineHeight?.unit ?? ''}`,
      })),
      sectionWidth
    );
  }

  if (spacingTokens.length > 0) {
    createText(section, 'Spacing & Radius', {
      fontSize: DESIGN.typography.sizes.sm,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    });
    await createPropertyCards(
      section,
      spacingTokens.slice(0, 24).map((t: any) => ({
        label: t.label || t.tokenName,
        value: `${t.value}${t.unit || 'px'}`,
      }))
    );
  }
}

// ── Modes section ─────────────────────────────────────────────────────────────

async function renderModesSection(docContainer: FrameNode, specSource: any, sectionWidth: number): Promise<void> {
  try {
    const collections = localCollections();
    const collection = collections.find((c) => Array.isArray(c.modes) && c.modes.length > 1);
    const MODES_SUB = 'The same component rendered in each variable mode.';
    if (!collection || !specSource) {
      await renderEmptySection(
        docContainer, 'Modes', MODES_SUB, sectionWidth,
        'No variable collection with more than one mode (such as Light / Dark) was found in this file, so there is nothing to compare.'
      );
      return;
    }

    const section = await createDocSection(docContainer, 'Modes', sectionWidth, MODES_SUB);
    const row = createFrame(section, 'Modes Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN.spacing.lg,
    });
    row.layoutSizingHorizontal = 'FILL';
    row.layoutWrap = 'WRAP';
    row.counterAxisSpacing = DESIGN.spacing.lg;

    for (const mode of collection.modes) {
      try {
        const instance = specSource.createInstance?.();
        if (!instance) continue;

        const card = createFrame(row, `Mode: ${mode.name}`, {
          autoLayout: true,
          layoutMode: 'VERTICAL',
          spacing: 12,
          padding: 16,
          borderColor: DESIGN.colors.border,
          borderWidth: 1,
          cornerRadius: DESIGN.radius.md,
        });
        card.counterAxisAlignItems = 'CENTER';

        card.appendChild(instance);
        instance.setExplicitVariableModeForCollection(collection, mode.modeId);
        const maxW = sectionWidth - 34;
        if (instance.width > maxW) instance.rescale(maxW / instance.width);

        createText(card, mode.name, {
          fontSize: DESIGN.typography.sizes.xs,
          fontWeight: DESIGN.typography.weights.semibold,
          color: DESIGN.colors.textSecondary,
        });
      } catch (_) { /* skip this mode on error */ }
    }
  } catch (_) { /* Variable Modes API unavailable or errored — skip section */ }
}

export async function renderFigmaPage(
  components: any[],
  selectedNode?: any,
  foundations?: any,
  renderOptions?: {
    includeAnatomy?: boolean;
    includeProps?: boolean;
    includeAccessibility?: boolean;
    includeFoundations?: boolean;
    includeModes?: boolean;
    themeFromDesignSystem?: boolean;
    includeHealth?: boolean;
    includeResize?: boolean;
    includeRedlines?: boolean;
  }
): Promise<string> {
  // Fetched before drawing: under dynamic-page access these lookups are async.
  const nodesById = new Map<string, any>();
  for (const component of components || []) {
    if (component.id) nodesById.set(component.id, await figma.getNodeByIdAsync(component.id).catch(() => null));
  }
  await preloadLookups([selectedNode, ...Array.from(nodesById.values())].filter(Boolean));

  const currentPage = figma.currentPage;
  if (!currentPage) throw new Error('No active page in Figma');

  // Theme the spec's accent colors — either the built-in brand palette, or,
  // when the option is on, a primary/accent color derived from the file's own
  // color tokens (foundations). Set on every run so state never leaks between
  // generations.
  const themeMatched = applyDocTheme(foundations, selectedNode, renderOptions?.themeFromDesignSystem === true);

  await loadFont(DESIGN.typography.fontFamily, DESIGN.typography.weights.regular);
  await loadFont(DESIGN.typography.fontFamily, DESIGN.typography.weights.medium);
  await loadFont(DESIGN.typography.fontFamily, DESIGN.typography.weights.semibold);
  await loadFont(DESIGN.typography.fontFamily, DESIGN.typography.weights.bold);

  const componentName = selectedNode?.name || components?.[0]?.name || 'Component';
  const isSingleComponent = !components || components.length <= 1;
  // Widen the page for wide components so the artwork is never squeezed.
  const artNode: any = selectedNode?.type === 'COMPONENT_SET'
    ? safeGet(() => selectedNode.defaultVariant)
    : selectedNode;
  const artW = Number(safeGet(() => artNode.width)) || 0;
  const docWidth = Math.round(Math.min(DOC_MAX_WIDTH, Math.max(DOC_MIN_WIDTH, artW + DOC_PADDING * 2 + 192)));
  const sectionWidth = docWidth - DOC_PADDING * 2;

  // ── Document container ────────────────────────────────────────────────────
  const docContainer = createFrame(currentPage, `${componentName} — Specs`, {
    width: docWidth,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN.spacing.xxl,
    padding: DOC_PADDING,
    background: DESIGN.colors.white,
    cornerRadius: DESIGN.radius.lg,
  });
  placeDocFarRight(currentPage, docContainer);

  // ── Header (hero) ─────────────────────────────────────────────────────────
  // Component type becomes the eyebrow/kicker; counts become pills — folded
  // into the header instead of a separate flat metadata line.
  const firstDesc = isSingleComponent ? (components?.[0]?.description || undefined) : undefined;
  const headerMeta: { kicker?: string; tags: string[] } = { tags: [] };
  if (selectedNode?.type === 'COMPONENT_SET') {
    headerMeta.kicker = 'Component Set';
    const vc = safeGet(() => (selectedNode.children || []).length);
    if (vc) headerMeta.tags.push(`${vc} variants`);
  } else if (selectedNode?.type === 'COMPONENT') {
    headerMeta.kicker = 'Component';
  }
  if (renderOptions?.themeFromDesignSystem === true) {
    headerMeta.tags.push(themeMatched ? 'Accent from design system' : 'Default accent (no brand color found)');
  }
  const anatCount = artNode ? countParts(selectedNode) : 0;
  if (anatCount) headerMeta.tags.push(`${anatCount} anatomy part${anatCount === 1 ? '' : 's'}`);

  await createDocHeader(docContainer, componentName, firstDesc, sectionWidth, headerMeta);

  // ── Changes since the last spec ───────────────────────────────────────────
  if (isSingleComponent && selectedNode) {
    try {
      const specNode: any = selectedNode.type === 'COMPONENT_SET'
        ? (safeGet(() => selectedNode.defaultVariant) || selectedNode)
        : selectedNode;
      const defsNode: any = selectedNode.type === 'COMPONENT_SET' ? selectedNode : specNode;
      const flat = (n: any): Record<string, string> => {
        const sp = extractNodeSpecs(n);
        const o: Record<string, string> = {};
        [...sp.autoLayout, ...sp.appearance, ...sp.typography].forEach(({ label, value }) => {
          if (!['Primary axis align', 'Counter axis align', 'Clip content', 'Wrap'].includes(label)) o[label] = formatSpecValue(value);
        });
        return o;
      };
      const snap = buildSnapshot(selectedNode, specNode, extractAllComponentProperties(defsNode), flat);
      await renderChangesSection(docContainer, loadSnapshot(selectedNode), snap, sectionWidth);
      saveSnapshot(selectedNode, snap);
    } catch (_) { /* change tracking is best-effort */ }
  }

  // ── Foundations ───────────────────────────────────────────────────────────
  if (renderOptions?.includeFoundations !== false && foundations) {
    try {
      await renderFoundationsSection(docContainer, foundations, sectionWidth);
    } catch (_) { /* skip on error */ }
  }

  if (!components || components.length === 0) {
    placeDocFarRight(currentPage, docContainer);
    focusViewportOnDoc(currentPage, docContainer);
    return currentPage.id;
  }

  const specSource: any = selectedNode
    ? (selectedNode.type === 'COMPONENT_SET'
        ? (safeGet(() => selectedNode.defaultVariant) || selectedNode)
        : selectedNode)
    : null;

  // Section toggles (default on when unspecified). The three core sections
  // below default checked in the UI; Foundations/Modes default off.
  const includeAnatomy = renderOptions?.includeAnatomy !== false;
  const includeProps = renderOptions?.includeProps !== false;
  const includeAccessibility = renderOptions?.includeAccessibility !== false;

  // ── 1. Anatomy ─────────────────────────────────────────────────────────────
  if (includeAnatomy && isSingleComponent && selectedNode) {
    const anatomySection = await createDocSection(docContainer, 'Anatomy', sectionWidth, 'Every part of this component, with optional parts switched on. Numbers match the cards.');
    try {
      renderAnatomy(anatomySection, selectedNode, sectionWidth, extractNodeSpecs);
    } catch (_) { anatomySection.remove(); }
  }

  // ── 2. Properties, then what the variants look like ─────────────────────
  if (includeProps && specSource) {
    // Definitions live on the component set (a variant child can't report them).
    const defsSource = selectedNode?.type === 'COMPONENT_SET' ? selectedNode : specSource;
    try {
      await renderPropsSection(docContainer, defsSource, specSource, sectionWidth);
      await renderVariantsSection(docContainer, defsSource, specSource, sectionWidth);
    } catch (_) { /* properties are best-effort */ }
  }

  // ── 2b. Modes (variable-mode side-by-side previews) ─────────────────────────
  if (renderOptions?.includeModes === true && isSingleComponent && specSource) {
    await renderModesSection(docContainer, specSource, sectionWidth);
  }

  // ── 4. Layout and style of the component itself ──────────────────────────
  if (specSource) {
    const { autoLayout, appearance } = extractNodeSpecs(specSource);
    const styleSection = await createDocSection(docContainer, 'Layout and style', sectionWidth);
    let tabled = false;
    try { tabled = renderLayoutTable(styleSection, selectedNode, extractNodeSpecs); } catch (_) { /* optional */ }
    const layout = tabled ? [] : autoLayout.filter((r) => ['Width', 'Height', 'Gap', 'Padding'].includes(r.label));
    const rows = layout.concat(appearance);
    if (rows.length > 0) {
      await createPropertyCards(styleSection, rows.map((r) => ({ label: r.label, value: r.value, icon: specIconForLabel(r.label) })), true);
    } else if (!tabled) {
      styleSection.remove();
    }
  }

  // ── Insights: token coverage, resizing, redlines ──────────────────────────
  if (specSource && isSingleComponent) {
    if (renderOptions?.includeHealth !== false) {
      try { await renderHealthSection(docContainer, specSource, foundations, sectionWidth); } catch (_) { /* optional */ }
    }
    if (renderOptions?.includeResize === true) {
      try { await renderResizeSection(docContainer, specSource, sectionWidth); } catch (_) { /* optional */ }
    }
    if (renderOptions?.includeRedlines === true) {
      try { await renderRedlineSection(docContainer, specSource, sectionWidth); } catch (_) { /* optional */ }
    }
  }

  // Contrast is audited once: a one-line summary goes in Accessibility, the
  // full table closes the document.
  let contrastAudit: ReturnType<typeof auditContrastSet> = null;
  if (includeAccessibility && specSource && isSingleComponent) {
    try { contrastAudit = auditContrastSet(selectedNode, specSource); } catch (_) { contrastAudit = null; }
  }

  // ── Per-component sections ────────────────────────────────────────────────
  for (const component of components) {
    const contentParent = isSingleComponent
      ? docContainer
      : await createDocSection(docContainer, component.name, sectionWidth);

    if (!isSingleComponent && component.description) {
      const t = createText(contentParent, component.description, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textSecondary,
        width: sectionWidth,
      });
      t.layoutSizingHorizontal = 'FILL';
    }

    // ── 5. Anatomy (single components render theirs above) ──────────────────
    if (includeAnatomy && !isSingleComponent && component.id) {
      const node = safeGet(() => nodesById.get(component.id));
      if (node) {
        const anatomySection = await createDocSection(contentParent, 'Anatomy', sectionWidth);
        try {
          renderAnatomy(anatomySection, node, sectionWidth, extractNodeSpecs);
        } catch (_) { anatomySection.remove(); }
      }
    }

    // ── 5b. Modes (per component; capped so large multi-component docs don't balloon) ──
    if (renderOptions?.includeModes === true && !isSingleComponent && components.length <= 12 && component.id) {
      try {
        const compNode = safeGet(() => nodesById.get(component.id));
        const compSpecSource = compNode
          ? ((compNode as any).type === 'COMPONENT_SET'
              ? (safeGet(() => (compNode as any).defaultVariant) || compNode)
              : compNode)
          : null;
        if (compSpecSource) await renderModesSection(contentParent, compSpecSource, sectionWidth);
      } catch (_) { /* skip on error */ }
    }

    // ── 6. Design Tokens ──────────────────────────────────────────────────────
    const bindings = component.tokenBindings;
    if (bindings && !includeAnatomy) {
      const colorB: any[] = bindings.colors || [];
      const typoB: any[] = bindings.typography || [];
      const spacingB: any[] = bindings.spacing || [];
      const effectB: any[] = bindings.effects || [];
      const total = colorB.length + typoB.length + spacingB.length + effectB.length;

      if (total > 0) {
        const tokenSection = await createDocSection(contentParent, 'Design Tokens', sectionWidth);
        const tokenProps: Array<{ label: string; value: string }> = [];

        if (colorB.length > 0) {
          tokenProps.push({ label: `Color (${colorB.length})`, value: uniqueTokenNames(colorB).join('\n') || `${colorB.length} bindings` });
        }
        if (typoB.length > 0) {
          tokenProps.push({ label: `Typography (${typoB.length})`, value: uniqueTokenNames(typoB).join('\n') || `${typoB.length} bindings` });
        }
        if (spacingB.length > 0) {
          tokenProps.push({ label: `Spacing (${spacingB.length})`, value: uniqueTokenNames(spacingB).join('\n') || `${spacingB.length} bindings` });
        }
        if (effectB.length > 0) {
          tokenProps.push({ label: `Effects (${effectB.length})`, value: uniqueTokenNames(effectB).join('\n') || `${effectB.length} bindings` });
        }

        await createPropertyGrid(tokenSection, tokenProps, sectionWidth);
      }
    }

    // ── 7. Component Specifications ────────────────────────────────────────────
    // Extract technical specs from component for display
    function extractDisplaySpecs(comp: any): Array<{ label: string; value: string }> {
      const displaySpecs: Array<{ label: string; value: string }> = [];

      try {
        // Get component dimensions
        if (comp.width && comp.height) {
          displaySpecs.push({ label: 'Component size', value: `${Math.round(comp.width)}×${Math.round(comp.height)}px` });
        }

        // Get spacing
        if (comp.itemSpacing) {
          displaySpecs.push({ label: 'Item spacing', value: `${Math.round(comp.itemSpacing)}px` });
        }

        // Extract text elements with specs
        const textElements: Array<{ name: string; fontSize: number; width: number }> = [];
        const seenText = new Set<string>();

        function findTextNodes(nodes: any[]): void {
          if (!nodes) return;
          for (const node of nodes) {
            if (node && node.type === 'TEXT' && node.fontSize) {
              const key = `${node.name}|${node.fontSize}`;
              if (!seenText.has(key)) {
                seenText.add(key);
                textElements.push({
                  name: node.name || 'Text',
                  fontSize: Math.round(node.fontSize),
                  width: node.width ? Math.round(node.width) : 200,
                });
              }
            }
            if (node && node.children) findTextNodes(node.children);
          }
        }

        if (comp.children) findTextNodes(comp.children);

        for (const textElem of textElements) {
          const charWidth = textElem.fontSize * 0.55;
          const maxChars = Math.round(textElem.width / charWidth);
          displaySpecs.push({
            label: textElem.name,
            value: `${textElem.fontSize}px, ~${maxChars} characters`,
          });
        }

        // Extract icon elements with specs
        const iconElements: Array<{ name: string; width: number; height: number }> = [];
        const seenIcons = new Set<string>();

        function findIconNodes(nodes: any[]): void {
          if (!nodes) return;
          for (const node of nodes) {
            if (node && node.name && node.name.toLowerCase().includes('icon') && (node.width || node.height)) {
              const key = `${node.name}|${node.width}|${node.height}`;
              if (!seenIcons.has(key)) {
                seenIcons.add(key);
                iconElements.push({
                  name: node.name,
                  width: node.width ? Math.round(node.width) : 16,
                  height: node.height ? Math.round(node.height) : 16,
                });
              }
            }
            if (node && node.children) findIconNodes(node.children);
          }
        }

        if (comp.children) findIconNodes(comp.children);

        for (const icon of iconElements) {
          displaySpecs.push({
            label: icon.name,
            value: `${icon.width}×${icon.height}px`,
          });
        }

        // Get states from component variants
        if (comp.variants && Object.keys(comp.variants).length > 0) {
          const stateNames = Object.keys(comp.variants)
            .map((name: string) => name.split('/')[0])
            .filter((name: string, index: number, self: string[]) => name && !name.includes('=') && self.indexOf(name) === index)
            .slice(0, 6);
          if (stateNames.length > 0) {
            displaySpecs.push({ label: 'Supported states', value: stateNames.join(', ') });
          }
        }
      } catch (_) {
        // Silent fail
      }

      return displaySpecs;
    }

    const specDetails = extractDisplaySpecs(component);
    if (specDetails.length > 0 && !includeAnatomy) {
      const specSection = await createDocSection(contentParent, 'Component Specifications', sectionWidth);
      await createPropertyGrid(specSection, specDetails, sectionWidth);
    }

    // ── 8. Usage ───────────────────────────────────────────────────────────────
    // Only rendered when real usage guidance was extracted from the file —
    // no generic per-component-type boilerplate is fabricated as a fallback.
    const guidelines = component.usageGuidelines || component.usage;
    const whenToUse: string[] = (guidelines?.when || guidelines?.whenToUse || []).slice(0, 12);
    const whenNotToUse: string[] = (guidelines?.whenNot || guidelines?.whenNotToUse || []).slice(0, 12);
    const guidanceRole: string | undefined = guidelines?.guidanceRole;
    const guidanceSources: string | undefined = guidelines?.guidanceSources;

    if (whenToUse.length > 0 || whenNotToUse.length > 0) {
    const guidelineSection = await createDocSection(contentParent, 'Usage', sectionWidth);

    // Provenance caption — make clear this is general, category-level guidance
    // for the inferred role, not measured facts about this specific component.
    if (guidanceRole) {
      const caption = createText(
        guidelineSection,
        `General guidance for ${guidanceRole} components — not derived from this file`,
        {
          fontSize: DESIGN.typography.sizes.xs,
          fontWeight: DESIGN.typography.weights.medium,
          color: DESIGN.colors.textSecondary,
        }
      );
      caption.textAutoResize = 'HEIGHT';
      caption.layoutSizingHorizontal = 'FILL';
    }

    const columnsRow = createFrame(guidelineSection, 'Usage Columns', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN.spacing.md,
    });
    columnsRow.layoutSizingHorizontal = 'FILL';

    const doCol = createFrame(columnsRow, 'Do', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: DESIGN.spacing.xs,
      padding: DESIGN.spacing.md,
      background: { r: 0.94, g: 0.99, b: 0.96 },
      borderColor: DESIGN.colors.success,
      borderWidth: 1,
      cornerRadius: DESIGN.radius.sm,
    });
    doCol.layoutSizingHorizontal = 'FILL';
    createText(doCol, '✓  When to use', { fontSize: DESIGN.typography.sizes.sm, fontWeight: DESIGN.typography.weights.semibold, color: DESIGN.colors.success });
    for (const item of whenToUse) {
      if (item) {
        const t = createText(doCol, `• ${item}`, { fontSize: DESIGN.typography.sizes.xs, fontWeight: DESIGN.typography.weights.regular, color: DESIGN.colors.text });
        t.textAutoResize = 'HEIGHT';
        t.layoutSizingHorizontal = 'FILL';
        t.layoutSizingVertical = 'HUG';
      }
    }

    const dontCol = createFrame(columnsRow, 'Dont', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: DESIGN.spacing.xs,
      padding: DESIGN.spacing.md,
      background: { r: 1, g: 0.94, b: 0.94 },
      borderColor: { r: 0.9, g: 0.2, b: 0.2 },
      borderWidth: 1,
      cornerRadius: DESIGN.radius.sm,
    });
    dontCol.layoutSizingHorizontal = 'FILL';
    createText(dontCol, '✕  When not to use', { fontSize: DESIGN.typography.sizes.sm, fontWeight: DESIGN.typography.weights.semibold, color: { r: 0.9, g: 0.1, b: 0.1 } });
    for (const item of whenNotToUse) {
      if (item) {
        const t = createText(dontCol, `• ${item}`, { fontSize: DESIGN.typography.sizes.xs, fontWeight: DESIGN.typography.weights.regular, color: DESIGN.colors.text });
        t.textAutoResize = 'HEIGHT';
        t.layoutSizingHorizontal = 'FILL';
        t.layoutSizingVertical = 'HUG';
      }
    }

    // Source note — cite the references the general guidance is based on.
    if (guidanceSources) {
      const src = createText(guidelineSection, `Based on ${guidanceSources}`, {
        fontSize: DESIGN.typography.sizes.xs,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textTertiary,
      });
      src.textAutoResize = 'HEIGHT';
      src.layoutSizingHorizontal = 'FILL';
    }
    }

    // ── 9. Accessibility ───────────────────────────────────────────────────────
    // Only fields actually inferred from the component (name-based role
    // detection, real variant states, real contrast checks) are shown — no
    // generic boilerplate (e.g. a hardcoded ARIA attribute list, a fixed
    // WCAG contrast ratio) is presented as fact for every component.
    const a11y = component.accessibility || component.accessibilityNotes;
    const a11yProps: Array<{ label: string; value: string }> = [];

    const role = a11y?.role;
    const keyboard = a11y?.keyboardInteraction || a11y?.interactionClarity;
    const aria: string[] = a11y?.ariaAttributes || [];
    const contrast = a11y?.contrast;
    const FOCUSABLE_ROLES = ['button', 'link', 'input', 'checkbox', 'radio', 'listitem'];

    if (role && role !== 'unknown') {
      a11yProps.push({ label: 'ARIA role', value: String(role) });
      a11yProps.push({ label: 'Focusable', value: FOCUSABLE_ROLES.includes(role) ? 'Yes' : 'No' });
    }

    // Accessible name source — real, derived from anatomy: the first part
    // whose layer name reads as a text role (same inference the Anatomy
    // section itself uses).
    const namePart = (component.anatomy || []).find((p: any) =>
      inferAnatomyRole(p.name || p.partName || '') === 'text'
    );
    if (namePart) {
      a11yProps.push({ label: 'Accessible name', value: `From "${namePart.name || namePart.partName}" text layer` });
    }

    // Interactive states — real, from extracted variants (handles both
    // string[] and {name, description}[] shapes across the two pipelines).
    const stateList: string[] = (component.states || [])
      .map((s: any) => (typeof s === 'string' ? s : s?.name))
      .filter(Boolean);
    if (stateList.length > 0) {
      a11yProps.push({ label: 'States', value: stateList.slice(0, 10).join(', ') });
    }

    if (keyboard) a11yProps.push({ label: 'Keyboard interaction', value: keyboard });
    // ARIA attributes — show the full set applicable to the inferred role, each
    // with a note on when it applies, so engineers have the complete menu.
    // Falls back to the state-derived subset when the role is unknown.
    const possibleAria = role && role !== 'unknown' ? possibleAriaAttributes(role as any) : [];
    if (possibleAria.length > 0) {
      a11yProps.push({ label: 'ARIA attributes', value: possibleAria.join('\n') });
    } else if (aria.length > 0) {
      a11yProps.push({ label: 'ARIA attributes', value: aria.slice(0, 10).join('\n') });
    }
    if (contrastAudit) a11yProps.push({ label: 'Text contrast', value: contrastAudit.summary });
    else if (contrast) a11yProps.push({ label: 'Color contrast', value: String(contrast) });

    // ── Additional engineer-facing guidance ─────────────────────────────────
    // All rows below are derived from the same real signals used above (the
    // inferred role, the anatomy, the component's own dimensions) — no fixed
    // per-component boilerplate is presented as fact.

    // Recommended native HTML element for the inferred role. Native elements
    // ship correct semantics, focus behaviour and keyboard handling for free,
    // so this is what an engineer should reach for before adding ARIA.
    const SEMANTIC_ELEMENT: Record<string, string> = {
      button:   '<button>',
      link:     '<a href="…">',
      input:    '<input> or <textarea>',
      checkbox: '<input type="checkbox">',
      radio:    '<input type="radio"> within a named group',
      listitem: '<li> (or role="option" inside a listbox)',
    };
    if (role && SEMANTIC_ELEMENT[role]) {
      a11yProps.push({ label: 'Semantic element', value: SEMANTIC_ELEMENT[role] });
    }

    // Accessible name fallback — only when no text layer was found to source
    // the name from. An interactive control with no visible label MUST expose
    // one programmatically, or screen readers announce it as unlabelled.
    if (!namePart && role && role !== 'unknown') {
      a11yProps.push({
        label: 'Accessible name',
        value: 'No text layer detected — provide via aria-label or aria-labelledby',
      });
    }

    // Focus indicator — a visible focus style is required for any focusable
    // control (WCAG 2.4.7 Focus Visible). Surfaced only for focusable roles.
    if (role && FOCUSABLE_ROLES.includes(role)) {
      a11yProps.push({
        label: 'Focus indicator',
        value: 'Must have a visible focus style (WCAG 2.4.7); do not remove the focus outline',
      });
    }

    // Touch target size — real, measured from the component's own dimensions.
    // WCAG 2.5.8 (AA) asks for at least 24×24 CSS px; 44×44 is the stronger
    // 2.5.5 (AAA) / common mobile guideline.
    const dims = component.layoutProperties?.dimensions;
    if (role && role !== 'unknown' && dims && dims.width && dims.height) {
      const w = Math.round(dims.width);
      const h = Math.round(dims.height);
      const minSide = Math.min(w, h);
      const verdict =
        minSide >= 44 ? 'meets 44×44 (WCAG 2.5.5 AAA)'
        : minSide >= 24 ? 'meets 24×24 (WCAG 2.5.8 AA); below 44×44 AAA'
        : 'below WCAG 2.5.8 minimum of 24×24 — enlarge the target';
      a11yProps.push({ label: 'Target size', value: `${w}×${h}px — ${verdict}` });
    }

    if (includeAccessibility && a11yProps.length > 0) {
      const a11ySection = await createDocSection(contentParent, 'Accessibility', sectionWidth, 'Inferred role, keyboard and screen reader guidance. Review before shipping.');
      await createPropertyGrid(a11ySection, a11yProps, sectionWidth);
    }
  }

  if (contrastAudit) {
    try { await renderContrastSection(docContainer, contrastAudit, sectionWidth); } catch (_) { /* optional */ }
  }

  placeDocFarRight(currentPage, docContainer);
  focusViewportOnDoc(currentPage, docContainer);
  return currentPage.id;
}
