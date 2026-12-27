// ─── Anatomy ────────────────────────────────────────────────────────────────
// A numbered diagram, one card per part, and a table of the layout containers.
// "Parts" are what a reader can see or swap: text, shapes, painted frames and
// nested components. Unpainted wrappers are layout, so they go in the table.

import { variableById, styleById } from '../figma-lookup';
import { createFrame, createText, createSurface, createRow, formatSpecValue, DESIGN } from './figma-primitives';
import { pickSide, spread, type Box, type Side } from './geometry';

type Spec = { label: string; value: string };
export type SpecsOf = (node: any) => { autoLayout: Spec[]; appearance: Spec[]; typography: Spec[] };

export interface Part { node: any; name: string; type: string; count: number }
export interface Container { node: any; name: string; depth: number }

const MAX_PARTS = 16;

function safeGet<T>(fn: () => T): T | undefined {
  try { return fn(); } catch (_) { return undefined; }
}

const nameKey = (n: unknown) => String(n || '').toLowerCase().trim();
const kids = (n: any) => (Array.from(safeGet(() => n.children) || []) as any[])
  .filter((c) => c && safeGet(() => c.visible) !== false);

function isPainted(n: any): boolean {
  const visible = (list: any) => Array.isArray(list) && list.some((p) => p && p.visible !== false);
  return visible(safeGet(() => n.fills)) || visible(safeGet(() => n.strokes)) || visible(safeGet(() => n.effects));
}

/** Split a component's layer tree into numbered parts and layout containers. */
export function collectParts(root: any): { parts: Part[]; containers: Container[] } {
  const parts: Part[] = [];
  const containers: Container[] = [{ node: root, name: 'Component', depth: 0 }];
  const seen = new Map<string, Part>();

  const visit = (node: any, depth: number) => {
    const type = String(node.type);
    const isWrapper = type === 'FRAME' || type === 'GROUP';
    const hasKids = kids(node).length > 0;
    const autoLayout = !!safeGet(() => node.layoutMode) && node.layoutMode !== 'NONE';

    if (isWrapper && autoLayout) containers.push({ node, name: node.name, depth });
    if (isWrapper && !isPainted(node)) {
      kids(node).forEach((c) => visit(c, depth + 1));
      return;
    }

    // Repeated items (list rows, dots) are marked once and counted.
    const key = `${node.name}|${type}|${Math.round(node.width)}x${Math.round(node.height)}`;
    const twin = seen.get(key);
    if (twin) { twin.count++; return; }
    const part = { node, name: String(node.name), type, count: 1 };
    seen.set(key, part);
    parts.push(part);

    // Nested components have their own spec; don't expose their internals.
    if (type !== 'INSTANCE' && hasKids) kids(node).forEach((c) => visit(c, depth + 1));
  };

  kids(root).forEach((c) => visit(c, 1));
  return { parts, containers };
}

/** The variant that shows the most parts; the default wins ties. */
export function pickVariant(node: any): any {
  if (node?.type !== 'COMPONENT_SET') return node;
  const fallback = safeGet(() => node.defaultVariant) || kids(node)[0];
  let best = fallback;
  let score = best ? collectParts(best).parts.length : -1;
  (Array.from(safeGet(() => node.children) || []) as any[]).slice(0, 60).forEach((v) => {
    const s = collectParts(v).parts.length;
    if (s > score) { best = v; score = s; }
  });
  return best;
}

/** An instance with every boolean property on, so optional parts are present. */
function createFullInstance(component: any, variant: any): any {
  const instance = variant.createInstance();
  const defs = (safeGet(() => component.componentPropertyDefinitions) || {}) as Record<string, any>;
  const on: Record<string, boolean> = {};
  Object.keys(defs).forEach((k) => { if (defs[k].type === 'BOOLEAN') on[k] = true; });
  if (Object.keys(on).length) safeGet(() => instance.setProperties(on));
  return instance;
}

export function countParts(component: any): number {
  const variant = pickVariant(component);
  if (typeof variant?.createInstance !== 'function') return 0;
  const instance = createFullInstance(component, variant);
  const count = collectParts(instance).parts.length;
  instance.remove();
  return count;
}

/** Shapes are often renamed between variants (e.g. a cursor), so match by look. */
function lookOf(p: Part): string | null {
  if (p.type === 'TEXT' || p.type === 'INSTANCE' || p.type === 'FRAME' || p.type === 'GROUP') return null;
  return `${p.type}|${Math.round(p.node.width)}x${Math.round(p.node.height)}|${hexOf(p.node, 'fills')?.hex ?? ''}`;
}

/** Parts other variants add to `shown`, each with the properties that reveal it. */
export function extraParts(component: any, variant: any, shown: Part[]): Array<{ part: Part; when: string }> {
  if (component?.type !== 'COMPONENT_SET') return [];
  const names = new Set(shown.map((p) => nameKey(p.name)));
  const looks = new Set(shown.map(lookOf).filter(Boolean));
  const base = String(variant.name).split(',').map((x) => x.trim());
  const out: Array<{ part: Part; when: string }> = [];

  for (const v of (Array.from(component.children) as any[]).slice(0, 60)) {
    for (const part of collectParts(v).parts) {
      const look = lookOf(part);
      if (names.has(nameKey(part.name)) || (look && looks.has(look))) continue;
      names.add(nameKey(part.name));
      if (look) looks.add(look);
      const when = String(v.name).split(',').map((x) => x.trim())
        .filter((x) => !base.includes(x)).map((x) => x.replace('=', ' = ')).join(' · ');
      out.push({ part, when });
    }
  }
  return out;
}

// ── Diagram ──────────────────────────────────────────────────────────────────

const BADGE = 22;
const STUB = 36;    // component edge → badge
const GUTTER = 96;  // canvas space on every side of the artwork
const LINE = 1;

function createBadge(num: number): FrameNode {
  const badge = figma.createFrame();
  badge.name = `Callout ${num}`;
  badge.resize(BADGE, BADGE);
  badge.cornerRadius = BADGE / 2;
  badge.fills = [{ type: 'SOLID', color: DESIGN.colors.primary }];
  badge.layoutMode = 'VERTICAL';
  badge.primaryAxisSizingMode = 'FIXED';
  badge.counterAxisSizingMode = 'FIXED';
  badge.primaryAxisAlignItems = 'CENTER';
  badge.counterAxisAlignItems = 'CENTER';
  const t = figma.createText();
  t.fontName = { family: DESIGN.typography.fontFamily, style: DESIGN.typography.weights.bold };
  t.fontSize = 11;
  t.characters = String(num);
  t.fills = [{ type: 'SOLID', color: DESIGN.colors.white }];
  badge.appendChild(t);
  return badge;
}

/** Draw the artwork with each of `marks` outlined and numbered. */
function createDiagram(parent: FrameNode, instance: any, marks: Array<{ part: Part; num: number }>, width: number): void {

  // Enlarge small components so parts are tellable apart; shrink ones that
  // would not fit, so the artwork is never cut off.
  const fit = (width - GUTTER * 2) / instance.width;
  const scale = fit < 1 ? fit : Math.max(1, Math.min(2, fit, 360 / instance.height));
  if (Math.abs(scale - 1) > 0.01) instance.rescale(scale);

  const w = instance.width;
  const h = instance.height;
  const height = Math.round(h + GUTTER * 2);
  const ox = Math.round((width - w) / 2);
  const oy = GUTTER;

  const diagram = createFrame(parent, 'Anatomy Diagram', {
    width, height, background: DESIGN.colors.background, cornerRadius: DESIGN.radius.md,
  });
  diagram.layoutSizingHorizontal = 'FILL';
  diagram.appendChild(instance);
  instance.x = ox;
  instance.y = oy;

  // Boxes relative to the artwork, matched to parts by the same walk.
  const origin = safeGet(() => instance.absoluteBoundingBox) as Box | undefined;
  if (!origin) return;
  const live = collectParts(instance).parts;
  const used = new Set<Part>();
  const placed = marks.map(({ part, num }) => {
    const match = live.find((p) => !used.has(p) && p.name === part.name && p.type === part.type);
    if (!match) return null;
    used.add(match);
    const b = safeGet(() => match.node.absoluteBoundingBox) as Box | undefined;
    if (!b) return null;
    return { num, box: { x: b.x - origin.x, y: b.y - origin.y, width: b.width, height: b.height } };
  }).filter((m): m is { num: number; box: Box } => m !== null);

  const contains = (a: Box, b: Box) => a !== b && b.x >= a.x && b.y >= a.y
    && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
  const sided = placed.map((m) => ({
    ...m,
    side: pickSide(m.box, placed.filter((o) => o !== m).map((o) => o.box), w, h),
    // A part that holds others is anchored off-centre, so its leader does not
    // run along the same line as its child's.
    at: placed.some((o) => contains(m.box, o.box)) ? 0.85 : 0.5,
  }));

  const rect = (x: number, y: number, rw: number, rh: number, name: string) => {
    const r = figma.createRectangle();
    r.name = name;
    r.resize(Math.max(rw, 0.01), Math.max(rh, 0.01));
    r.x = x;
    r.y = y;
    r.fills = [{ type: 'SOLID', color: DESIGN.colors.primary }];
    diagram.appendChild(r);
    return r;
  };
  const segment = (x1: number, y1: number, x2: number, y2: number) => {
    rect(Math.min(x1, x2) - (x1 === x2 ? LINE / 2 : 0), Math.min(y1, y2) - (y1 === y2 ? LINE / 2 : 0),
      x1 === x2 ? LINE : Math.abs(x2 - x1), y1 === y2 ? LINE : Math.abs(y2 - y1), 'Leader');
  };

  sided.forEach(({ box, num }) => {
    const o = rect(ox + box.x, oy + box.y, box.width, box.height, `Outline ${num}`);
    o.fills = [];
    o.strokes = [{ type: 'SOLID', color: DESIGN.colors.primary }];
    o.strokeWeight = 1;
    o.dashPattern = [3, 3];
  });

  (['top', 'bottom', 'left', 'right'] as Side[]).forEach((side) => {
    const group = sided.filter((m) => m.side === side);
    if (group.length === 0) return;
    const horizontal = side === 'top' || side === 'bottom';
    const ideals = group.map((m) => horizontal
      ? ox + m.box.x + m.box.width * m.at
      : oy + m.box.y + m.box.height * m.at);
    const slots = spread(ideals, BADGE + 8, BADGE, (horizontal ? width : height) - BADGE);

    group.forEach((m, i) => {
      // Anchor on the part's edge that faces the badge, so the dot never
      // covers the content it points at.
      const ax = side === 'left' ? ox + m.box.x : side === 'right' ? ox + m.box.x + m.box.width : ideals[i];
      const ay = side === 'top' ? oy + m.box.y : side === 'bottom' ? oy + m.box.y + m.box.height : ideals[i];
      const out = side === 'top' || side === 'left' ? -1 : 1;
      const edge = side === 'top' ? oy : side === 'bottom' ? oy + h : side === 'left' ? ox : ox + w;
      const elbow = edge + out * (STUB / 2);
      const end = edge + out * STUB;

      if (horizontal) {
        segment(ax, ay, ax, elbow);
        segment(ax, elbow, slots[i], elbow);
        segment(slots[i], elbow, slots[i], end);
      } else {
        segment(ax, ay, elbow, ay);
        segment(elbow, ay, elbow, slots[i]);
        segment(elbow, slots[i], end, slots[i]);
      }

      const dot = figma.createEllipse();
      dot.name = 'Anchor';
      dot.resize(6, 6);
      dot.x = ax - 3;
      dot.y = ay - 3;
      dot.fills = [{ type: 'SOLID', color: DESIGN.colors.primary }];
      diagram.appendChild(dot);

      const badge = createBadge(m.num);
      diagram.appendChild(badge);
      const half = BADGE / 2;
      badge.x = (horizontal ? slots[i] : end + out * half) - half;
      badge.y = (horizontal ? end + out * half : slots[i]) - half;
    });
  });

  if (Math.abs(scale - 1) > 0.01) {
    createText(parent, `Shown at ${Math.round(scale * 100)}%`, {
      fontSize: DESIGN.typography.sizes.xs,
      color: DESIGN.colors.textTertiary,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';
  }
}

// ── Part cards ───────────────────────────────────────────────────────────────

const TYPE_NAMES: Record<string, string> = {
  TEXT: 'Text', INSTANCE: 'Component', FRAME: 'Frame', GROUP: 'Group',
  RECTANGLE: 'Shape', ELLIPSE: 'Shape', VECTOR: 'Vector', BOOLEAN_OPERATION: 'Vector',
};

function variableName(id: any): string | null {
  return safeGet(() => (id ? variableById(id)?.name : null)) || null;
}

/** The variable or shared style behind a paint, if any. */
function tokenFor(node: any, kind: 'fills' | 'strokes'): string | null {
  const bound = safeGet(() => node.boundVariables?.[kind]?.[0]?.id);
  const styleId = safeGet(() => (kind === 'fills' ? node.fillStyleId : node.strokeStyleId));
  const style = typeof styleId === 'string' && styleId ? safeGet(() => styleById(styleId)?.name) : null;
  return variableName(bound) || style || null;
}

/** Component properties that drive this layer. */
function propRefs(node: any): Spec[] {
  const refs = (safeGet(() => node.componentPropertyReferences) || {}) as Record<string, string>;
  const clean = (k: string) => k.replace(/#\d+:?\d*$/g, '').replace(/_/g, ' ').trim();
  const out: Spec[] = [];
  if (refs.visible) out.push({ label: 'Shown by', value: clean(refs.visible) });
  if (refs.characters) out.push({ label: 'Text from', value: clean(refs.characters) });
  if (refs.mainComponent) out.push({ label: 'Swapped by', value: clean(refs.mainComponent) });
  return out;
}

function hexOf(node: any, kind: 'fills' | 'strokes'): { hex: string; color: RGB } | null {
  const paints = safeGet(() => node[kind]);
  if (!Array.isArray(paints)) return null;
  const p = paints.find((x: any) => x?.type === 'SOLID' && x.visible !== false);
  if (!p) return null;
  const h = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return { hex: `#${h(p.color.r)}${h(p.color.g)}${h(p.color.b)}`.toUpperCase(), color: p.color };
}

/** At most a handful of facts per part; a token name beats a raw value. */
function partFacts(node: any, specsOf: SpecsOf): Array<Spec & { swatch?: RGB }> {
  const { autoLayout, appearance, typography } = specsOf(node);
  const get = (list: Spec[], label: string) => list.find((x) => x.label === label)?.value;
  const out: Array<Spec & { swatch?: RGB }> = [];

  if (node.type === 'TEXT') {
    const styleId = safeGet(() => node.textStyleId);
    const style = typeof styleId === 'string' && styleId ? safeGet(() => styleById(styleId)?.name) : null;
    const size = [get(typography, 'Size'), get(typography, 'Line height')].filter(Boolean).join(' / ');
    const font = get(typography, 'Font')?.replace(/\s{2,}/g, ' ');
    out.push({ label: 'Type', value: style || [font, size].filter(Boolean).join(', ') });
  } else {
    out.push({ label: 'Size', value: `${Math.round(node.width)} × ${Math.round(node.height)}px` });
  }

  (['fills', 'strokes'] as const).forEach((kind) => {
    const paint = hexOf(node, kind);
    if (!paint) return;
    out.push({ label: kind === 'fills' ? 'Fill' : 'Stroke', value: tokenFor(node, kind) || paint.hex, swatch: paint.color });
  });

  const radius = get(appearance, 'Corner radius');
  if (radius) out.push({ label: 'Radius', value: radius });
  const padding = get(autoLayout, 'Padding');
  if (padding) out.push({ label: 'Padding', value: padding });

  return out.concat(propRefs(node)).filter((s) => s.value);
}

type Mark = { part: Part; num?: number; when?: string };

function createPartCard(parent: FrameNode, { part, num, when }: Mark, width: number, specsOf: SpecsOf): void {
  const card = createFrame(parent, `Part ${num ?? '–'}: ${part.name}`, {
    width,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN.spacing.md,
    padding: DESIGN.spacing.lg,
    borderColor: DESIGN.colors.border,
    borderWidth: 1,
    cornerRadius: DESIGN.radius.md,
  });

  const head = createFrame(card, 'Head', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: 10 });
  head.layoutSizingHorizontal = 'FILL';
  if (num) head.appendChild(createBadge(num));
  const title = createFrame(head, 'Title', { autoLayout: true, layoutMode: 'VERTICAL', spacing: 0 });
  title.layoutSizingHorizontal = 'FILL';
  const name = createText(title, part.name, {
    fontSize: DESIGN.typography.sizes.base,
    fontWeight: DESIGN.typography.weights.semibold,
    color: DESIGN.colors.text,
    lineHeight: DESIGN.typography.lineHeights.base,
  });
  name.textAutoResize = 'HEIGHT';
  name.layoutSizingHorizontal = 'FILL';
  const kind = `${TYPE_NAMES[part.type] || part.type.toLowerCase()}${part.count > 1 ? ` · used ${part.count} times` : ''}`;
  createText(title, when ? `${kind} · only when ${when}` : kind, {
    fontSize: DESIGN.typography.sizes.sm,
    color: DESIGN.colors.textTertiary,
    lineHeight: DESIGN.typography.lineHeights.sm,
    width: 100,
  }).layoutSizingHorizontal = 'FILL';

  const facts = createFrame(card, 'Facts', { autoLayout: true, layoutMode: 'VERTICAL', spacing: 6 });
  facts.layoutSizingHorizontal = 'FILL';
  partFacts(part.node, specsOf).forEach(({ label, value, swatch }) => {
    const row = createFrame(facts, label, { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: DESIGN.spacing.sm });
    row.layoutSizingHorizontal = 'FILL';
    createText(row, label, {
      fontSize: DESIGN.typography.sizes.sm,
      color: DESIGN.colors.textSecondary,
      width: 80,
      lineHeight: DESIGN.typography.lineHeights.sm,
    });
    if (swatch) {
      const s = figma.createRectangle();
      s.resize(12, 12);
      s.cornerRadius = 3;
      s.fills = [{ type: 'SOLID', color: swatch }];
      s.strokes = [{ type: 'SOLID', color: DESIGN.colors.border }];
      row.appendChild(s);
    }
    const v = createText(row, formatSpecValue(value), {
      fontSize: DESIGN.typography.sizes.sm,
      fontWeight: DESIGN.typography.weights.medium,
      color: DESIGN.colors.text,
      width: 100,
      lineHeight: DESIGN.typography.lineHeights.sm,
    });
    v.layoutSizingHorizontal = 'FILL';
  });
}

function createCardGrid(parent: FrameNode, marks: Mark[], width: number, specsOf: SpecsOf): void {
  const grid = createFrame(parent, 'Part Cards', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: DESIGN.spacing.lg });
  grid.layoutSizingHorizontal = 'FILL';
  grid.layoutWrap = 'WRAP';
  grid.counterAxisSpacing = DESIGN.spacing.lg;
  const cardW = Math.floor((width - DESIGN.spacing.lg) / 2);
  marks.forEach((mark) => createPartCard(grid, mark, cardW, specsOf));
}

// ── Section body ─────────────────────────────────────────────────────────────

/** One diagram and one card grid covering every part of the component. */
export function renderAnatomy(section: FrameNode, component: any, width: number, specsOf: SpecsOf): void {
  const variant = pickVariant(component);
  if (typeof variant?.createInstance !== 'function') return;

  // Read specs from an unscaled instance; the diagram scales its own copy.
  const reference = createFullInstance(component, variant);
  try {
    const { parts } = collectParts(reference);
    if (parts.length === 0) {
      createText(section, 'This component has no visible parts to number.', {
        fontSize: DESIGN.typography.sizes.base,
        color: DESIGN.colors.textSecondary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
      return;
    }
    const marks = parts.slice(0, MAX_PARTS).map((part, i) => ({ part, num: i + 1 }));
    const extras = extraParts(component, variant, parts);
    createDiagram(section, createFullInstance(component, variant), marks, width);
    createCardGrid(section, (marks as Mark[]).concat(extras.slice(0, 8)), width, specsOf);

    const hidden = parts.length - marks.length + Math.max(0, extras.length - 8);
    if (hidden > 0) {
      createText(section, `${hidden} more parts are not listed.`, {
        fontSize: DESIGN.typography.sizes.sm,
        color: DESIGN.colors.textTertiary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
    }
  } finally {
    reference.remove();
  }
}

/** One row per auto-layout container, indented like the layer tree. */
export function renderLayoutTable(parent: FrameNode, component: any, specsOf: SpecsOf): boolean {
  const variant = pickVariant(component);
  if (!variant) return false;
  const containers = collectParts(variant).containers
    .filter((c) => safeGet(() => c.node.layoutMode) && c.node.layoutMode !== 'NONE')
    .slice(0, 24);
  if (containers.length < 2) return false; // too little to tabulate

  const COLS = [220, 100, 170, 60, 130, 100];
  const table = createSurface(parent, 'Layout Containers');
  const addRow = (cells: string[], head: boolean, last: boolean, indent = 0) => {
    const row = createRow(table, head ? 'Header' : cells[0], last);
    cells.forEach((value, i) => {
      const t = createText(row, value || '—', {
        fontSize: head ? DESIGN.typography.sizes.sm : DESIGN.typography.sizes.base,
        fontWeight: head || (i === 0) ? DESIGN.typography.weights.medium : DESIGN.typography.weights.regular,
        color: head ? DESIGN.colors.textTertiary : i === 0 ? DESIGN.colors.text : DESIGN.colors.textSecondary,
        width: COLS[i] - (i === 0 ? indent : 0),
        lineHeight: DESIGN.typography.lineHeights.base,
      });
      if (i === cells.length - 1) t.layoutSizingHorizontal = 'FILL';
    });
    row.paddingLeft = indent; // column 0 is narrower by the same amount
  };

  addRow(['Layer', 'Direction', 'Size (w × h)', 'Gap', 'Padding', 'Shown by'], true, false);
  containers.forEach((c, i) => {
    const specs = specsOf(c.node).autoLayout;
    const get = (label: string) => specs.find((x) => x.label === label)?.value;
    addRow([
      c.name,
      get('Direction') || '',
      `${get('Width') || '–'} × ${get('Height') || '–'}`,
      get('Gap') && get('Gap') !== '0px' ? get('Gap')! : '',
      get('Padding') || '',
      propRefs(c.node).find((r) => r.label === 'Shown by')?.value || '',
    ].map(formatSpecValue), false, i === containers.length - 1, Math.min(c.depth, 4) * 12);
  });
  return true;
}
