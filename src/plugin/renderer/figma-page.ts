import {
  createDocHeader,
  createDocSection,
  createPropertyGrid,
  createPropertyCards,
  createTokenChip,
  createSpecLine,
  formatSpecValue,
  createPropsTable,
  createFrame,
  createText,
  createDivider,
  loadFont,
  DESIGN,
  specIconForLabel,
} from './figma-primitives';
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

const DOC_WIDTH = 720;
const DOC_PADDING = 40;

// Cap for the anatomy DIAGRAM only — a leader-line callout diagram can't stay
// legible past ~20 numbered badges, so beyond this the diagram annotates the
// first N parts and points readers to the full list. The list itself is NOT
// capped: it scales vertically and shows every part, so nothing is hidden.
const MAX_DIAGRAM_ANNOTATIONS = 24;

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
    const variable = figma.variables.getVariableById(id);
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
    const variable = figma.variables.getVariableById(id);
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

// ── Extract node specs with Figma-style labels ────────────────────────────────

function extractNodeSpecsWithIcons(node: any): NodeSpecs {
  const specs = extractNodeSpecs(node);

  // Use Figma-style descriptive labels instead of Unicode icons
  // These match the terminology Figma uses in their UI
  const labelMap: Record<string, string> = {
    'Direction': 'DIRECTION',
    'Wrap': 'WRAP',
    'Primary axis align': 'PRIMARY AXIS ALIGN',
    'Counter axis align': 'COUNTER AXIS ALIGN',
    'Gap': 'GAP',
    'Row gap': 'ROW GAP',
    'Padding': 'PADDING',
    'Clip content': 'CLIP',
    'Width': 'WIDTH',
    'Height': 'HEIGHT',
  };

  specs.autoLayout = specs.autoLayout.map(spec => ({
    ...spec,
    label: labelMap[spec.label] || spec.label,
  }));

  return specs;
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

interface NodeSnap {
  visible: boolean;
  specs: Record<string, string>;
  box?: { x: number; y: number; w: number; h: number };
}

const SNAP_NODE_LIMIT = 150;
const SNAP_SKIP_LABELS = new Set(['X', 'Y', 'Rotation', 'Constraint H', 'Constraint V', 'Primary axis align', 'Counter axis align', 'Clip content', 'Wrap']);

function snapshotInstance(inst: any): Map<string, NodeSnap> {
  const snap = new Map<string, NodeSnap>();
  let count = 0;
  const walk = (nodes: any[], parentKey: string) => {
    const seen = new Map<string, number>();
    for (const n of nodes) {
      if (count++ > SNAP_NODE_LIMIT) return;
      const nm = String(n.name || n.type);
      const idx = seen.get(nm) || 0;
      seen.set(nm, idx + 1);
      const key = `${parentKey}/${nm}${idx ? `[${idx}]` : ''}`;
      const visible = safeGet(() => n.visible) !== false;
      const specs: Record<string, string> = {};
      if (visible) {
        try {
          const sp = extractNodeSpecs(n);
          [...sp.autoLayout, ...sp.appearance, ...sp.typography].forEach(({ label, value }) => {
            if (!SNAP_SKIP_LABELS.has(label)) specs[label] = formatSpecValue(value);
          });
          if (n.type === 'TEXT') {
            const chars = safeGet(() => n.characters);
            if (typeof chars === 'string') specs['Text'] = `"${chars.length > 28 ? chars.slice(0, 27) + '…' : chars}"`;
          }
        } catch (_) { /* specs are best-effort */ }
      }
      const b = visible ? safeGet(() => n.absoluteBoundingBox) : undefined;
      snap.set(key, { visible, specs, box: b ? { x: b.x, y: b.y, w: b.width, h: b.height } : undefined });
      if (n.children && Array.isArray(n.children)) walk(n.children, key);
    }
  };
  walk(Array.from(safeGet(() => inst.children) || []) as any[], '');
  return snap;
}

interface LayerChange { layer: string; lines: string[]; box?: { x: number; y: number; w: number; h: number } }

function diffSnapshots(base: Map<string, NodeSnap>, next: Map<string, NodeSnap>): LayerChange[] {
  const out: LayerChange[] = [];
  next.forEach((n, key) => {
    const layer = key.split('/').pop()!.replace(/\[\d+\]$/, '');
    const b = base.get(key);
    if (n.visible && (!b || !b.visible)) {
      out.push({ layer, lines: ['Shown'], box: n.box });
    } else if (!n.visible && b && b.visible) {
      out.push({ layer, lines: ['Hidden'] });
    } else if (n.visible && b) {
      const lines: string[] = [];
      Object.keys(n.specs).forEach((label) => {
        const from = b.specs[label];
        const to = n.specs[label];
        if (from !== to) lines.push(from ? `${label}  ${from} → ${to}` : `${label}  ${to}`);
      });
      Object.keys(b.specs).forEach((label) => {
        if (n.specs[label] === undefined) lines.push(`${label}  ${b.specs[label]} → none`);
      });
      if (lines.length) out.push({ layer, lines, box: n.box });
    }
  });
  return out;
}

const EXHIBIT_MAX_LAYERS = 4;
const EXHIBIT_MAX_LINES = 3;

function renderExhibit(
  parent: FrameNode,
  specSource: any,
  cardW: number,
  title: string,
  tag: string | null,
  setProps: Record<string, string | boolean>,
  base: Map<string, NodeSnap> | null
): Map<string, NodeSnap> | null {
  try {
    const card = createFrame(parent, `Exhibit: ${title}`, {
      width: cardW,
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: 0,
      background: DESIGN.colors.white,
      borderColor: DESIGN.colors.border,
      borderWidth: 1,
      cornerRadius: DESIGN.radius.md,
    });
    card.clipsContent = true;

    // Preview well
    const well = createFrame(card, 'Preview', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      padding: 20,
      background: DESIGN.colors.background,
    });
    well.layoutSizingHorizontal = 'FILL';
    well.counterAxisAlignItems = 'CENTER';
    well.primaryAxisAlignItems = 'CENTER';

    const instance = specSource.createInstance();
    well.appendChild(instance);
    if (Object.keys(setProps).length) instance.setProperties(setProps);
    instance.layoutSizingHorizontal = 'HUG';
    instance.layoutSizingVertical = 'HUG';

    const snap = snapshotInstance(instance);
    const changes = base ? diffSnapshots(base, snap) : [];

    // Outline the layers that changed, on the artwork.
    const instBox = safeGet(() => instance.absoluteBoundingBox);
    if (instBox) {
      changes.filter((c) => c.box).slice(0, 6).forEach((c) => {
        try {
          const o = figma.createRectangle();
          o.name = `Changed: ${c.layer}`;
          o.resize(Math.max(c.box!.w, 4) + 4, Math.max(c.box!.h, 4) + 4);
          well.appendChild(o);
          o.layoutPositioning = 'ABSOLUTE';
          o.x = instance.x + (c.box!.x - instBox.x) - 2;
          o.y = instance.y + (c.box!.y - instBox.y) - 2;
          o.fills = [];
          o.strokes = [{ type: 'SOLID', color: DESIGN.colors.primary }];
          o.strokeWeight = 1.5;
          o.dashPattern = [4, 3];
          o.cornerRadius = 3;
        } catch (_) { /* outline is cosmetic */ }
      });
    }

    // Caption: title (+ tag) then the change list
    const foot = createFrame(card, 'Caption', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: DESIGN.spacing.sm,
      padding: DESIGN.spacing.md,
    });
    foot.layoutSizingHorizontal = 'FILL';

    const titleRow = createFrame(foot, 'Title Row', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: DESIGN.spacing.sm });
    titleRow.counterAxisAlignItems = 'CENTER';
    createText(titleRow, title, {
      fontSize: DESIGN.typography.sizes.base,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';
    if (tag) {
      createText(titleRow, tag, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textTertiary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
    }

    if (base) {
      if (changes.length === 0) {
        const t = createText(foot, 'No visible change from the default', {
          fontSize: DESIGN.typography.sizes.sm,
          fontWeight: DESIGN.typography.weights.regular,
          color: DESIGN.colors.textSecondary,
        });
        t.textAutoResize = 'HEIGHT';
        t.layoutSizingHorizontal = 'FILL';
      } else {
        changes.slice(0, EXHIBIT_MAX_LAYERS).forEach((c) => {
          const group = createFrame(foot, `Change: ${c.layer}`, { autoLayout: true, layoutMode: 'VERTICAL', spacing: 2 });
          group.layoutSizingHorizontal = 'FILL';
          createText(group, c.layer, {
            fontSize: DESIGN.typography.sizes.sm,
            fontWeight: DESIGN.typography.weights.medium,
            color: DESIGN.colors.primary,
          }).textAutoResize = 'WIDTH_AND_HEIGHT';
          const lines = c.lines.slice(0, EXHIBIT_MAX_LINES);
          if (c.lines.length > EXHIBIT_MAX_LINES) lines.push(`+${c.lines.length - EXHIBIT_MAX_LINES} more`);
          const t = createText(group, lines.join('\n'), {
            fontSize: DESIGN.typography.sizes.sm,
            fontWeight: DESIGN.typography.weights.regular,
            color: DESIGN.colors.text,
            lineHeight: DESIGN.typography.lineHeights.sm,
          });
          t.textAutoResize = 'HEIGHT';
          t.layoutSizingHorizontal = 'FILL';
        });
        if (changes.length > EXHIBIT_MAX_LAYERS) {
          createText(foot, `+${changes.length - EXHIBIT_MAX_LAYERS} more layers changed`, {
            fontSize: DESIGN.typography.sizes.sm,
            fontWeight: DESIGN.typography.weights.regular,
            color: DESIGN.colors.textSecondary,
          }).textAutoResize = 'WIDTH_AND_HEIGHT';
        }
      }
    } else {
      createText(foot, 'Baseline for comparison', {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textSecondary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
    }
    return snap;
  } catch (_) {
    return null;
  }
}

const EXHIBIT_MAX_TOTAL = 24;
const EXHIBIT_MAX_OPTIONS = 8;

async function renderPropsSection(
  docContainer: FrameNode,
  defsSource: any,
  specSource: any,
  sectionWidth: number
): Promise<void> {
  const allProps = extractAllComponentProperties(defsSource);
  if (allProps.length === 0) return;

  const section = await createDocSection(
    docContainer, 'Properties', sectionWidth,
    'Every property, then what changes on the component when it is set.'
  );

  // 1. Reference table
  await createPropsTable(section, allProps.map((p) => ({
    name: p.label || '—',
    type: p.kind,
    defaultValue: p.defaultValue ?? '—',
    options: p.kind === 'Variant' ? (p.values || []).join('  ·  ')
      : p.kind === 'Boolean' ? 'true  ·  false'
      : p.kind === 'Text' ? 'Any text'
      : 'Any component',
  })));

  if (typeof specSource?.createInstance !== 'function') return;

  // Baseline snapshot from a throwaway default instance.
  let baseSnap: Map<string, NodeSnap> | null = null;
  try {
    const tmp = specSource.createInstance();
    baseSnap = snapshotInstance(tmp);
    tmp.remove();
  } catch (_) { baseSnap = null; }
  if (!baseSnap) return;

  const GAP = DESIGN.spacing.md;
  const instW = typeof specSource.width === 'number' ? specSource.width : 0;
  const twoCol = instW > 0 && instW + 40 <= Math.floor((sectionWidth - GAP) / 2) - 2;
  const cardW = twoCol ? Math.floor((sectionWidth - GAP) / 2) : sectionWidth;

  let total = 0;
  const makeGrid = (parent: FrameNode) => {
    const grid = createFrame(parent, 'Exhibit Grid', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: GAP });
    grid.layoutSizingHorizontal = 'FILL';
    grid.layoutWrap = 'WRAP';
    grid.counterAxisSpacing = GAP;
    return grid;
  };
  const subHead = (parent: FrameNode, title: string, caption: string) => {
    const h = createFrame(parent, 'Prop Head', { autoLayout: true, layoutMode: 'VERTICAL', spacing: 2 });
    h.layoutSizingHorizontal = 'FILL';
    createText(h, title, {
      fontSize: DESIGN.typography.sizes.lg,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';
    createText(h, caption, {
      fontSize: DESIGN.typography.sizes.sm,
      fontWeight: DESIGN.typography.weights.regular,
      color: DESIGN.colors.textSecondary,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';
  };

  // 2. One exhibit set per variant property: default first, then each option.
  for (const prop of allProps.filter((p) => p.kind === 'Variant' && (p.values?.length || 0) >= 2)) {
    if (total >= EXHIBIT_MAX_TOTAL) break;
    const block = createFrame(section, `Prop: ${prop.label}`, { autoLayout: true, layoutMode: 'VERTICAL', spacing: DESIGN.spacing.md });
    block.layoutSizingHorizontal = 'FILL';
    subHead(block, prop.label, `Variant · default is ${prop.defaultValue}`);
    const grid = makeGrid(block);

    const opts = (prop.values || []).slice(0, EXHIBIT_MAX_OPTIONS);
    const ordered = [prop.defaultValue, ...opts.filter((o) => o !== prop.defaultValue)].filter(Boolean) as string[];
    let rendered = 0;
    for (const val of ordered) {
      if (total >= EXHIBIT_MAX_TOTAL) break;
      const isDefault = val === prop.defaultValue;
      const snap = renderExhibit(grid, specSource, cardW, val, isDefault ? 'default' : null,
        isDefault ? {} : { [prop.key]: val }, isDefault ? null : baseSnap);
      if (snap) { rendered++; total++; }
    }
    if (rendered < 2) block.remove();
  }

  // 3. Toggles: every boolean in one shared grid, set to its non-default value.
  const bools = allProps.filter((p) => p.kind === 'Boolean');
  if (bools.length > 0 && total < EXHIBIT_MAX_TOTAL) {
    const block = createFrame(section, 'Prop: Toggles', { autoLayout: true, layoutMode: 'VERTICAL', spacing: DESIGN.spacing.md });
    block.layoutSizingHorizontal = 'FILL';
    subHead(block, 'Toggles', 'Each one switched away from its default.');
    const grid = makeGrid(block);
    let rendered = 0;
    for (const prop of bools) {
      if (total >= EXHIBIT_MAX_TOTAL) break;
      const nextVal = prop.defaultValue !== 'true';
      const snap = renderExhibit(grid, specSource, cardW, prop.label, nextVal ? 'on' : 'off', { [prop.key]: nextVal }, baseSnap);
      if (snap) { rendered++; total++; }
    }
    if (rendered === 0) block.remove();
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

// ── Anatomy diagram ───────────────────────────────────────────────────────────
//
// Badges are placed adjacent to the component (not at diagram edges),
// with short ~40px stub lines connecting to the component boundary.

// Extract all nodes from a component instance recursively
function extractAllNodesFromInstance(node: any): any[] {
  const allNodes: any[] = [];

  function traverse(n: any): void {
    if (!n) return;

    // Add current node if it's a meaningful structural element
    if (n.type && n.name && !n.name.includes('=')) {
      const types = ['FRAME', 'GROUP', 'INSTANCE', 'COMPONENT', 'TEXT', 'VECTOR', 'RECTANGLE', 'ELLIPSE', 'BUTTON', 'SHAPE'];
      if (types.includes(n.type)) {
        allNodes.push({
          name: n.name,
          type: n.type,
          id: n.id,
          x: n.x || 0,
          y: n.y || 0,
          width: n.width || 0,
          height: n.height || 0,
        });
      }
    }

    // Traverse children
    if (n.children && Array.isArray(n.children)) {
      for (const child of n.children) {
        traverse(child);
      }
    }
  }

  traverse(node);
  return allNodes;
}

// Choose the variant of a component set whose subtree covers the most anatomy
// part names. Ensures the diagram is drawn from a variant that actually
// contains parts like an icon, so name-based marker resolution can find them.
function pickVariantForDiagram(componentSet: any, anatomy: any[]): any | null {
  const variants = (Array.from(safeGet(() => componentSet.children) || []) as any[])
    .filter((c: any) => c && c.type === 'COMPONENT');
  if (variants.length === 0) return null;

  const wanted = anatomy
    .map((p: any) => (p.name || p.partName || '').toLowerCase().trim())
    .filter(Boolean);
  if (wanted.length === 0) return null;

  const namesInTree = (node: any): Set<string> => {
    const names = new Set<string>();
    const walk = (nodes: any[]) => {
      if (!nodes) return;
      for (const n of nodes) {
        if (n?.name) names.add(String(n.name).toLowerCase().trim());
        if (n?.children) walk(n.children);
      }
    };
    walk((safeGet(() => node.children) as any[]) || []);
    return names;
  };

  let best: any = null;
  let bestScore = -1;
  for (const v of variants) {
    const names = namesInTree(v);
    const score = wanted.reduce((acc, w) => acc + (names.has(w) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function createAnatomyDiagram(
  parent: FrameNode,
  selectedNode: any,
  anatomy: any[],
  width: number,
  opts?: { variant?: any; numberOffset?: number }
): void {
  // If anatomy is empty or incomplete, try to extract from the selected node directly
  let anatomyToUse = anatomy;
  if (!opts?.variant && (!anatomyToUse || anatomyToUse.length < 3)) {
    // Get all nodes from the instance for more complete anatomy
    const defaultVariant = safeGet(() => selectedNode.defaultVariant);
    const sourceNode = defaultVariant || selectedNode;
    const allInstanceNodes = extractAllNodesFromInstance(sourceNode);

    if (allInstanceNodes.length > 0) {
      anatomyToUse = allInstanceNodes.map((n: any) => ({
        name: n.name,
        description: '',
        nodeId: n.id,
        nodeType: n.type,
      }));
    }
  }

  if (!anatomyToUse || anatomyToUse.length === 0) return;

  // Annotate every part, in tree order, so diagram numbers and list numbers
  // are the same sequence (part N in the list is marker N on the diagram).
  const renderedAnatomy = anatomyToUse.slice(0, MAX_DIAGRAM_ANNOTATIONS);
  const overflowCount = anatomyToUse.length - renderedAnatomy.length;

  const BADGE = 22;
  const STUB = 36;        // horizontal distance from component edge to badge
  const PADDING_V = 32;

  try {
    // ── 1. Create instance ──────────────────────────────────────────────────
    // For a component set, diagram the variant whose subtree contains the most
    // of the anatomy parts (resolved by name below), not simply the default
    // variant — otherwise parts that only exist in some variants (e.g. an icon
    // absent from the default `icon=none` variant) have no node to anchor to.
    let instance: InstanceNode | null = null;
    if (opts?.variant) {
      instance = (opts.variant as any).createInstance();
    } else if (selectedNode.type === 'COMPONENT_SET') {
      const variantForDiagram =
        pickVariantForDiagram(selectedNode, renderedAnatomy) ||
        safeGet(() => selectedNode.defaultVariant);
      if (variantForDiagram) instance = (variantForDiagram as any).createInstance();
    } else if (selectedNode.type === 'COMPONENT') {
      instance = selectedNode.createInstance();
    }
    if (!instance) return;

    const instW = instance.width;
    const instH = instance.height;

    // Safety check: if dimensions are variable-bound symbols, skip diagram
    if (typeof instW !== 'number' || typeof instH !== 'number') return;

    // ── 2. Size the diagram frame ───────────────────────────────────────────
    const badgesEachSide = Math.ceil(renderedAnatomy.length / 2);
    const minHForBadges = Math.ceil(badgesEachSide * 1.3) * (BADGE + 6) + PADDING_V * 2;
    // Ensure minimum height of 400px to show complex component content properly
    const diagramH = Math.max(instH + PADDING_V * 2, minHForBadges, 400);

    // Ensure diagram width accommodates badges on both sides
    const minWidthForBadges = instW + (STUB + BADGE) * 2 + PADDING_V * 2;
    const diagramW = Math.max(width, minWidthForBadges);

    const diagram = figma.createFrame();
    diagram.name = 'Anatomy Diagram';
    diagram.resize(diagramW, diagramH);
    diagram.fills = [{ type: 'SOLID', color: DESIGN.colors.background }]; // #FAFAFA
    diagram.strokes = [{ type: 'SOLID', color: DESIGN.colors.border }];
    diagram.strokeWeight = 1;
    diagram.cornerRadius = DESIGN.radius.md;
    parent.appendChild(diagram);
    diagram.layoutSizingHorizontal = 'FILL';

    // ── 3. Place instance centred ───────────────────────────────────────────
    const instX = Math.round((diagramW - instW) / 2);
    const instY = Math.round((diagramH - instH) / 2);
    diagram.appendChild(instance);
    instance.x = instX;
    instance.y = instY;

    // ── 4. Flatten the instance tree (depth-first, same order as anatomy) ────
    const allInstNodes: any[] = [];
    const collectAllNodes = (nodes: any[]): void => {
      if (!nodes) return;
      for (const node of nodes) {
        allInstNodes.push(node);
        if (node.children) collectAllNodes(node.children);
      }
    };
    const instChildren = Array.from(safeGet(() => instance!.children) || []) as any[];
    collectAllNodes(instChildren);

    const instBox = safeGet(() => (instance as any).absoluteBoundingBox);

    // ── 5. Resolve each part to a node (first unused node with that name) ────
    const usedNodes = new Set<any>();
    type Marker = { num: number; cx: number; cy: number; side: 'L' | 'R'; badgeY: number };
    const markers: Marker[] = [];

    renderedAnatomy.forEach((part, idx) => {
      const partName = (part.name || part.partName || '').toLowerCase().trim();
      let target =
        allInstNodes.find((n: any) => !usedNodes.has(n) && n.name?.toLowerCase().trim() === partName) ||
        allInstNodes.find((n: any) => n.name?.toLowerCase().trim() === partName);
      if (!target && idx < allInstNodes.length) target = allInstNodes[idx];
      if (target) usedNodes.add(target);

      // Part centre in diagram coordinates. absoluteBoundingBox is relative to
      // the page, so subtract the instance's box — `target.y` is only relative
      // to its own parent and put nested parts in the wrong place.
      let cx = instX + instW / 2;
      let cy = instY + instH / 2;
      const box = target && safeGet(() => target.absoluteBoundingBox);
      if (box && instBox) {
        cx = instX + (box.x - instBox.x) + box.width / 2;
        cy = instY + (box.y - instBox.y) + box.height / 2;
      }
      // Lead out the nearer side so lines stay short and rarely cross.
      const side: 'L' | 'R' = cx < instX + instW / 2 ? 'L' : 'R';
      markers.push({ num: idx + 1 + (opts?.numberOffset || 0), cx, cy, side, badgeY: cy });
    });

    // ── 6. Space badges on each side so none overlap (sorted, pushed down) ───
    const MIN_GAP = BADGE + 6;
    (['L', 'R'] as const).forEach((side) => {
      const group = markers.filter((m) => m.side === side).sort((a, b) => a.cy - b.cy);
      let prev = PADDING_V - MIN_GAP;
      group.forEach((m) => {
        m.badgeY = Math.max(m.cy, prev + MIN_GAP);
        prev = m.badgeY;
      });
      // If the stack ran off the bottom, shift it back up.
      const overshoot = prev + BADGE / 2 - (diagramH - PADDING_V);
      if (overshoot > 0) group.forEach((m) => { m.badgeY -= overshoot; });
    });

    // ── 7. Draw dot → leader → badge for each marker ─────────────────────────
    const LINE_WIDTH = 1.5;
    const stubX = (m: Marker) => (m.side === 'L' ? instX - STUB : instX + instW + STUB);

    markers.forEach((m) => {
      try {
        const sx = stubX(m);
        const badgeCenterY = m.badgeY;
        const edgeX = m.side === 'L' ? instX : instX + instW;
        const line = (x: number, y: number, w: number, h: number) => {
          const r = figma.createRectangle();
          r.name = 'Leader';
          r.resize(Math.max(w, 0.01), Math.max(h, 0.01));
          r.x = Math.round(x);
          r.y = Math.round(y);
          r.fills = [{ type: 'SOLID', color: DESIGN.colors.primary }];
          diagram.appendChild(r);
        };

        // 1. horizontal run from the part out to the stub column
        const x0 = Math.min(m.cx, sx);
        line(x0, m.cy - LINE_WIDTH / 2, Math.abs(m.cx - sx), LINE_WIDTH);
        // 2. vertical jog to the badge row
        if (Math.abs(m.cy - badgeCenterY) > 2) {
          line(sx - LINE_WIDTH / 2, Math.min(m.cy, badgeCenterY), LINE_WIDTH, Math.abs(m.cy - badgeCenterY));
        }
        // 3. horizontal run into the badge
        const badgeX = m.side === 'L' ? sx - BADGE : sx;
        const bcx = badgeX + BADGE / 2;
        line(Math.min(sx, bcx), badgeCenterY - LINE_WIDTH / 2, Math.abs(bcx - sx), LINE_WIDTH);

        // Anchor dot sits on the part itself, ringed in white for contrast.
        const dot = figma.createEllipse();
        dot.name = 'Anchor';
        dot.resize(8, 8);
        dot.x = Math.round(m.cx - 4);
        dot.y = Math.round(m.cy - 4);
        dot.fills = [{ type: 'SOLID', color: DESIGN.colors.primary }];
        dot.strokes = [{ type: 'SOLID', color: DESIGN.colors.white }];
        dot.strokeWeight = 1.5;
        diagram.appendChild(dot);
        void edgeX;

        const badge = figma.createFrame();
        badge.name = `Callout ${m.num}`;
        badge.resize(BADGE, BADGE);
        badge.cornerRadius = BADGE / 2;
        badge.fills = [{ type: 'SOLID', color: DESIGN.colors.primary }];
        badge.x = Math.round(badgeX);
        badge.y = Math.round(badgeCenterY - BADGE / 2);
        badge.layoutMode = 'VERTICAL';
        badge.primaryAxisAlignItems = 'CENTER';
        badge.counterAxisAlignItems = 'CENTER';
        badge.primaryAxisSizingMode = 'FIXED';
        badge.counterAxisSizingMode = 'FIXED';

        const num = figma.createText();
        num.fontName = { family: DESIGN.typography.fontFamily, style: DESIGN.typography.weights.bold };
        num.fontSize = 11;
        num.characters = String(m.num);
        num.fills = [{ type: 'SOLID', color: DESIGN.colors.white }];
        num.textAutoResize = 'WIDTH_AND_HEIGHT';
        badge.appendChild(num);
        diagram.appendChild(badge);
      } catch (_) { /* skip individual annotation on error */ }
    });

    if (overflowCount > 0) {
      const shown = renderedAnatomy.length;
      const total = anatomyToUse.length;
      const msg = `Diagram marks the first ${shown} parts — all ${total} are listed below`;
      createText(parent, msg, {
        fontSize: DESIGN.typography.sizes.xs,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textTertiary,
      });
    }

  } catch (_) { /* skip entire diagram on failure */ }
}

// ── Bindings: which props and tokens drive a part ─────────────────────────────

function varName(id: any): string | null {
  try {
    if (!id) return null;
    const v = figma.variables.getVariableById(id);
    return v ? v.name : null;
  } catch (_) { return null; }
}

function getPartBindings(node: any): Array<{ label: string; value: string }> {
  const out: Array<{ label: string; value: string }> = [];
  const clean = (k: string) => k.replace(/#\d+:?\d*$/g, '').replace(/_/g, ' ').trim();

  // Component-property references (text / visibility / instance swap)
  const refs = safeGet(() => node.componentPropertyReferences) as Record<string, string> | undefined;
  if (refs) {
    if (refs.characters) out.push({ label: 'text prop', value: clean(refs.characters) });
    if (refs.visible) out.push({ label: 'visible prop', value: clean(refs.visible) });
    if (refs.mainComponent) out.push({ label: 'swap prop', value: clean(refs.mainComponent) });
  }

  // Variable (token) bindings
  const bv = safeGet(() => node.boundVariables) as any;
  if (bv) {
    const first = (x: any) => (Array.isArray(x) ? x[0] : x);
    const pairs: Array<[string, any]> = [
      ['fill token', first(bv.fills)],
      ['stroke token', first(bv.strokes)],
      ['gap token', bv.itemSpacing],
      ['padding token', bv.paddingLeft || bv.paddingTop],
      ['radius token', bv.topLeftRadius || bv.cornerRadius],
      ['size token', bv.fontSize],
    ];
    pairs.forEach(([label, b]) => {
      const n = varName(b && b.id);
      if (n) out.push({ label, value: n });
    });
  }

  // Shared styles
  const textStyle = safeGet(() => node.textStyleId);
  if (typeof textStyle === 'string' && textStyle) {
    const st = safeGet(() => figma.getStyleById(textStyle));
    if (st) out.push({ label: 'text style', value: st.name });
  }
  const fillStyle = safeGet(() => node.fillStyleId);
  if (typeof fillStyle === 'string' && fillStyle) {
    const st = safeGet(() => figma.getStyleById(fillStyle));
    if (st) out.push({ label: 'fill style', value: st.name });
  }
  return out;
}

// ── Anatomy list (numbered rows) ──────────────────────────────────────────────

function renderAnatomyList(
  parent: FrameNode,
  parts: any[],
  startNum: number,
  selectedNode: any
): void {
  const list = createFrame(parent, 'Anatomy List', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: 0,
    padding: { top: 4, right: DESIGN.spacing.lg, bottom: 4, left: DESIGN.spacing.lg },
    background: DESIGN.colors.background,
    cornerRadius: DESIGN.radius.md,
  });
  list.layoutSizingHorizontal = 'FILL';

  const INDENT_STEP = 18;
  parts.forEach((part: any, i: number) => {
    const depth = Math.max(0, part.depth ?? 0);
    const label = part.name || part.partName || '—';
    const role = part.description || part.role || '';
    const nodeType = String(part.nodeType || '').toLowerCase().replace(/_/g, ' ');

    const row = createFrame(list, `Anatomy ${startNum + i}`, {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN.spacing.md,
      padding: { top: 12, right: 0, bottom: 12, left: depth * INDENT_STEP },
    });
    row.layoutSizingHorizontal = 'FILL';
    row.counterAxisAlignItems = 'MIN';
    row.strokes = [{ type: 'SOLID', color: DESIGN.colors.border }];
    row.strokeTopWeight = 0;
    row.strokeLeftWeight = 0;
    row.strokeRightWeight = 0;
    row.strokeBottomWeight = i === parts.length - 1 ? 0 : 1;

    const chip = createFrame(row, 'Num', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      background: DESIGN.colors.primary,
      cornerRadius: 11,
    });
    chip.resize(22, 22);
    chip.primaryAxisSizingMode = 'FIXED';
    chip.counterAxisSizingMode = 'FIXED';
    chip.primaryAxisAlignItems = 'CENTER';
    chip.counterAxisAlignItems = 'CENTER';
    createText(chip, String(startNum + i), {
      fontSize: 11,
      fontWeight: DESIGN.typography.weights.bold,
      color: DESIGN.colors.white,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';

    const content = createFrame(row, 'Content', { autoLayout: true, layoutMode: 'VERTICAL', spacing: 4 });
    content.layoutSizingHorizontal = 'FILL';

    const nameRow = createFrame(content, 'Name Row', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: DESIGN.spacing.sm });
    nameRow.counterAxisAlignItems = 'CENTER';
    nameRow.layoutSizingHorizontal = 'FILL';
    createText(nameRow, label, {
      fontSize: DESIGN.typography.sizes.base,
      fontWeight: depth === 0 ? DESIGN.typography.weights.semibold : DESIGN.typography.weights.medium,
      color: DESIGN.colors.text,
      lineHeight: DESIGN.typography.lineHeights.base,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';
    if (nodeType) {
      createText(nameRow, nodeType, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textTertiary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
    }

    if (role) {
      const roleT = createText(content, role, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textSecondary,
        lineHeight: DESIGN.typography.lineHeights.sm,
      });
      roleT.textAutoResize = 'HEIGHT';
      roleT.layoutSizingHorizontal = 'FILL';
    }

    if (selectedNode) renderPartSpecs(content, part.nodeId, label, selectedNode);
  });
}

// ── Layers that only appear in some variants ──────────────────────────────────

interface RevealedGroup { variant: any; title: string; parts: any[] }

function findRevealedParts(selectedNode: any, knownNames: Set<string>): RevealedGroup[] {
  if (selectedNode?.type !== 'COMPONENT_SET') return [];
  const variants = (Array.from(safeGet(() => selectedNode.children) || []) as any[])
    .filter((v) => v && v.type === 'COMPONENT')
    .slice(0, 60);
  const def = safeGet(() => selectedNode.defaultVariant);
  const claimed = new Set<string>(knownNames);
  const groups: RevealedGroup[] = [];

  // Names present anywhere in the default variant count as already shown.
  const collect = (nodes: any[], out: any[], depth: number) => {
    for (const n of nodes || []) {
      if (n.visible === false) continue;
      out.push({ name: n.name, nodeType: n.type, nodeId: n.id, depth, description: '' });
      if (n.children) collect(n.children, out, depth + 1);
    }
  };
  const walkNames = (nodes: any[]) => {
    for (const n of nodes || []) { claimed.add(String(n.name).toLowerCase().trim()); if (n.children) walkNames(n.children); }
  };
  if (def) walkNames(Array.from(safeGet(() => def.children) || []) as any[]);

  for (const v of variants) {
    if (v === def) continue;
    const found: any[] = [];
    collect(Array.from(safeGet(() => v.children) || []) as any[], found, 0);
    const fresh = found.filter((p) => !claimed.has(String(p.name).toLowerCase().trim()));
    if (fresh.length === 0) continue;
    fresh.forEach((p) => claimed.add(String(p.name).toLowerCase().trim()));
    // Re-base depth so the first revealed layer reads as top level.
    const minDepth = Math.min(...fresh.map((p) => p.depth));
    fresh.forEach((p) => { p.depth -= minDepth; });
    const title = String(v.name || '').split(',').map((x: string) => x.trim().replace('=', ' = ')).join(' · ');
    groups.push({ variant: v, title, parts: fresh });
    if (groups.length >= 3) break;
  }
  return groups;
}

// ── Per-anatomy-part spec chips ───────────────────────────────────────────────

function renderPartSpecs(
  parent: FrameNode,
  nodeId: string | undefined,
  nodeName: string,
  selectedNode: any
): void {
  try {
    let actualNode: any = null;

    if (nodeId) actualNode = safeGet(() => figma.getNodeById(nodeId));

    if (!actualNode) {
      let searchRoot: any = selectedNode;
      if (selectedNode.type === 'COMPONENT_SET') {
        searchRoot = safeGet(() => selectedNode.defaultVariant) || selectedNode;
      }
      const children = Array.from(safeGet(() => searchRoot.children) || []) as any[];
      actualNode = children.find((c: any) => c.name?.toLowerCase().trim() === nodeName.toLowerCase().trim());
    }

    if (!actualNode) return;

    const { autoLayout, appearance, typography } = extractNodeSpecs(actualNode);
    const pick = (list: Array<{ label: string; value: string }>, label: string) =>
      list.find((x) => x.label === label)?.value;

    // Curated, de-noised summary. Leaves out defaults and alignment noise
    // (axis alignment, clip, hug/fill sizing pairs) and merges W/H into Size.
    const out: Array<{ label: string; value: string }> = [];
    const font = pick(typography, 'Font');
    const size = pick(typography, 'Size');
    const lh = pick(typography, 'Line height');
    if (font) out.push({ label: 'Font', value: font.replace(/\s{2,}/g, ' ') });
    if (size) out.push({ label: 'Size', value: lh ? `${size} / ${lh}` : size });

    const dir = pick(autoLayout, 'Direction');
    if (dir) out.push({ label: 'Layout', value: dir });
    const w = pick(autoLayout, 'Width');
    const h = pick(autoLayout, 'Height');
    if (w || h) out.push({ label: 'Size', value: `${w ?? '–'} × ${h ?? '–'}` });
    const gap = pick(autoLayout, 'Gap');
    if (gap && gap !== '0px') out.push({ label: 'Gap', value: gap });
    const pad = pick(autoLayout, 'Padding');
    if (pad && pad !== '0px') out.push({ label: 'Padding', value: pad });

    const fill = pick(appearance, 'Fill');
    const stroke = pick(appearance, 'Stroke');
    const radius = pick(appearance, 'Corner radius');
    if (fill) out.push({ label: 'Fill', value: fill });
    if (stroke) out.push({ label: 'Stroke', value: stroke });
    if (radius) out.push({ label: 'Radius', value: radius });

    createSpecLine(parent, out.slice(0, 6));
    createSpecLine(parent, getPartBindings(actualNode).slice(0, 5));
  } catch (_) { /* skip on any error */ }
}

// ── Smart positioning: find optimal placement for new document ────────────────

const DOC_MARGIN = 80;

function findOptimalDocPosition(currentPage: PageNode, selectedNode: any | undefined): { x: number; y: number } {
  // Anchor on the selected node's ABSOLUTE bounding box, not its `x`/`y` —
  // those are relative to the node's parent, but the doc is a top-level page
  // child positioned in absolute/page coordinates. Using relative coords for a
  // nested component set is exactly what dropped the doc on top of unrelated
  // frames. absoluteBoundingBox is always in page space.
  const box = selectedNode ? safeGet(() => selectedNode.absoluteBoundingBox) : null;
  if (box && typeof box.x === 'number' && typeof box.width === 'number') {
    // Place just to the right of the component set, top-aligned with it.
    return { x: Math.round(box.x + box.width + DOC_MARGIN), y: Math.round(box.y) };
  }

  // No usable selection bounds — anchor near the user's current viewport.
  try {
    const vb = figma.viewport.bounds;
    return { x: Math.round(vb.x + DOC_MARGIN), y: Math.round(vb.y + DOC_MARGIN) };
  } catch (_) {
    return { x: 100, y: 100 };
  }
}

const rectsOverlap = (ax: number, ay: number, aw: number, ah: number, b: any) =>
  ax < b.x + b.width && ax + aw > b.x && ay < b.y + b.height && ay + ah > b.y;

// Place the finished doc so it never overlaps another top-level frame. Runs
// AFTER the doc is built (its real height is known). Strategy, in order:
//   1. The slot to the RIGHT of the component, top-aligned — the default.
//   2. If anything blocks the right slot, drop BELOW the component instead and
//      push straight down past whatever it lands on (stacking, not drifting
//      off to some far-right coordinate).
// Only falls back to a plain rightward push when there's no component anchor.
function placeDocClearOfOverlaps(currentPage: PageNode, doc: FrameNode, selectedNode: any): void {
  const others = ((currentPage.children || []) as any[])
    .filter((n) => n !== doc && n.visible !== false)
    .map((n) => safeGet(() => n.absoluteBoundingBox))
    .filter((b: any) => b && typeof b.x === 'number' && typeof b.width === 'number');

  const dw = doc.width;
  const dh = doc.height;
  const hitAt = (x: number, y: number) => others.find((b: any) => rectsOverlap(x, y, dw, dh, b));

  const box = selectedNode ? safeGet(() => selectedNode.absoluteBoundingBox) : null;

  if (box && typeof box.x === 'number' && typeof box.width === 'number') {
    // 1) Right of the component, top-aligned.
    const rx = Math.round(box.x + box.width + DOC_MARGIN);
    const ry = Math.round(box.y);
    if (!hitAt(rx, ry)) {
      doc.x = rx;
      doc.y = ry;
      return;
    }

    // 2) Right slot is occupied — drop below the component and stack downward.
    const bx = Math.round(box.x);
    let by = Math.round(box.y + box.height + DOC_MARGIN);
    let guard = 0;
    let hit: any;
    while ((hit = hitAt(bx, by)) && guard < 500) {
      by = Math.round(hit.y + hit.height + DOC_MARGIN);
      guard++;
    }
    doc.x = bx;
    doc.y = by;
    return;
  }

  // No component anchor — clear overlaps from the current spot by pushing right.
  let guard = 0;
  let hit: any;
  while ((hit = hitAt(doc.x, doc.y)) && guard < 500) {
    doc.x = Math.round(hit.x + hit.width + DOC_MARGIN);
    guard++;
  }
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

// ── Variants matrix ──────────────────────────────────────────────────────────
//
// A component with N variant properties has as many "axes" as it has
// properties, which can't all be shown in one flat grid. This picks the last
// two properties as the table's row/column axes and, if there are more than
// two, renders one sub-matrix per combination of the remaining ("outer")
// properties — e.g. Type × State × Icon becomes one State×Icon table per
// Type value, instead of one long flat list repeating "Type=..." on every
// card. Cell lookup uses each variant node's own `variantProperties` (the
// same mechanism instance.setProperties() reads/writes) rather than string-
// matching generated combination text, so a cell always shows the variant
// that actually has that exact property combination — or an honest "—" if
// no such combination exists in the file.

// A rare backstop, not a normal display limit — real components should
// always render in full. Only guards against pathological cases (many
// properties with many values each) whose cartesian product could otherwise
// try to instantiate an unreasonable number of nodes in one synchronous pass.
const VARIANT_MATRIX_SAFETY_LIMIT = 400;

interface VariantAxisGroup { property: string; values: string[] }

function cartesianProduct(groups: VariantAxisGroup[]): Array<Record<string, string>> {
  let combos: Array<Record<string, string>> = [{}];
  for (const g of groups) {
    const next: Array<Record<string, string>> = [];
    for (const combo of combos) {
      for (const v of g.values) next.push({ ...combo, [g.property]: v });
    }
    combos = next;
  }
  return combos;
}

function findVariantNode(nodes: any[], combo: Record<string, string>): any | null {
  return nodes.find((n) => {
    const vp = n.variantProperties || {};
    return Object.entries(combo).every(([k, v]) => vp[k] === v);
  }) || null;
}

function renderVariantsMatrix(
  section: FrameNode,
  selectedNode: any,
  rawVariantGroups: Array<{ property?: string; name?: string; values?: string[] }>,
  sectionWidth: number
): boolean {
  if (selectedNode?.type !== 'COMPONENT_SET' || !selectedNode.children) return false;

  const groups: VariantAxisGroup[] = rawVariantGroups
    .map((g) => ({ property: g.property || g.name || '', values: g.values || [] }))
    .filter((g) => g.property && g.values.length > 0);
  if (groups.length === 0) return false;

  const variantNodes = (Array.from(selectedNode.children) as any[])
    .filter((n) => n && n.type === 'COMPONENT' && n.variantProperties);
  if (variantNodes.length === 0) return false;

  const colGroup = groups[groups.length - 1];
  const rowGroup: VariantAxisGroup | null = groups.length >= 2 ? groups[groups.length - 2] : null;
  const outerGroups = groups.slice(0, Math.max(0, groups.length - 2));

  const allOuterCombos = cartesianProduct(outerGroups);
  const cellsPerOuter = (rowGroup ? rowGroup.values.length : 1) * colGroup.values.length;
  const maxOuterCombos = cellsPerOuter > 0
    ? Math.max(1, Math.floor(VARIANT_MATRIX_SAFETY_LIMIT / cellsPerOuter))
    : allOuterCombos.length;
  const outerCombos = allOuterCombos.slice(0, maxOuterCombos);
  const omittedCombos = allOuterCombos.slice(maxOuterCombos);

  const gap = DESIGN.spacing.sm;
  // Row-header/corner column is a deliberately narrow fixed-width label
  // column, so it stays FIXED. Data cells and column headers, however, are
  // all equal-weight table columns — rather than hand-computing a pixel
  // width for them (which has to correctly guess how much padding every
  // ancestor frame applies, and drifts out of sync whenever that changes,
  // as happened here), they use FILL so Figma's auto-layout divides
  // whatever width is actually available, exactly, with no manual math.
  const rowHeaderW = rowGroup ? 88 : 0;

  // Approximate width available inside a single data cell, so wide instances
  // (e.g. a 375px input) can be scaled down to fit instead of overflowing or
  // being hug-collapsed. Derived from the same FILL division Figma performs:
  // table inner width, minus the row-header column and inter-column gaps,
  // divided by the number of columns, minus each cell's padding + border.
  const CELL_PADDING = 10;
  const numCols = Math.max(1, colGroup.values.length);
  const tableInnerW = sectionWidth - DESIGN.spacing.md * 2;
  const gapCount = numCols + (rowGroup ? 1 : 0);
  const cellOuterW = (tableInnerW - rowHeaderW - gap * gapCount) / numCols;
  const cellContentW = Math.max(48, Math.floor(cellOuterW - CELL_PADDING * 2 - 2));

  const renderDataCell = (row: FrameNode, node: any | null) => {
    const cell = createFrame(row, node ? 'Cell' : 'Empty Cell', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      padding: CELL_PADDING,
      background: DESIGN.colors.white,
      borderColor: DESIGN.colors.border,
      borderWidth: 1,
      cornerRadius: DESIGN.radius.sm,
    });
    cell.layoutSizingHorizontal = 'FILL';
    cell.primaryAxisAlignItems = 'CENTER';
    cell.counterAxisAlignItems = 'CENTER';
    cell.clipsContent = true;

    let instance: InstanceNode | null = null;
    if (node) {
      try { instance = node.createInstance(); } catch (_) { instance = null; }
    }
    if (instance) {
      cell.appendChild(instance);
      // Scale the whole instance down proportionally to fit the cell — never
      // up. rescale() preserves the internal auto-layout (no squished fields),
      // unlike HUG, which collapses FILL children like an input's text area.
      const iw = safeGet(() => instance!.width);
      if (typeof iw === 'number' && iw > cellContentW) {
        try { instance.rescale(cellContentW / iw); } catch (_) { /* keep intrinsic size */ }
      }
      // Keep the (possibly rescaled) intrinsic size; do not let the cell
      // stretch or hug-collapse it.
      instance.layoutSizingHorizontal = 'FIXED';
      instance.layoutSizingVertical = 'FIXED';
    } else {
      // No variant exists for this exact combination — say so rather than
      // leaving an unexplained blank cell.
      createText(cell, '—', {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textTertiary,
      });
    }
  };

  outerCombos.forEach((outerCombo, groupIdx) => {
    if (groupIdx > 0) {
      // Separates one group's table from the next — without it, the last
      // row of one group and the title of the next run together.
      const divider = createDivider(section, sectionWidth);
      divider.layoutSizingHorizontal = 'FILL';
    }

    const block = createFrame(section, 'Variant Group', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: DESIGN.spacing.sm,
    });
    block.layoutSizingHorizontal = 'FILL';

    if (outerGroups.length > 0) {
      const title = outerGroups.map((g) => `${g.property} = ${outerCombo[g.property]}`).join('  ·  ');
      const titleBadge = createFrame(block, 'Group Title', {
        autoLayout: true,
        layoutMode: 'HORIZONTAL',
        padding: { top: 4, right: 10, bottom: 4, left: 10 },
        background: { r: 0.93, g: 0.95, b: 0.99 },
        cornerRadius: DESIGN.radius.sm,
      });
      createText(titleBadge, title, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.semibold,
        color: DESIGN.colors.primary,
      });
    }

    const table = createFrame(block, 'Matrix', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: gap,
    });
    table.layoutSizingHorizontal = 'FILL';

    // Header row: blank corner (over the row-header column, if any) + one
    // header per column value.
    const HEADER_ROW_HEIGHT = 40;
    const headerRow = createFrame(table, 'Header Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: gap,
    });
    // Pin the header row to a compact fixed height instead of hugging its
    // content. resize() resets both sizing modes to FIXED, so re-apply the
    // horizontal FILL afterwards and keep the vertical axis FIXED at 40px.
    headerRow.resize(headerRow.width, HEADER_ROW_HEIGHT);
    headerRow.layoutSizingHorizontal = 'FILL';
    headerRow.layoutSizingVertical = 'FIXED';
    headerRow.counterAxisAlignItems = 'CENTER';
    if (rowGroup) {
      // Not auto-layout: the empty "Corner" spacer has no children to hug
      // to, so under auto-sizing it silently kept Figma's ~100px default
      // new-frame height, which then dragged headerRow's own hug height up
      // with it. Giving it an explicit fixed size here (via the plain
      // frame.resize() path, not an auto-layout hug/FIXED-mode mismatch)
      // avoids that, and headerRow naturally hugs down to HEADER_ROW_HEIGHT.
      const corner = createFrame(headerRow, 'Corner', { width: rowHeaderW, height: HEADER_ROW_HEIGHT });
      corner.layoutSizingHorizontal = 'FIXED';
      corner.layoutSizingVertical = 'FIXED';
    }
    for (const colVal of colGroup.values) {
      const headerCell = createFrame(headerRow, 'Col Header', {
        autoLayout: true,
        layoutMode: 'VERTICAL',
      });
      headerCell.layoutSizingHorizontal = 'FILL';
      headerCell.layoutSizingVertical = 'FILL';
      headerCell.counterAxisAlignItems = 'CENTER';
      headerCell.primaryAxisAlignItems = 'CENTER';
      createText(headerCell, colVal, {
        fontSize: DESIGN.typography.sizes.xs,
        fontWeight: DESIGN.typography.weights.semibold,
        color: DESIGN.colors.textSecondary,
      });
    }

    const rowValues: Array<string | undefined> = rowGroup ? rowGroup.values : [undefined];
    for (const rowVal of rowValues) {
      const row = createFrame(table, 'Row', {
        autoLayout: true,
        layoutMode: 'HORIZONTAL',
        spacing: gap,
      });
      row.layoutSizingHorizontal = 'FILL';
      row.counterAxisAlignItems = 'CENTER';

      if (rowGroup && rowVal !== undefined) {
        const rowHeader = createFrame(row, 'Row Header', { width: rowHeaderW, autoLayout: true, layoutMode: 'VERTICAL' });
        rowHeader.layoutSizingHorizontal = 'FIXED';
        createText(rowHeader, rowVal, {
          fontSize: DESIGN.typography.sizes.xs,
          fontWeight: DESIGN.typography.weights.semibold,
          color: DESIGN.colors.textSecondary,
        });
      }

      for (const colVal of colGroup.values) {
        const combo: Record<string, string> = { ...outerCombo, [colGroup.property]: colVal };
        if (rowGroup && rowVal !== undefined) combo[rowGroup.property] = rowVal;
        renderDataCell(row, findVariantNode(variantNodes, combo));
      }
    }
  });

  if (omittedCombos.length > 0) {
    const omittedLabels = omittedCombos
      .map((combo) => outerGroups.map((g) => `${g.property}=${combo[g.property]}`).join(', '))
      .join('  ·  ');
    const note = createText(section, `+ ${omittedCombos.length} more variant group${omittedCombos.length === 1 ? '' : 's'} not shown: ${omittedLabels}`, {
      fontSize: DESIGN.typography.sizes.xs,
      fontWeight: DESIGN.typography.weights.regular,
      color: DESIGN.colors.textTertiary,
    });
    note.textAutoResize = 'HEIGHT';
    note.layoutSizingHorizontal = 'FILL';
    note.layoutSizingVertical = 'HUG';
  }

  return true;
}

// ── Modes section ─────────────────────────────────────────────────────────────

async function renderModesSection(docContainer: FrameNode, specSource: any, sectionWidth: number): Promise<void> {
  try {
    const collections = (figma.variables.getLocalVariableCollections() as any[]) || [];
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
        instance.layoutSizingHorizontal = 'HUG';
        instance.layoutSizingVertical = 'HUG';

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

  // Use smart positioning to place document to the right of existing docs
  const position = findOptimalDocPosition(currentPage, selectedNode);
  const componentName = selectedNode?.name || components?.[0]?.name || 'Component';
  const isSingleComponent = !components || components.length <= 1;
  const sectionWidth = DOC_WIDTH - DOC_PADDING * 2;

  // ── Document container ────────────────────────────────────────────────────
  const docContainer = createFrame(currentPage, `${componentName} — Specs`, {
    width: DOC_WIDTH,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN.spacing.xxl,
    padding: DOC_PADDING,
    background: DESIGN.colors.white,
    cornerRadius: DESIGN.radius.lg,
  });
  docContainer.x = position.x;
  docContainer.y = position.y;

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
  const anatCount = components?.[0]?.anatomy?.length || 0;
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
    placeDocClearOfOverlaps(currentPage, docContainer, selectedNode);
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

  // ── 1. Anatomy (moved first for better scannability) ────────────────────────
  if (includeAnatomy && isSingleComponent && components.length > 0) {
    let anatomy: any[] = components[0].anatomy || [];

    // If anatomy is incomplete (< 3 parts), extract from instance
    if (anatomy.length < 3 && selectedNode) {
      try {
        const sourceNode = selectedNode.type === 'COMPONENT_SET'
          ? (safeGet(() => selectedNode.defaultVariant) || selectedNode)
          : selectedNode;
        const allInstanceNodes = extractAllNodesFromInstance(sourceNode);
        if (allInstanceNodes.length > 0) {
          anatomy = allInstanceNodes.map((n: any) => ({
            name: n.name,
            description: '',
            nodeId: n.id,
            nodeType: n.type,
          }));
        }
      } catch (_) { /* use original anatomy */ }
    }

    if (anatomy.length > 0) {
      const anatomySection = await createDocSection(docContainer, 'Anatomy', sectionWidth, 'The named parts of this component. Numbers match the diagram.');

      if (selectedNode) {
        createAnatomyDiagram(anatomySection, selectedNode, anatomy, sectionWidth);
      }

      renderAnatomyList(anatomySection, anatomy, 1, selectedNode);

      // Layers that only exist in some variants (e.g. an error message) get
      // their own exhibit, numbered on from the main list.
      try {
        const known = new Set<string>(anatomy.map((p: any) => String(p.name || p.partName || '').toLowerCase().trim()));
        const revealed = findRevealedParts(selectedNode, known);
        let next = anatomy.length + 1;
        for (const g of revealed) {
          const head = createFrame(anatomySection, 'Revealed Head', { autoLayout: true, layoutMode: 'VERTICAL', spacing: 2 });
          head.layoutSizingHorizontal = 'FILL';
          createText(head, `Appears in ${g.title}`, {
            fontSize: DESIGN.typography.sizes.lg,
            fontWeight: DESIGN.typography.weights.semibold,
            color: DESIGN.colors.text,
          }).textAutoResize = 'WIDTH_AND_HEIGHT';
          createText(head, 'Only the layers this variant adds are marked.', {
            fontSize: DESIGN.typography.sizes.sm,
            fontWeight: DESIGN.typography.weights.regular,
            color: DESIGN.colors.textSecondary,
          }).textAutoResize = 'WIDTH_AND_HEIGHT';
          createAnatomyDiagram(anatomySection, selectedNode, g.parts, sectionWidth, { variant: g.variant, numberOffset: next - 1 });
          renderAnatomyList(anatomySection, g.parts, next, selectedNode);
          next += g.parts.length;
        }
      } catch (_) { /* extra exhibits are best-effort */ }
    }
  }

  // ── 2. Properties (all component property definitions) ────────────────────
  const variantGroups: any[] = components[0]?.variantGroups || [];
  const variantCombinations: string[] = components[0]?.variantCombinations || [];

  if (includeProps && specSource) {
    // Definitions live on the component set (a variant child can't report them).
    const defsSource = selectedNode?.type === 'COMPONENT_SET' ? selectedNode : specSource;
    try {
      await renderPropsSection(docContainer, defsSource, specSource, sectionWidth);
    } catch (_) { /* properties are best-effort */ }
  }

  // ── 2b. Modes (variable-mode side-by-side previews) ─────────────────────────
  if (renderOptions?.includeModes === true && isSingleComponent && specSource) {
    await renderModesSection(docContainer, specSource, sectionWidth);
  }

  // ── 3. Variants Table with previews ─────────────────────────────────────────
  if (variantCombinations.length > 0 && selectedNode) {
    const variantsSection = await createDocSection(docContainer, 'Variants', sectionWidth, 'Every combination of the variant properties.');

    // Render as a proper row/column matrix (grouped by property, not one
    // flat list) — falls back to a plain text list below if it can't build
    // a matrix for this component (e.g. not a component set).
    let renderedMatrix = false;
    try {
      renderedMatrix = renderVariantsMatrix(variantsSection, selectedNode, variantGroups, sectionWidth);
    } catch (_) {
      renderedMatrix = false;
    }

    if (!renderedMatrix) {
      // Fallback: just show text list without previews
      const variantsList = createFrame(variantsSection, 'Variants List', {
        autoLayout: true,
        layoutMode: 'VERTICAL',
        spacing: DESIGN.spacing.xs,
      });
      variantsList.layoutSizingHorizontal = 'FILL';

      variantCombinations.forEach((combo, idx) => {
        const card = createFrame(variantsList, `Variant ${idx + 1}`, {
          autoLayout: true,
          layoutMode: 'HORIZONTAL',
          spacing: DESIGN.spacing.md,
          padding: { top: DESIGN.spacing.sm, right: DESIGN.spacing.md, bottom: DESIGN.spacing.sm, left: DESIGN.spacing.md },
          background: DESIGN.colors.white,
          cornerRadius: DESIGN.radius.sm,
          borderColor: DESIGN.colors.border,
          borderWidth: 1,
        });
        card.layoutSizingHorizontal = 'FILL';

        const numBadge = createFrame(card, 'Number', {
          autoLayout: true,
          layoutMode: 'HORIZONTAL',
          spacing: 0,
          padding: { top: 2, right: 6, bottom: 2, left: 6 },
          cornerRadius: DESIGN.radius.sm,
        });
        createText(numBadge, String(idx + 1).padStart(2, '0'), {
          fontSize: 10,
          fontWeight: DESIGN.typography.weights.semibold,
          color: DESIGN.colors.primary,
        });

        const textFrame = createFrame(card, 'Variant Details', {
          autoLayout: true,
          layoutMode: 'HORIZONTAL',
          padding: { top: DESIGN.spacing.xs, right: DESIGN.spacing.sm, bottom: DESIGN.spacing.xs, left: DESIGN.spacing.sm },
          cornerRadius: DESIGN.radius.sm,
        });
        textFrame.layoutSizingHorizontal = 'FILL';

        const text = createText(textFrame, combo, {
          fontSize: DESIGN.typography.sizes.sm,
          fontWeight: DESIGN.typography.weights.regular,
          color: DESIGN.colors.text,
        });
        text.textAutoResize = 'HEIGHT';
        text.layoutSizingHorizontal = 'FILL';
        text.layoutSizingVertical = 'HUG';
      });
    }
  }

  // ── 4. Auto Layout (exclude Direction which is in Properties) ─────────────
  if (specSource) {
    const { autoLayout: alSpecs } = extractNodeSpecsWithIcons(specSource);
    // Filter out Direction since it's already in Properties
    const filteredSpecs = alSpecs.filter((spec: any) => !spec.label.includes('DIRECTION'));
    if (filteredSpecs.length > 0) {
      const alSection = await createDocSection(docContainer, 'Auto Layout', sectionWidth, 'How the component arranges and spaces its content.');
      await createPropertyCards(alSection, filteredSpecs.map(s => ({ label: s.label, value: s.value, icon: specIconForLabel(s.label) })), true);
    }
  }

  // ── 5. Appearance ─────────────────────────────────────────────────────────
  if (specSource) {
    const { appearance: appSpecs } = extractNodeSpecs(specSource);
    if (appSpecs.length > 0) {
      const appSection = await createDocSection(docContainer, 'Appearance', sectionWidth, 'Fill, stroke, radius and opacity of the base component.');
      await createPropertyCards(appSection, appSpecs.map(s => ({ label: s.label, value: s.value, icon: specIconForLabel(s.label) })), true);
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

    // ── 5. Anatomy (skip if already rendered for single component) ───────────
    const anatomy: any[] = component.anatomy || [];
    if (includeAnatomy && anatomy.length > 0 && !isSingleComponent) {
      const anatomySection = await createDocSection(contentParent, 'Anatomy', sectionWidth);

      if (selectedNode) {
        createAnatomyDiagram(anatomySection, selectedNode, anatomy, sectionWidth);
      }

      // Anatomy list: card per part with number, name, type tag, description, spec chips
      const anatomyList = createFrame(anatomySection, 'Anatomy List', {
        autoLayout: true,
        layoutMode: 'VERTICAL',
        spacing: DESIGN.spacing.xs,
      });
      anatomyList.layoutSizingHorizontal = 'FILL';

      // Indent each row by its nesting depth and number only the top-level
      // (depth-0) parts, so the list mirrors the component tree and its numbers
      // line up with the diagram's top-level callouts.
      const INDENT_STEP = 16;
      let topLevelNum = 0;
      anatomy.forEach((part: any, i: number) => {
        const depth = Math.max(0, part.depth ?? 0);
        const label = part.name || part.partName || '—';
        const role = part.description || part.role || '';
        const nodeType = (part.nodeType || '').toUpperCase();

        const card = createFrame(anatomyList, `Anatomy ${i + 1}`, {
          autoLayout: true,
          layoutMode: 'HORIZONTAL',
          spacing: DESIGN.spacing.md,
          padding: { top: DESIGN.spacing.sm, right: DESIGN.spacing.md, bottom: DESIGN.spacing.sm, left: DESIGN.spacing.md + depth * INDENT_STEP },
          background: DESIGN.colors.white,
          cornerRadius: DESIGN.radius.sm,
          borderColor: DESIGN.colors.border,
          borderWidth: 1,
        });
        card.layoutSizingHorizontal = 'FILL';
        card.counterAxisAlignItems = 'MIN';

        // Number badge (left column)
        const numBadge = createFrame(card, 'Num', {
          autoLayout: true,
          layoutMode: 'VERTICAL',
          padding: { top: 2, right: 0, bottom: 0, left: 0 },
        });
        if (depth === 0) topLevelNum += 1;
        createText(numBadge, depth === 0 ? String(topLevelNum).padStart(2, '0') : '', {
          fontSize: DESIGN.typography.sizes.xs,
          fontWeight: DESIGN.typography.weights.bold,
          color: DESIGN.colors.primary,
          width: 20,
        });

        // Content column (right)
        const content = createFrame(card, 'Content', {
          autoLayout: true,
          layoutMode: 'VERTICAL',
          spacing: 4,
        });
        content.layoutSizingHorizontal = 'FILL';

        // Name + type tag on same row
        const nameRow = createFrame(content, 'Name Row', {
          autoLayout: true,
          layoutMode: 'HORIZONTAL',
          spacing: DESIGN.spacing.xs,
        });
        nameRow.layoutSizingHorizontal = 'FILL';
        nameRow.counterAxisAlignItems = 'CENTER';

        const nameText = createText(nameRow, label, {
          fontSize: DESIGN.typography.sizes.sm,
          fontWeight: DESIGN.typography.weights.semibold,
          color: DESIGN.colors.text,
        });
        nameText.layoutSizingHorizontal = 'FILL';
        nameText.layoutSizingVertical = 'FILL';

        if (nodeType) {
          const typeTag = createFrame(nameRow, 'Type Tag', {
            autoLayout: true,
            layoutMode: 'HORIZONTAL',
            spacing: 0,
            padding: { top: 2, right: 6, bottom: 2, left: 6 },
            background: { r: 0.93, g: 0.95, b: 0.99 },
            cornerRadius: DESIGN.radius.sm,
          });
          createText(typeTag, nodeType, {
            fontSize: 9,
            fontWeight: DESIGN.typography.weights.medium,
            color: DESIGN.colors.primary,
          });
        }

        if (role) {
          const roleFrame = createFrame(content, 'Role', {
            autoLayout: true,
            layoutMode: 'HORIZONTAL',
            spacing: 0,
          });
          roleFrame.layoutSizingHorizontal = 'FILL';
          const roleT = createText(roleFrame, role, {
            fontSize: DESIGN.typography.sizes.xs,
            fontWeight: DESIGN.typography.weights.regular,
            color: DESIGN.colors.textSecondary,
          });
          roleT.textAutoResize = 'HEIGHT';
          roleT.layoutSizingHorizontal = 'FILL';
          roleT.layoutSizingVertical = 'HUG';
        }

        // Figma property chips
        if (selectedNode) {
          renderPartSpecs(content, part.nodeId, label, selectedNode);
        }
      });

    }

    // ── 5b. Modes (per component; capped so large multi-component docs don't balloon) ──
    if (renderOptions?.includeModes === true && !isSingleComponent && components.length <= 12 && component.id) {
      try {
        const compNode = safeGet(() => figma.getNodeById(component.id));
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
    if (bindings) {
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
    if (specDetails.length > 0) {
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

    // ── 8. Best Practices (Dos & Donts) ────────────────────────────────────────
    const dos: string[] = component.usage?.dos || [];
    const donts: string[] = component.usage?.donts || [];

    if (dos.length > 0 || donts.length > 0) {
      const practicesSection = await createDocSection(contentParent, 'Best Practices', sectionWidth);
      const practicesRow = createFrame(practicesSection, 'Practices Columns', {
        autoLayout: true,
        layoutMode: 'HORIZONTAL',
        spacing: DESIGN.spacing.md,
      });
      practicesRow.layoutSizingHorizontal = 'FILL';

      // Dos column
      if (dos.length > 0) {
        const dosCol = createFrame(practicesRow, 'Dos', {
          autoLayout: true,
          layoutMode: 'VERTICAL',
          spacing: DESIGN.spacing.xs,
          padding: DESIGN.spacing.md,
          background: { r: 0.94, g: 0.99, b: 0.96 },
          borderColor: DESIGN.colors.success,
          borderWidth: 1,
          cornerRadius: DESIGN.radius.sm,
        });
        dosCol.layoutSizingHorizontal = 'FILL';
        createText(dosCol, '✓  Do', { fontSize: DESIGN.typography.sizes.sm, fontWeight: DESIGN.typography.weights.semibold, color: DESIGN.colors.success });
        for (const item of dos) {
          if (item) {
            const t = createText(dosCol, `• ${item}`, { fontSize: DESIGN.typography.sizes.xs, fontWeight: DESIGN.typography.weights.regular, color: DESIGN.colors.text });
            t.textAutoResize = 'HEIGHT';
            t.layoutSizingHorizontal = 'FILL';
            t.layoutSizingVertical = 'HUG';
          }
        }
      }

      // Donts column
      if (donts.length > 0) {
        const dontsCol = createFrame(practicesRow, 'Donts', {
          autoLayout: true,
          layoutMode: 'VERTICAL',
          spacing: DESIGN.spacing.xs,
          padding: DESIGN.spacing.md,
          background: { r: 1, g: 0.94, b: 0.94 },
          borderColor: { r: 0.9, g: 0.2, b: 0.2 },
          borderWidth: 1,
          cornerRadius: DESIGN.radius.sm,
        });
        dontsCol.layoutSizingHorizontal = 'FILL';
        createText(dontsCol, '✕  Don\'t', { fontSize: DESIGN.typography.sizes.sm, fontWeight: DESIGN.typography.weights.semibold, color: { r: 0.9, g: 0.1, b: 0.1 } });
        for (const item of donts) {
          if (item) {
            const t = createText(dontsCol, `• ${item}`, { fontSize: DESIGN.typography.sizes.xs, fontWeight: DESIGN.typography.weights.regular, color: DESIGN.colors.text });
            t.textAutoResize = 'HEIGHT';
            t.layoutSizingHorizontal = 'FILL';
            t.layoutSizingVertical = 'HUG';
          }
        }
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

  placeDocClearOfOverlaps(currentPage, docContainer, selectedNode);
  focusViewportOnDoc(currentPage, docContainer);
  return currentPage.id;
}
