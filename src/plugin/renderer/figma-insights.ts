// ─── Spec insights ──────────────────────────────────────────────────────────
// Sections that go beyond describing a component: token coverage, changes since
// the last spec, resize behaviour, contrast per state, and spacing redlines.
// All deterministic — computed from the node tree, no inference.

import { createFrame, createText, loadFont, DESIGN } from './figma-primitives';
import { createDocSection } from './figma-primitives';

type RGB = { r: number; g: number; b: number };

function safeGet<T>(fn: () => T): T | undefined {
  try { return fn(); } catch (_) { return undefined; }
}

function toHex(c: RGB): string {
  const h = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
}

function visibleChildren(n: any): any[] {
  const kids = (Array.from(safeGet(() => n.children) || []) as any[]);
  return kids.filter((c) => c && safeGet(() => c.visible) !== false);
}

function walk(root: any, fn: (n: any, depth: number) => void, limit = 400): void {
  let count = 0;
  const go = (n: any, depth: number) => {
    if (count++ > limit) return;
    fn(n, depth);
    visibleChildren(n).forEach((c) => go(c, depth + 1));
  };
  go(root, 0);
}

function solidFill(n: any): RGB | null {
  const fills = safeGet(() => n.fills);
  if (!Array.isArray(fills)) return null;
  const f = fills.find((x: any) => x && x.type === 'SOLID' && x.visible !== false);
  return f ? (f.color as RGB) : null;
}

function varName(id: any): string | null {
  try {
    if (!id) return null;
    const v = figma.variables.getVariableById(id);
    return v ? v.name : null;
  } catch (_) { return null; }
}

// ── Shared small renderers ───────────────────────────────────────────────────

function note(parent: FrameNode, text: string, tone: 'secondary' | 'text' = 'secondary'): void {
  const t = createText(parent, text, {
    fontSize: DESIGN.typography.sizes.base,
    fontWeight: DESIGN.typography.weights.regular,
    color: tone === 'text' ? DESIGN.colors.text : DESIGN.colors.textSecondary,
    lineHeight: DESIGN.typography.lineHeights.base,
  });
  t.textAutoResize = 'HEIGHT';
  t.layoutSizingHorizontal = 'FILL';
}

function surface(parent: FrameNode, name: string): FrameNode {
  const f = createFrame(parent, name, {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: 0,
    padding: { top: 4, right: DESIGN.spacing.lg, bottom: 4, left: DESIGN.spacing.lg },
    background: DESIGN.colors.background,
    cornerRadius: DESIGN.radius.md,
  });
  f.layoutSizingHorizontal = 'FILL';
  return f;
}

function hairlineRow(parent: FrameNode, name: string, last: boolean): FrameNode {
  const row = createFrame(parent, name, {
    autoLayout: true,
    layoutMode: 'HORIZONTAL',
    spacing: DESIGN.spacing.lg,
    padding: { top: 10, right: 0, bottom: 10, left: 0 },
  });
  row.layoutSizingHorizontal = 'FILL';
  row.counterAxisAlignItems = 'MIN';
  row.strokes = [{ type: 'SOLID', color: DESIGN.colors.border }];
  row.strokeTopWeight = 0;
  row.strokeLeftWeight = 0;
  row.strokeRightWeight = 0;
  row.strokeBottomWeight = last ? 0 : 1;
  return row;
}

function fixedText(row: FrameNode, text: string, width: number, opts: { weight?: string; color?: RGB } = {}): TextNode {
  const t = createText(row, text, {
    fontSize: DESIGN.typography.sizes.base,
    fontWeight: opts.weight || DESIGN.typography.weights.regular,
    color: opts.color || DESIGN.colors.textSecondary,
    width,
    lineHeight: DESIGN.typography.lineHeights.base,
  });
  t.textAutoResize = 'HEIGHT';
  return t;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. Token coverage
// ═════════════════════════════════════════════════════════════════════════════

interface CoverageRow { label: string; bound: number; total: number }
interface Suggestion { layer: string; what: string; token: string }

function computeTokenHealth(root: any, foundations: any): { rows: CoverageRow[]; suggestions: Suggestion[] } {
  const rows: Record<string, CoverageRow> = {
    fill: { label: 'Fills', bound: 0, total: 0 },
    stroke: { label: 'Strokes', bound: 0, total: 0 },
    radius: { label: 'Corner radius', bound: 0, total: 0 },
    spacing: { label: 'Spacing', bound: 0, total: 0 },
    text: { label: 'Text styles', bound: 0, total: 0 },
  };
  const suggestions: Suggestion[] = [];
  const seen = new Set<string>();

  const colorTokens: Array<{ hex: string; name: string }> = (foundations?.colors || [])
    .map((t: any) => ({ hex: String(t?.value?.hex || '').toUpperCase(), name: t?.tokenName || t?.label || '' }))
    .filter((t: any) => t.hex && t.name);
  const spaceTokens: Array<{ value: number; name: string }> = [...(foundations?.spacing || []), ...(foundations?.borderRadius || [])]
    .map((t: any) => ({ value: Number(t?.value), name: t?.tokenName || t?.label || '' }))
    .filter((t: any) => !isNaN(t.value) && t.name);

  const suggest = (layer: string, what: string, token: string) => {
    const k = `${layer}|${what}|${token}`;
    if (seen.has(k) || suggestions.length >= 8) return;
    seen.add(k);
    suggestions.push({ layer, what, token });
  };

  walk(root, (n) => {
    const bv: any = safeGet(() => n.boundVariables) || {};
    const name = String(n.name || n.type);

    // fills & strokes
    (['fills', 'strokes'] as const).forEach((kind) => {
      const paints = safeGet(() => n[kind]);
      if (!Array.isArray(paints)) return;
      if (kind === 'strokes' && !(safeGet(() => n.strokeWeight) as number > 0)) return;
      const styleId = safeGet(() => (kind === 'fills' ? n.fillStyleId : n.strokeStyleId));
      paints.forEach((p: any, i: number) => {
        if (!p || p.type !== 'SOLID' || p.visible === false) return;
        const row = rows[kind === 'fills' ? 'fill' : 'stroke'];
        row.total++;
        const bound = !!(bv[kind] && bv[kind][i]) || (typeof styleId === 'string' && !!styleId);
        if (bound) { row.bound++; return; }
        const hex = toHex(p.color);
        const match = colorTokens.find((t) => t.hex === hex);
        if (match) suggest(name, `${kind === 'fills' ? 'Fill' : 'Stroke'} ${hex}`, match.name);
      });
    });

    // radius
    const cr = safeGet(() => n.cornerRadius);
    if (typeof cr === 'number' && cr > 0) {
      rows.radius.total++;
      if (bv.cornerRadius || bv.topLeftRadius) rows.radius.bound++;
      else {
        const m = spaceTokens.find((t) => t.value === cr);
        if (m) suggest(name, `Radius ${cr}px`, m.name);
      }
    }

    // auto-layout spacing
    const lm = safeGet(() => n.layoutMode);
    if (lm && lm !== 'NONE') {
      const gap = safeGet(() => n.itemSpacing);
      if (typeof gap === 'number' && gap > 0) {
        rows.spacing.total++;
        if (bv.itemSpacing) rows.spacing.bound++;
        else {
          const m = spaceTokens.find((t) => t.value === gap);
          if (m) suggest(name, `Gap ${gap}px`, m.name);
        }
      }
      const pads = ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom'].map((k) => safeGet(() => n[k]) as number);
      if (pads.some((v) => typeof v === 'number' && v > 0)) {
        rows.spacing.total++;
        if (bv.paddingLeft || bv.paddingRight || bv.paddingTop || bv.paddingBottom) rows.spacing.bound++;
      }
    }

    // text styles
    if (n.type === 'TEXT') {
      rows.text.total++;
      const ts = safeGet(() => n.textStyleId);
      if ((typeof ts === 'string' && ts) || bv.fontSize) rows.text.bound++;
    }
  });

  return { rows: Object.values(rows).filter((r) => r.total > 0), suggestions };
}

export async function renderHealthSection(
  doc: FrameNode,
  root: any,
  foundations: any,
  width: number
): Promise<void> {
  if (!root) return;
  const { rows, suggestions } = computeTokenHealth(root, foundations);
  if (rows.length === 0) return;

  const total = rows.reduce((a, r) => a + r.total, 0);
  const bound = rows.reduce((a, r) => a + r.bound, 0);
  const pct = Math.round((bound / total) * 100);

  const section = await createDocSection(
    doc, 'Token coverage', width,
    'How much of this component uses tokens and styles instead of fixed values.'
  );

  note(
    section,
    pct === 100
      ? `Every value uses a token or style (${bound} of ${total}).`
      : `${bound} of ${total} values use a token or style (${pct}%).`,
    'text'
  );

  const list = surface(section, 'Coverage');
  const TRACK = 200;
  rows.forEach((r, i) => {
    const row = hairlineRow(list, `Coverage: ${r.label}`, i === rows.length - 1);
    row.counterAxisAlignItems = 'CENTER';
    fixedText(row, r.label, 130);

    const track = createFrame(row, 'Track', { background: DESIGN.colors.border, cornerRadius: 3 });
    track.resize(TRACK, 6);
    const fillW = Math.max(r.bound === 0 ? 0 : 6, Math.round((r.bound / r.total) * TRACK));
    if (fillW > 0) {
      const fill = figma.createRectangle();
      fill.resize(fillW, 6);
      fill.cornerRadius = 3;
      fill.fills = [{ type: 'SOLID', color: r.bound === r.total ? DESIGN.colors.success : DESIGN.colors.primary }];
      track.appendChild(fill);
    }

    const t = createText(row, `${r.bound} of ${r.total}`, {
      fontSize: DESIGN.typography.sizes.base,
      fontWeight: DESIGN.typography.weights.medium,
      color: DESIGN.colors.text,
    });
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
  });

  if (suggestions.length > 0) {
    const head = createText(section, 'Fixed values that match an existing token', {
      fontSize: DESIGN.typography.sizes.lg,
      fontWeight: DESIGN.typography.weights.semibold,
      color: DESIGN.colors.text,
    });
    head.textAutoResize = 'WIDTH_AND_HEIGHT';
    const sl = surface(section, 'Suggestions');
    suggestions.forEach((s, i) => {
      const row = hairlineRow(sl, `Suggestion ${i + 1}`, i === suggestions.length - 1);
      fixedText(row, s.layer, 130, { weight: DESIGN.typography.weights.medium, color: DESIGN.colors.text });
      fixedText(row, s.what, 110);
      const tk = fixedText(row, `Use ${s.token}`, 200, { weight: DESIGN.typography.weights.medium, color: DESIGN.colors.primary });
      tk.layoutSizingHorizontal = 'FILL';
    });
  } else if (bound < total) {
    note(section, 'Some values are fixed, but none match a token in this file.');
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. Changes since the last spec
// ═════════════════════════════════════════════════════════════════════════════

const SNAPSHOT_KEY = 'documint.spec.v1';

interface SpecSnapshot {
  at: string;
  props: Record<string, { kind: string; def: string; options: string[] }>;
  variants: string[];
  layers: string[];
  specs: Record<string, Record<string, string>>;
}

export function buildSnapshot(
  selectedNode: any,
  specSource: any,
  props: Array<{ key: string; label: string; kind: string; defaultValue?: string; values?: string[] }>,
  specsOf: (n: any) => Record<string, string>
): SpecSnapshot {
  const snap: SpecSnapshot = { at: new Date().toISOString(), props: {}, variants: [], layers: [], specs: {} };
  props.forEach((p) => {
    snap.props[p.label] = { kind: p.kind, def: p.defaultValue ?? '', options: (p.values || []).slice(0, 30) };
  });
  if (selectedNode?.type === 'COMPONENT_SET') {
    snap.variants = (Array.from(safeGet(() => selectedNode.children) || []) as any[])
      .map((v) => String(v.name)).slice(0, 80);
  }
  if (specSource) {
    const counts = new Map<string, number>();
    walk(specSource, (n, depth) => {
      if (depth === 0) return;
      const nm = String(n.name);
      const c = counts.get(nm) || 0;
      counts.set(nm, c + 1);
      const key = c ? `${nm}[${c}]` : nm;
      snap.layers.push(key);
      if (Object.keys(snap.specs).length < 60) snap.specs[key] = specsOf(n);
    }, 120);
  }
  return snap;
}

export function loadSnapshot(node: any): SpecSnapshot | null {
  try {
    const raw = node?.getPluginData?.(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as SpecSnapshot) : null;
  } catch (_) { return null; }
}

export function saveSnapshot(node: any, snap: SpecSnapshot): void {
  try {
    const s = JSON.stringify(snap);
    if (s.length < 90000) node?.setPluginData?.(SNAPSHOT_KEY, s);
  } catch (_) { /* storage is best-effort */ }
}

interface ChangeLine { kind: 'Added' | 'Removed' | 'Changed'; text: string }

function diffSnapshotsSpec(prev: SpecSnapshot, next: SpecSnapshot): ChangeLine[] {
  const out: ChangeLine[] = [];
  const names = (o: Record<string, any>) => Object.keys(o);

  names(next.props).filter((k) => !prev.props[k]).forEach((k) => out.push({ kind: 'Added', text: `Property “${k}” (${next.props[k].kind.toLowerCase()})` }));
  names(prev.props).filter((k) => !next.props[k]).forEach((k) => out.push({ kind: 'Removed', text: `Property “${k}”` }));
  names(next.props).filter((k) => prev.props[k]).forEach((k) => {
    const a = prev.props[k];
    const b = next.props[k];
    if (a.def !== b.def) out.push({ kind: 'Changed', text: `“${k}” default: ${a.def || '—'} → ${b.def || '—'}` });
    b.options.filter((o) => !a.options.includes(o)).forEach((o) => out.push({ kind: 'Added', text: `“${k}” option ${o}` }));
    a.options.filter((o) => !b.options.includes(o)).forEach((o) => out.push({ kind: 'Removed', text: `“${k}” option ${o}` }));
  });

  next.variants.filter((v) => !prev.variants.includes(v)).slice(0, 6).forEach((v) => out.push({ kind: 'Added', text: `Variant ${v}` }));
  prev.variants.filter((v) => !next.variants.includes(v)).slice(0, 6).forEach((v) => out.push({ kind: 'Removed', text: `Variant ${v}` }));

  next.layers.filter((l) => !prev.layers.includes(l)).forEach((l) => out.push({ kind: 'Added', text: `Layer “${l}”` }));
  prev.layers.filter((l) => !next.layers.includes(l)).forEach((l) => out.push({ kind: 'Removed', text: `Layer “${l}”` }));

  names(next.specs).filter((l) => prev.specs[l]).forEach((l) => {
    const a = prev.specs[l];
    const b = next.specs[l];
    names(b).forEach((label) => {
      if (a[label] !== undefined && a[label] !== b[label]) {
        out.push({ kind: 'Changed', text: `${l} · ${label}: ${a[label]} → ${b[label]}` });
      }
    });
  });
  return out;
}

export async function renderChangesSection(
  doc: FrameNode,
  prev: SpecSnapshot | null,
  next: SpecSnapshot,
  width: number
): Promise<void> {
  if (!prev) return;
  const when = new Date(prev.at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const changes = diffSnapshotsSpec(prev, next);

  const section = await createDocSection(doc, 'Changes', width, `Compared with the spec generated on ${when}.`);
  if (changes.length === 0) {
    note(section, 'Nothing has changed since then.');
    return;
  }

  const MAX = 14;
  const list = surface(section, 'Changes');
  changes.slice(0, MAX).forEach((c, i) => {
    const row = hairlineRow(list, `Change ${i + 1}`, i === Math.min(changes.length, MAX) - 1 && changes.length <= MAX);
    fixedText(row, c.kind, 70, {
      weight: DESIGN.typography.weights.semibold,
      color: c.kind === 'Added' ? DESIGN.colors.success : c.kind === 'Removed' ? DESIGN.colors.danger : DESIGN.colors.primary,
    });
    const t = fixedText(row, c.text, 400, { color: DESIGN.colors.text });
    t.layoutSizingHorizontal = 'FILL';
  });
  if (changes.length > MAX) {
    const row = hairlineRow(list, 'More', true);
    const t = fixedText(row, `+${changes.length - MAX} more changes`, 300);
    t.layoutSizingHorizontal = 'FILL';
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. Resize behaviour
// ═════════════════════════════════════════════════════════════════════════════

function sizingWord(v: any): string {
  return v === 'HUG' ? 'hugs its content' : v === 'FILL' ? 'fills its container' : 'is fixed';
}

export async function renderResizeSection(
  doc: FrameNode,
  specSource: any,
  width: number
): Promise<void> {
  if (typeof specSource?.createInstance !== 'function') return;
  const W = Math.round(specSource.width || 0);
  const H = Math.round(specSource.height || 0);
  if (!W || !H) return;

  const section = await createDocSection(
    doc, 'Resizing', width,
    'How the component behaves when its width changes.'
  );

  const wRule = safeGet(() => specSource.layoutSizingHorizontal);
  const hRule = safeGet(() => specSource.layoutSizingVertical);
  if (wRule || hRule) {
    note(section, `Width ${sizingWord(wRule)}. Height ${sizingWord(hRule)}.`, 'text');
  }

  const tests: Array<{ title: string; w: number }> = [
    { title: 'Narrow', w: Math.max(48, Math.round(W * 0.6)) },
    { title: 'Default', w: W },
    { title: 'Wide', w: Math.min(Math.round(W * 1.8), width - 56) },
  ].filter((t, i, arr) => arr.findIndex((x) => x.w === t.w) === i);

  const list = createFrame(section, 'Resize Exhibits', { autoLayout: true, layoutMode: 'VERTICAL', spacing: DESIGN.spacing.md });
  list.layoutSizingHorizontal = 'FILL';

  for (const test of tests) {
    try {
      const card = createFrame(list, `Resize: ${test.title}`, {
        autoLayout: true,
        layoutMode: 'VERTICAL',
        spacing: 0,
        background: DESIGN.colors.white,
        borderColor: DESIGN.colors.border,
        borderWidth: 1,
        cornerRadius: DESIGN.radius.md,
      });
      card.layoutSizingHorizontal = 'FILL';
      card.clipsContent = true;

      const well = createFrame(card, 'Preview', { autoLayout: true, layoutMode: 'VERTICAL', padding: 20, background: DESIGN.colors.background });
      well.layoutSizingHorizontal = 'FILL';

      const inst = specSource.createInstance();
      well.appendChild(inst);
      if (test.w !== W) {
        inst.resize(test.w, inst.height);
      }

      const rw = Math.round(inst.width);
      const rh = Math.round(inst.height);
      const box = safeGet(() => inst.absoluteBoundingBox);
      let overflows = false;
      if (box) {
        walk(inst, (n, depth) => {
          if (depth === 0) return;
          const b = safeGet(() => n.absoluteBoundingBox);
          if (b && (b.x + b.width > box.x + box.width + 1 || b.x < box.x - 1)) overflows = true;
        }, 150);
      }

      const foot = createFrame(card, 'Caption', { autoLayout: true, layoutMode: 'VERTICAL', spacing: 2, padding: DESIGN.spacing.md });
      foot.layoutSizingHorizontal = 'FILL';
      const titleRow = createFrame(foot, 'Title', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: DESIGN.spacing.sm });
      titleRow.counterAxisAlignItems = 'CENTER';
      createText(titleRow, test.title, {
        fontSize: DESIGN.typography.sizes.base,
        fontWeight: DESIGN.typography.weights.semibold,
        color: DESIGN.colors.text,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
      createText(titleRow, `${rw} × ${rh} px`, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: DESIGN.colors.textTertiary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';

      const clamped = test.w !== W && Math.abs(rw - test.w) > 1;
      const status = overflows
        ? 'Content spills outside the component at this width.'
        : clamped
          ? `Width is limited to ${rw} px by the component's min or max width.`
          : rh !== H
            ? `Content reflows: height changes from ${H} to ${rh} px.`
            : 'Content fits without changing height.';
      const st = createText(foot, status, {
        fontSize: DESIGN.typography.sizes.sm,
        fontWeight: DESIGN.typography.weights.regular,
        color: overflows ? DESIGN.colors.danger : DESIGN.colors.textSecondary,
      });
      st.textAutoResize = 'HEIGHT';
      st.layoutSizingHorizontal = 'FILL';
    } catch (_) { /* skip this width */ }
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. Contrast per state and mode
// ═════════════════════════════════════════════════════════════════════════════

function channel(v: number): number {
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function luminance(c: RGB): number {
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}
function ratio(a: RGB, b: RGB): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function backgroundOf(n: any, stopAt: any): RGB {
  let p = safeGet(() => n.parent);
  while (p) {
    const f = solidFill(p);
    if (f) return f;
    if (p === stopAt) break;
    p = safeGet(() => p.parent);
  }
  return { r: 1, g: 1, b: 1 };
}

interface ContrastResult { name: string; worst: number; layer: string; passes: boolean; hasText: boolean }

function auditContrast(root: any, name: string): ContrastResult {
  let worst = Infinity;
  let worstLayer = '';
  let passes = true;
  let hasText = false;
  walk(root, (n) => {
    if (n.type !== 'TEXT') return;
    const fg = solidFill(n);
    if (!fg) return;
    hasText = true;
    const bg = backgroundOf(n, root);
    const r = ratio(fg, bg);
    const size = Number(safeGet(() => n.fontSize)) || 12;
    const fontName: any = safeGet(() => n.fontName);
    const bold = typeof fontName?.style === 'string' && /bold|black|heavy/i.test(fontName.style);
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    if (r < need) passes = false;
    if (r < worst) { worst = r; worstLayer = String(n.name); }
  }, 200);
  return { name, worst: worst === Infinity ? 0 : worst, layer: worstLayer, passes, hasText };
}

export interface ContrastAudit { measured: ContrastResult[]; fails: ContrastResult[]; summary: string }

export function auditContrastSet(selectedNode: any, specSource: any): ContrastAudit | null {
  const results: ContrastResult[] = [];

  if (selectedNode?.type === 'COMPONENT_SET') {
    (Array.from(safeGet(() => selectedNode.children) || []) as any[])
      .filter((v) => v.type === 'COMPONENT')
      .slice(0, 40)
      .forEach((v) => results.push(auditContrast(v, String(v.name).split(',').map((x: string) => x.trim().replace('=', ' = ')).join(' · '))));
  } else if (specSource) {
    results.push(auditContrast(specSource, 'Default'));
  }

  // Variable modes (e.g. Light / Dark), measured on a throwaway instance.
  try {
    const collections = (figma.variables.getLocalVariableCollections() as any[]) || [];
    const col = collections.find((c) => Array.isArray(c.modes) && c.modes.length > 1);
    if (col && typeof specSource?.createInstance === 'function') {
      for (const mode of col.modes.slice(0, 4)) {
        const inst = specSource.createInstance();
        try {
          inst.setExplicitVariableModeForCollection(col, mode.modeId);
          results.push(auditContrast(inst, `Mode · ${mode.name}`));
        } finally { inst.remove(); }
      }
    }
  } catch (_) { /* modes are optional */ }

  const measured = results.filter((r) => r.hasText);
  if (measured.length === 0) return null;
  const fails = measured.filter((r) => !r.passes);
  const summary = fails.length === 0
    ? `All ${measured.length} state${measured.length === 1 ? '' : 's'} pass AA`
    : `${fails.length} of ${measured.length} states fail AA. Details at the end of this spec`;
  return { measured, fails, summary };
}

export async function renderContrastSection(
  doc: FrameNode,
  audit: ContrastAudit,
  width: number
): Promise<void> {
  const { measured, fails } = audit;
  const section = await createDocSection(
    doc, 'Text contrast details', width,
    'Text against its background in every state. Normal text needs 4.5:1, large text 3:1.'
  );

  const MAX_ROWS = 12;
  const shown = measured.length <= MAX_ROWS ? measured : fails.slice(0, MAX_ROWS);
  if (shown.length === 0) return;

  const list = surface(section, 'Contrast');
  shown.forEach((r, i) => {
    const row = hairlineRow(list, `Contrast: ${r.name}`, i === shown.length - 1);
    fixedText(row, r.name, 190, { weight: DESIGN.typography.weights.medium, color: DESIGN.colors.text });
    fixedText(row, r.passes ? 'Pass' : 'Fails', 50, {
      weight: DESIGN.typography.weights.semibold,
      color: r.passes ? DESIGN.colors.success : DESIGN.colors.danger,
    });
    const d = fixedText(row, `${r.worst.toFixed(1)}:1  ·  ${r.layer}`, 200);
    d.layoutSizingHorizontal = 'FILL';
  });
  if (measured.length > MAX_ROWS) {
    note(section, fails.length > MAX_ROWS
      ? `Showing ${MAX_ROWS} of ${fails.length} failing states.`
      : `${measured.length - fails.length} passing states are not listed.`);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. Redlines (padding and gaps drawn on the artwork)
// ═════════════════════════════════════════════════════════════════════════════

const PADDING_TINT: RGB = { r: 0.78, g: 0.27, b: 0.02 };
const GAP_TINT: RGB = { r: 0.05, g: 0.56, b: 0.54 };
const REDLINE_MAX = 36;

export async function renderRedlineSection(
  doc: FrameNode,
  specSource: any,
  width: number
): Promise<void> {
  if (typeof specSource?.createInstance !== 'function') return;
  const section = await createDocSection(
    doc, 'Redlines', width,
    'Padding and gaps measured on the default component.'
  );

  const inst: any = specSource.createInstance();
  const iw = inst.width;
  const ih = inst.height;
  if (typeof iw !== 'number' || typeof ih !== 'number') { inst.remove(); return; }

  const MARGIN = 56;
  const dw = Math.max(width, iw + MARGIN * 2);
  const dh = ih + MARGIN * 2;
  const diagram = figma.createFrame();
  diagram.name = 'Redline Diagram';
  diagram.resize(dw, dh);
  diagram.fills = [{ type: 'SOLID', color: DESIGN.colors.background }];
  diagram.cornerRadius = DESIGN.radius.md;
  diagram.clipsContent = true;
  section.appendChild(diagram);
  diagram.layoutSizingHorizontal = 'FILL';
  diagram.appendChild(inst);
  const ix = Math.round((dw - iw) / 2);
  const iy = Math.round((dh - ih) / 2);
  inst.x = ix;
  inst.y = iy;

  await loadFont(DESIGN.typography.fontFamily, DESIGN.typography.weights.semibold);

  const ibox = safeGet(() => inst.absoluteBoundingBox);
  if (!ibox) return;

  let count = 0;
  const rel = (b: { x: number; y: number; width: number; height: number }) => ({
    x: ix + (b.x - ibox.x), y: iy + (b.y - ibox.y), w: b.width, h: b.height,
  });

  const region = (x: number, y: number, w: number, h: number, tint: RGB, label: string) => {
    if (w < 0.5 || h < 0.5 || count >= REDLINE_MAX) return;
    count++;
    const r = figma.createRectangle();
    r.name = 'Redline';
    r.resize(Math.max(w, 1), Math.max(h, 1));
    r.x = Math.round(x);
    r.y = Math.round(y);
    r.fills = [{ type: 'SOLID', color: tint, opacity: 0.28 }];
    r.strokes = [{ type: 'SOLID', color: tint }];
    r.strokeWeight = 0.75;
    diagram.appendChild(r);

    const pill = figma.createFrame();
    pill.name = 'Redline Label';
    pill.layoutMode = 'HORIZONTAL';
    pill.primaryAxisSizingMode = 'AUTO';
    pill.counterAxisSizingMode = 'AUTO';
    pill.paddingLeft = pill.paddingRight = 4;
    pill.paddingTop = pill.paddingBottom = 1;
    pill.cornerRadius = 4;
    pill.fills = [{ type: 'SOLID', color: tint }];
    const t = figma.createText();
    t.fontName = { family: DESIGN.typography.fontFamily, style: DESIGN.typography.weights.semibold };
    t.fontSize = 11;
    t.characters = label;
    t.fills = [{ type: 'SOLID', color: DESIGN.colors.white }];
    pill.appendChild(t);
    diagram.appendChild(pill);
    pill.x = Math.round(x + w / 2 - pill.width / 2);
    pill.y = Math.round(y + h / 2 - pill.height / 2);
  };
  const px = (v: number) => `${Math.round(v * 10) / 10}`;

  walk(inst, (n, depth) => {
    if (depth > 3 || count >= REDLINE_MAX) return;
    const lm = safeGet(() => n.layoutMode);
    const nb = safeGet(() => n.absoluteBoundingBox);
    if (!lm || lm === 'NONE' || !nb) return;
    const b = rel(nb);
    const pt = n.paddingTop || 0, pr = n.paddingRight || 0, pb = n.paddingBottom || 0, pl = n.paddingLeft || 0;

    if (pt > 0) region(b.x, b.y, b.w, pt, PADDING_TINT, px(pt));
    if (pb > 0) region(b.x, b.y + b.h - pb, b.w, pb, PADDING_TINT, px(pb));
    if (pl > 0) region(b.x, b.y + pt, pl, b.h - pt - pb, PADDING_TINT, px(pl));
    if (pr > 0) region(b.x + b.w - pr, b.y + pt, pr, b.h - pt - pb, PADDING_TINT, px(pr));

    const kids = visibleChildren(n).filter((c) => safeGet(() => c.layoutPositioning) !== 'ABSOLUTE');
    for (let i = 0; i < kids.length - 1; i++) {
      const a = safeGet(() => kids[i].absoluteBoundingBox);
      const c = safeGet(() => kids[i + 1].absoluteBoundingBox);
      if (!a || !c) continue;
      if (lm === 'HORIZONTAL') {
        const gap = c.x - (a.x + a.width);
        if (gap >= 1) region(ix + (a.x + a.width - ibox.x), b.y + pt, gap, b.h - pt - pb, GAP_TINT, px(gap));
      } else {
        const gap = c.y - (a.y + a.height);
        if (gap >= 1) region(b.x + pl, iy + (a.y + a.height - ibox.y), b.w - pl - pr, gap, GAP_TINT, px(gap));
      }
    }
  }, 120);

  // Legend
  const legend = createFrame(section, 'Legend', { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: DESIGN.spacing.lg });
  legend.counterAxisAlignItems = 'CENTER';
  ([['Padding', PADDING_TINT], ['Gap', GAP_TINT]] as Array<[string, RGB]>).forEach(([label, tint]) => {
    const item = createFrame(legend, `Legend: ${label}`, { autoLayout: true, layoutMode: 'HORIZONTAL', spacing: 6 });
    item.counterAxisAlignItems = 'CENTER';
    const sw = figma.createRectangle();
    sw.resize(12, 12);
    sw.cornerRadius = 3;
    sw.fills = [{ type: 'SOLID', color: tint }];
    item.appendChild(sw);
    createText(item, label, {
      fontSize: DESIGN.typography.sizes.sm,
      fontWeight: DESIGN.typography.weights.regular,
      color: DESIGN.colors.textSecondary,
    }).textAutoResize = 'WIDTH_AND_HEIGHT';
  });
  if (count === 0) {
    diagram.remove();
    legend.remove();
    note(section, 'This component has no auto-layout padding or gaps to measure.');
  } else if (count >= REDLINE_MAX) {
    note(section, `Showing the first ${REDLINE_MAX} measurements.`);
  }
}
