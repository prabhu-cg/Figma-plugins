// ─── Figma Documentation Primitives ─────────────────────────────────────────
// Reusable components for building polished documentation pages inside Figma

import type { RootManifest } from '@/types/schemas';

// ─── Design System ──────────────────────────────────────────────────────────

const DESIGN_SYSTEM = {
  colors: {
    text: { r: 0.13, g: 0.13, b: 0.13 }, // #212121
    textSecondary: { r: 0.37, g: 0.37, b: 0.39 }, // #5E5E63 (6:1 on white)
    textTertiary: { r: 0.46, g: 0.46, b: 0.48 }, // #757579 (4.6:1 on white)
    border: { r: 0.9, g: 0.9, b: 0.91 }, // #E6E6E8
    background: { r: 0.965, g: 0.965, b: 0.973 }, // #F6F6F8 surface
    white: { r: 1, g: 1, b: 1 },
    primary: { r: 0.7804, g: 0.2706, b: 0.0157 }, // #C74504 — brand primary CTA
    secondary: { r: 1, g: 0.9804, b: 0.9373 }, // #FFFAEF — brand secondary / warm wash
    success: { r: 0.05, g: 0.5, b: 0.3 }, // #0D8050
    danger: { r: 0.78, g: 0.16, b: 0.16 }, // #C72929
    warning: { r: 1, g: 0.6, b: 0 }, // #FF9900
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
    xxxl: 48,
  },
  radius: {
    sm: 6,
    md: 10,
    lg: 14,
  },
  typography: {
    fontFamily: 'Inter',
    weights: {
      regular: 'Regular',
      medium: 'Medium',
      semibold: 'Semi Bold',
      bold: 'Bold',
    },
    sizes: {
      xs: 11,
      sm: 12,
      base: 13,
      lg: 15,
      xl: 18,
      xxl: 22,
      xxxl: 36,
    },
    lineHeights: {
      xs: 14,
      sm: 17,
      base: 20,
      lg: 22,
      xl: 26,
      xxl: 30,
      xxxl: 42,
    },
  },
};

// ─── Utility Functions ──────────────────────────────────────────────────────

export async function loadFont(family: string, style: string) {
  try {
    await figma.loadFontAsync({ family, style });
  } catch (e) {
    console.warn(`Failed to load font: ${family} ${style}`);
  }
}

export function createText(
  parent: FrameNode,
  content: string,
  options: {
    fontSize?: number;
    fontWeight?: string;
    color?: { r: number; g: number; b: number };
    width?: number;
    lineHeight?: number;
  }
): TextNode {
  const text = figma.createText();
  text.fontName = {
    family: DESIGN_SYSTEM.typography.fontFamily,
    style: options.fontWeight || DESIGN_SYSTEM.typography.weights.regular,
  };
  text.fontSize = options.fontSize || DESIGN_SYSTEM.typography.sizes.base;
  text.characters = content || ' ';
  if (options.color) {
    text.fills = [{ type: 'SOLID', color: options.color }];
  }
  if (options.width) {
    text.resize(options.width, 100);
    text.textAutoResize = 'HEIGHT';
  } else {
    // For text without explicit width in auto-layout frames, allow wrapping by setting NONE
    // The parent frame's auto-layout will control sizing
    text.textAutoResize = 'NONE';
  }
  if (options.lineHeight) {
    text.lineHeight = { value: options.lineHeight, unit: 'PIXELS' };
  }
  parent.appendChild(text);
  return text;
}

export function createFrame(
  parent: FrameNode | PageNode,
  name: string,
  options: {
    width?: number;
    height?: number;
    background?: { r: number; g: number; b: number };
    borderColor?: { r: number; g: number; b: number };
    borderWidth?: number;
    cornerRadius?: number;
    autoLayout?: boolean;
    layoutMode?: 'HORIZONTAL' | 'VERTICAL';
    spacing?: number;
    padding?: number | { top: number; right: number; bottom: number; left: number };
    alignContent?: 'MIN' | 'CENTER' | 'MAX';
    justifyContent?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN';
  } = {}
): FrameNode {
  const frame = figma.createFrame();
  frame.name = name;

  if (options.background) {
    frame.fills = [{ type: 'SOLID', color: options.background }];
  }
  if (options.borderColor && options.borderWidth) {
    frame.strokes = [{ type: 'SOLID', color: options.borderColor }];
    frame.strokeWeight = options.borderWidth;
  }
  if (options.cornerRadius) {
    frame.cornerRadius = options.cornerRadius;
  }

  if (options.autoLayout) {
    frame.layoutMode = options.layoutMode || 'VERTICAL';
    // Hug content by default — prevents 100px ghost height on empty frames
    frame.primaryAxisSizingMode = 'AUTO';
    frame.counterAxisSizingMode = 'AUTO';

    if (options.spacing !== undefined) frame.itemSpacing = options.spacing;
    if (options.padding !== undefined) {
      if (typeof options.padding === 'number') {
        frame.paddingTop = frame.paddingRight = frame.paddingBottom = frame.paddingLeft = options.padding;
      } else {
        frame.paddingTop = options.padding.top;
        frame.paddingRight = options.padding.right;
        frame.paddingBottom = options.padding.bottom;
        frame.paddingLeft = options.padding.left;
      }
    }
    if (options.alignContent) frame.primaryAxisAlignItems = options.alignContent;
    if (options.justifyContent) frame.primaryAxisAlignItems = options.justifyContent;

    // Apply fixed width after sizing modes so auto-height is preserved
    if (options.width) {
      if (frame.layoutMode === 'VERTICAL') {
        // Width is the counter axis — fix it, leave height as AUTO
        frame.counterAxisSizingMode = 'FIXED';
      } else {
        // HORIZONTAL: width is the primary axis — fix it, leave height as AUTO
        frame.primaryAxisSizingMode = 'FIXED';
      }
      frame.resize(options.width, frame.height);
    }
  } else if (options.width) {
    frame.resize(options.width, options.height || 100);
  }

  parent.appendChild(frame);
  return frame;
}

export function createDivider(parent: FrameNode, width: number = 400): RectangleNode {
  const divider = figma.createRectangle();
  divider.resize(width, 1);
  divider.fills = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.border }];
  parent.appendChild(divider);
  return divider;
}

// ─── Header Primitive ───────────────────────────────────────────────────────

export async function createDocHeader(
  parent: FrameNode,
  title: string,
  description?: string,
  width: number = 400,
  meta?: { kicker?: string; tags?: string[] }
): Promise<FrameNode> {
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.bold);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.medium);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);

  const accent = DESIGN_SYSTEM.colors.primary;
  const tint = DESIGN_SYSTEM.colors.secondary;
  const innerWidth = width;

  // Open, airy header: the title does the work. No band, no bar.
  const header = createFrame(parent, 'Doc/Header', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.md,
    padding: { top: DESIGN_SYSTEM.spacing.sm, right: 0, bottom: DESIGN_SYSTEM.spacing.md, left: 0 },
  });
  header.layoutSizingHorizontal = 'FILL';

  const titleText = createText(header, title, {
    fontSize: DESIGN_SYSTEM.typography.sizes.xxxl,
    fontWeight: DESIGN_SYSTEM.typography.weights.bold,
    color: DESIGN_SYSTEM.colors.text,
    width: innerWidth,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.xxxl,
  });
  titleText.letterSpacing = { value: -2, unit: 'PERCENT' };
  titleText.layoutSizingHorizontal = 'FILL';

  if (description) {
    const descText = createText(header, description, {
      fontSize: DESIGN_SYSTEM.typography.sizes.lg,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.textSecondary,
      width: Math.min(innerWidth, 560),
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.lg,
    });
    descText.layoutSizingHorizontal = 'FILL';
  }

  // Facts as pills: the component type leads in the accent tint, counts follow
  // in neutral. Reads as "what is this" before "how big is it".
  const tags = [meta?.kicker, ...(meta?.tags || [])].filter(Boolean) as string[];
  if (tags.length > 0) {
    const pillRow = createFrame(header, 'Header Meta', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN_SYSTEM.spacing.sm,
      padding: { top: DESIGN_SYSTEM.spacing.xs, right: 0, bottom: 0, left: 0 },
    });
    pillRow.layoutSizingHorizontal = 'FILL';
    pillRow.layoutWrap = 'WRAP';
    pillRow.counterAxisSpacing = DESIGN_SYSTEM.spacing.sm;
    tags.forEach((tag, i) => {
      const lead = i === 0 && !!meta?.kicker;
      const pill = createFrame(pillRow, 'Pill', {
        autoLayout: true,
        layoutMode: 'HORIZONTAL',
        padding: { top: 5, right: 12, bottom: 5, left: 12 },
        background: lead ? tint : DESIGN_SYSTEM.colors.background,
        cornerRadius: 999,
      });
      pill.counterAxisAlignItems = 'CENTER';
      createText(pill, tag, {
        fontSize: DESIGN_SYSTEM.typography.sizes.sm,
        fontWeight: DESIGN_SYSTEM.typography.weights.medium,
        color: lead ? accent : DESIGN_SYSTEM.colors.textSecondary,
      }).textAutoResize = 'WIDTH_AND_HEIGHT';
    });
  }

  // Thick brand rule closes the header and starts the document body.
  const rule = figma.createRectangle();
  rule.name = 'Header Rule';
  rule.resize(width, 6);
  rule.fills = [{ type: 'SOLID', color: accent }];
  header.appendChild(rule);
  rule.layoutSizingHorizontal = 'FILL';
  rule.layoutSizingVertical = 'FIXED';

  return header;
}

// ─── Section Primitive ──────────────────────────────────────────────────────

export async function createDocSection(
  parent: FrameNode,
  title: string,
  width: number = 400,
  subtitle?: string
): Promise<FrameNode> {
  const section = createFrame(parent, 'Doc/Section', {
    width,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.lg,
    padding: { top: DESIGN_SYSTEM.spacing.md, right: 0, bottom: DESIGN_SYSTEM.spacing.md, left: 0 },
  });

  section.layoutSizingHorizontal = 'FILL';

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);

  // Title + one-line "what you're looking at" caption, kept tight together.
  const head = createFrame(section, 'Section Head', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.xs,
  });
  head.layoutSizingHorizontal = 'FILL';

  const t = createText(head, title, {
    fontSize: DESIGN_SYSTEM.typography.sizes.xxl,
    fontWeight: DESIGN_SYSTEM.typography.weights.semibold,
    color: DESIGN_SYSTEM.colors.text,
    width,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.xxl,
  });
  t.letterSpacing = { value: -1, unit: 'PERCENT' };
  t.layoutSizingHorizontal = 'FILL';

  if (subtitle) {
    const c = createText(head, subtitle, {
      fontSize: DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.textSecondary,
      width,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
    });
    c.layoutSizingHorizontal = 'FILL';
  }

  return section;
}

// ─── Property Grid ─────────────────────────────────────────────────────────

export async function createPropertyGrid(
  parent: FrameNode,
  properties: Array<{ label: string; value: string }>,
  width: number = 400
): Promise<FrameNode> {
  const grid = createFrame(parent, 'Doc/PropertyGrid', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: 0,
  });
  grid.layoutSizingHorizontal = 'FILL';

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.medium);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);

  const LABEL_W = 140;

  properties.forEach(({ label, value }, index) => {
    const row = createFrame(grid, 'Property Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN_SYSTEM.spacing.lg,
      padding: { top: DESIGN_SYSTEM.spacing.md, right: 0, bottom: DESIGN_SYSTEM.spacing.md, left: 0 },
    });
    row.layoutSizingHorizontal = 'FILL';
    // Hairline between rows (not zebra) — easier to track label → value.
    row.strokes = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.border }];
    row.strokeWeight = 1;
    row.strokeTopWeight = 0;
    row.strokeLeftWeight = 0;
    row.strokeRightWeight = 0;
    row.strokeBottomWeight = index === properties.length - 1 ? 0 : 1;

    createText(row, label, {
      fontSize: DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.textSecondary,
      width: LABEL_W,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
    });

    const valueText = createText(row, value, {
      fontSize: DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: DESIGN_SYSTEM.typography.weights.medium,
      color: DESIGN_SYSTEM.colors.text,
      width: 200,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
    });
    valueText.layoutSizingHorizontal = 'FILL';
  });

  return grid;
}

// ─── Spec Icons ────────────────────────────────────────────────────────────
// Small glyphs for layout-metric labels (gap, padding, width, height, corner
// radius, alignment) drawn from rectangles rather than a font glyph or SVG
// import — guarantees crisp, on-brand rendering without depending on a
// particular font's icon coverage.

export type SpecIconKind = 'gap' | 'padding' | 'width' | 'height' | 'radius' | 'align' | 'fill' | 'stroke' | 'opacity';

// Keyed by the lowercased label so lookup is case-insensitive — the labels
// upstream are title-case ('Fill', 'Corner radius') while the display layer
// upper-cases them, so matching on a normalized form avoids silent misses.
const SPEC_ICON_LABELS: Record<string, SpecIconKind> = {
  'gap': 'gap',
  'row gap': 'gap',
  'padding': 'padding',
  'width': 'width',
  'height': 'height',
  'primary axis align': 'align',
  'counter axis align': 'align',
  'corner radius': 'radius',
  'fill': 'fill',
  'stroke': 'stroke',
  'opacity': 'opacity',
};

export function specIconForLabel(label: string): SpecIconKind | undefined {
  return SPEC_ICON_LABELS[label.toLowerCase()];
}

export function createSpecIcon(
  parent: FrameNode,
  kind: SpecIconKind,
  color: { r: number; g: number; b: number } = DESIGN_SYSTEM.colors.textTertiary
): FrameNode {
  const SIZE = 14;
  const icon = figma.createFrame();
  icon.name = `Icon/${kind}`;
  icon.resize(SIZE, SIZE);
  icon.fills = [];
  parent.appendChild(icon);

  const bar = (x: number, y: number, w: number, h: number, r = 0) => {
    const rect = figma.createRectangle();
    rect.resize(Math.max(w, 0.01), Math.max(h, 0.01));
    rect.x = x;
    rect.y = y;
    if (r) rect.cornerRadius = r;
    rect.fills = [{ type: 'SOLID', color }];
    icon.appendChild(rect);
  };

  switch (kind) {
    case 'gap':
      // Two bars with a visible gap between them.
      bar(1, 2, 4, 10, 1);
      bar(9, 2, 4, 10, 1);
      break;
    case 'padding': {
      // Outer container outline with a smaller inset block — the space
      // between the two is the padding this glyph represents.
      const outer = figma.createRectangle();
      outer.resize(SIZE, SIZE);
      outer.x = 0;
      outer.y = 0;
      outer.cornerRadius = 2;
      outer.fills = [];
      outer.strokes = [{ type: 'SOLID', color }];
      outer.strokeWeight = 1.25;
      icon.appendChild(outer);
      bar(4, 4, 6, 6, 1);
      break;
    }
    case 'width':
      // Dimension line: end caps joined by a horizontal bar.
      bar(1, 6.25, 12, 1.5);
      bar(1, 2, 1.5, 10);
      bar(11.5, 2, 1.5, 10);
      break;
    case 'height':
      // Dimension line rotated: end caps joined by a vertical bar.
      bar(6.25, 1, 1.5, 12);
      bar(2, 1, 10, 1.5);
      bar(2, 11.5, 10, 1.5);
      break;
    case 'radius': {
      // A rounded corner *bracket* (an L), not a full square — reads
      // unmistakably as "corner radius" and points at a specific corner.
      // Drawn by oversizing a rounded-corner rectangle so its right/bottom
      // edges fall outside the frame and get clipped away, leaving just the
      // top-left rounded elbow with two short straight arms.
      icon.clipsContent = true;
      const rect = figma.createRectangle();
      rect.resize(SIZE + 8, SIZE + 8); // extends past the 14px frame → clipped
      rect.x = 2.5;
      rect.y = 2.5;
      rect.fills = [];
      rect.strokes = [{ type: 'SOLID', color }];
      rect.strokeWeight = 1.5;
      rect.strokeAlign = 'INSIDE';
      rect.topLeftRadius = 6;
      rect.topRightRadius = 0;
      rect.bottomLeftRadius = 0;
      rect.bottomRightRadius = 0;
      icon.appendChild(rect);
      break;
    }
    case 'align':
      // Left-aligned bars of decreasing length.
      bar(1, 2, 12, 1.5, 1);
      bar(1, 6.25, 8, 1.5, 1);
      bar(1, 10.5, 10, 1.5, 1);
      break;
    case 'fill': {
      // A solid rounded swatch — a filled shape reads directly as "fill".
      const rect = figma.createRectangle();
      rect.resize(11, 11);
      rect.x = 1.5;
      rect.y = 1.5;
      rect.cornerRadius = 2.5;
      rect.fills = [{ type: 'SOLID', color }];
      icon.appendChild(rect);
      break;
    }
    case 'stroke': {
      // The same swatch outline with no fill — the border reads as "stroke",
      // and pairs visually with the solid 'fill' glyph beside it.
      const rect = figma.createRectangle();
      rect.resize(11, 11);
      rect.x = 1.5;
      rect.y = 1.5;
      rect.cornerRadius = 2.5;
      rect.fills = [];
      rect.strokes = [{ type: 'SOLID', color }];
      rect.strokeWeight = 1.5;
      icon.appendChild(rect);
      break;
    }
    case 'opacity': {
      // Outlined swatch with a half-filled interior — the partial fill is the
      // universal shorthand for a semi-transparent / opacity value.
      const outer = figma.createRectangle();
      outer.resize(11, 11);
      outer.x = 1.5;
      outer.y = 1.5;
      outer.cornerRadius = 2.5;
      outer.fills = [];
      outer.strokes = [{ type: 'SOLID', color }];
      outer.strokeWeight = 1.25;
      icon.appendChild(outer);
      // Filled lower-left triangle-ish block (two stacked bars) for the "half".
      bar(1.5, 7, 5.5, 5.5);
      bar(1.5, 1.5, 2.75, 11);
      break;
    }
  }

  return icon;
}

// ─── Value formatting ──────────────────────────────────────────────────────

/** Round long floats (1.4955968px → 1.5px) and drop "All corners:" noise. */
export function formatSpecValue(value: string): string {
  return String(value)
    .replace(/All corners:\s*/i, '')
    .replace(/(\d+\.\d{2,})/g, (m) => String(Math.round(parseFloat(m) * 10) / 10));
}

function hexFrom(value: string): string | null {
  const m = /#([0-9a-fA-F]{6})\b/.exec(value);
  return m ? m[0] : null;
}

function hexToRgb(hex: string) {
  return {
    r: parseInt(hex.slice(1, 3), 16) / 255,
    g: parseInt(hex.slice(3, 5), 16) / 255,
    b: parseInt(hex.slice(5, 7), 16) / 255,
  };
}

// ─── Spec line (inline, wraps) ─────────────────────────────────────────────
// One calm line of "label value · label value" — labels quiet, values firm.
// Replaces the wall of boxed chips used per anatomy part.

export function createSpecLine(
  parent: FrameNode,
  specs: Array<{ label: string; value: string }>
): TextNode | null {
  if (specs.length === 0) return null;
  const SEP = '   ·   ';
  const ranges: Array<{ start: number; end: number }> = [];
  let full = '';
  specs.forEach((sp, i) => {
    if (i > 0) full += SEP;
    const label = sp.label.toLowerCase();
    const value = formatSpecValue(sp.value);
    full += `${label} `;
    ranges.push({ start: full.length, end: full.length + value.length });
    full += value;
  });

  const t = createText(parent, full, {
    fontSize: DESIGN_SYSTEM.typography.sizes.sm,
    fontWeight: DESIGN_SYSTEM.typography.weights.regular,
    color: DESIGN_SYSTEM.colors.textSecondary,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.sm,
  });
  t.textAutoResize = 'HEIGHT';
  t.layoutSizingHorizontal = 'FILL';
  try {
    ranges.forEach(({ start, end }) => {
      t.setRangeFontName(start, end, {
        family: DESIGN_SYSTEM.typography.fontFamily,
        style: DESIGN_SYSTEM.typography.weights.medium,
      });
      t.setRangeFills(start, end, [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.text }]);
    });
  } catch (_) { /* range styling is cosmetic */ }
  return t;
}

// ─── Property list (grouped key/value rows) ────────────────────────────────
// One quiet surface, one row per fact: icon + label on the left, value on the
// right, hairlines between. Colors get a swatch. Replaces the 2-column grid of
// separate boxes (kept under the same export name for call sites).

export async function createPropertyCards(
  parent: FrameNode,
  properties: Array<{ label: string; value: string; icon?: SpecIconKind }>,
  _withBackground: boolean = false,
): Promise<FrameNode> {
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.medium);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);

  const list = createFrame(parent, 'Doc/PropertyList', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: 0,
    padding: { top: 4, right: DESIGN_SYSTEM.spacing.lg, bottom: 4, left: DESIGN_SYSTEM.spacing.lg },
    background: DESIGN_SYSTEM.colors.background,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });
  list.layoutSizingHorizontal = 'FILL';

  properties.forEach(({ label, value, icon }, index) => {
    const row = createFrame(list, 'Property Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN_SYSTEM.spacing.lg,
      padding: { top: 10, right: 0, bottom: 10, left: 0 },
    });
    row.layoutSizingHorizontal = 'FILL';
    row.counterAxisAlignItems = 'MIN';
    row.strokes = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.border }];
    row.strokeTopWeight = 0;
    row.strokeLeftWeight = 0;
    row.strokeRightWeight = 0;
    row.strokeBottomWeight = index === properties.length - 1 ? 0 : 1;

    const labelCell = createFrame(row, 'Label', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: 8,
    });
    labelCell.counterAxisAlignItems = 'CENTER';
    labelCell.resize(150, labelCell.height);
    labelCell.primaryAxisSizingMode = 'FIXED';
    if (icon) createSpecIcon(labelCell, icon);
    const l = createText(labelCell, label.charAt(0).toUpperCase() + label.slice(1).toLowerCase(), {
      fontSize: DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.textSecondary,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
    });
    l.textAutoResize = 'WIDTH_AND_HEIGHT';

    const valueCell = createFrame(row, 'Value', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: 8,
    });
    valueCell.layoutSizingHorizontal = 'FILL';
    valueCell.counterAxisAlignItems = 'CENTER';

    const shown = formatSpecValue(value);
    const hex = hexFrom(shown);
    if (hex) {
      const sw = figma.createRectangle();
      sw.resize(14, 14);
      sw.cornerRadius = 4;
      sw.fills = [{ type: 'SOLID', color: hexToRgb(hex) }];
      sw.strokes = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.border }];
      sw.strokeWeight = 1;
      valueCell.appendChild(sw);
    }
    const v = createText(valueCell, shown, {
      fontSize: DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: DESIGN_SYSTEM.typography.weights.medium,
      color: DESIGN_SYSTEM.colors.text,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
    });
    v.textAutoResize = 'HEIGHT';
    v.layoutSizingHorizontal = 'FILL';
  });

  return list;
}

// ─── Props table ───────────────────────────────────────────────────────────
// Name | Type | Default | Options — the quick-reference above the exhibits.

export async function createPropsTable(
  parent: FrameNode,
  rows: Array<{ name: string; type: string; defaultValue: string; options: string }>
): Promise<FrameNode> {
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.medium);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);

  const table = createFrame(parent, 'Doc/PropsTable', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: 0,
    padding: { top: 0, right: DESIGN_SYSTEM.spacing.lg, bottom: 4, left: DESIGN_SYSTEM.spacing.lg },
    background: DESIGN_SYSTEM.colors.background,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });
  table.layoutSizingHorizontal = 'FILL';

  const COLS = [130, 80, 110];
  const cell = (row: FrameNode, text: string, i: number, style: 'head' | 'name' | 'body') => {
    const t = createText(row, text, {
      fontSize: style === 'head' ? DESIGN_SYSTEM.typography.sizes.sm : DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: style === 'name' ? DESIGN_SYSTEM.typography.weights.semibold
        : style === 'head' ? DESIGN_SYSTEM.typography.weights.medium
        : DESIGN_SYSTEM.typography.weights.regular,
      color: style === 'name' ? DESIGN_SYSTEM.colors.text
        : style === 'head' ? DESIGN_SYSTEM.colors.textTertiary
        : DESIGN_SYSTEM.colors.textSecondary,
      width: i < 3 ? COLS[i] : 200,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
    });
    t.textAutoResize = 'HEIGHT';
    if (i === 3) t.layoutSizingHorizontal = 'FILL';
  };

  const addRow = (vals: string[], style: 'head' | 'body', last = false) => {
    const row = createFrame(table, style === 'head' ? 'Header' : 'Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN_SYSTEM.spacing.md,
      padding: { top: 10, right: 0, bottom: 10, left: 0 },
    });
    row.layoutSizingHorizontal = 'FILL';
    row.counterAxisAlignItems = 'MIN';
    row.strokes = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.border }];
    row.strokeTopWeight = 0;
    row.strokeLeftWeight = 0;
    row.strokeRightWeight = 0;
    row.strokeBottomWeight = last ? 0 : 1;
    vals.forEach((v, i) => cell(row, v, i, style === 'head' ? 'head' : i === 0 ? 'name' : 'body'));
  };

  addRow(['Property', 'Type', 'Default', 'Options'], 'head');
  rows.forEach((r, i) => addRow([r.name, r.type, r.defaultValue, r.options], 'body', i === rows.length - 1));
  return table;
}

// ─── Token Chip ────────────────────────────────────────────────────────────

export async function createTokenChip(
  parent: FrameNode,
  tokenName: string,
  tokenValue: string,
  options?: { color?: { r: number; g: number; b: number } }
): Promise<FrameNode> {
  const chip = createFrame(parent, 'Doc/TokenChip', {
    autoLayout: true,
    layoutMode: 'HORIZONTAL',
    spacing: DESIGN_SYSTEM.spacing.sm,
    padding: { top: 6, right: 10, bottom: 6, left: 10 },
    background: DESIGN_SYSTEM.colors.background,
    borderColor: DESIGN_SYSTEM.colors.border,
    borderWidth: 1,
    cornerRadius: DESIGN_SYSTEM.radius.sm,
  });

  if (options?.color) {
    const colorSwatch = figma.createRectangle();
    colorSwatch.resize(16, 16);
    colorSwatch.fills = [{ type: 'SOLID', color: options.color }];
    colorSwatch.cornerRadius = 2;
    chip.appendChild(colorSwatch);
  }

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);
  createText(chip, `${tokenName}: ${tokenValue}`, {
    fontSize: DESIGN_SYSTEM.typography.sizes.xs,
    fontWeight: DESIGN_SYSTEM.typography.weights.regular,
    color: DESIGN_SYSTEM.colors.text,
  });

  parent.appendChild(chip);
  return chip;
}

// ─── Variant Card ──────────────────────────────────────────────────────────

export async function createVariantCard(
  parent: FrameNode,
  variantName: string,
  properties: Array<{ key: string; value: string }>,
  width: number = 180
): Promise<FrameNode> {
  const card = createFrame(parent, 'Doc/VariantCard', {
    width,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.sm,
    padding: DESIGN_SYSTEM.spacing.md,
    background: DESIGN_SYSTEM.colors.white,
    borderColor: DESIGN_SYSTEM.colors.border,
    borderWidth: 1,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  createText(card, variantName, {
    fontSize: DESIGN_SYSTEM.typography.sizes.sm,
    fontWeight: DESIGN_SYSTEM.typography.weights.semibold,
    color: DESIGN_SYSTEM.colors.text,
  });

  createDivider(card, width - DESIGN_SYSTEM.spacing.md * 2);

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);
  properties.forEach(({ key, value }) => {
    createText(card, `${key}: ${value}`, {
      fontSize: DESIGN_SYSTEM.typography.sizes.xs,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.textSecondary,
      width: width - DESIGN_SYSTEM.spacing.md * 2,
    });
  });

  parent.appendChild(card);
  return card;
}

// ─── Callouts ──────────────────────────────────────────────────────────────
// Tinted surface + a small leading label ("Do" / "Don't" / title). No side bars.

async function createLabelledCallout(
  parent: FrameNode,
  name: string,
  label: string,
  text: string,
  width: number,
  tone: { fg: { r: number; g: number; b: number }; bg: { r: number; g: number; b: number } }
): Promise<FrameNode> {
  const callout = createFrame(parent, name, {
    width,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.xs,
    padding: DESIGN_SYSTEM.spacing.lg,
    background: tone.bg,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);

  createText(callout, label, {
    fontSize: DESIGN_SYSTEM.typography.sizes.sm,
    fontWeight: DESIGN_SYSTEM.typography.weights.semibold,
    color: tone.fg,
  }).textAutoResize = 'WIDTH_AND_HEIGHT';

  const body = createText(callout, text, {
    fontSize: DESIGN_SYSTEM.typography.sizes.base,
    fontWeight: DESIGN_SYSTEM.typography.weights.regular,
    color: DESIGN_SYSTEM.colors.text,
    width: width - DESIGN_SYSTEM.spacing.lg * 2,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
  });
  body.layoutSizingHorizontal = 'FILL';

  parent.appendChild(callout);
  return callout;
}

export function createDoCallout(parent: FrameNode, text: string, width: number = 350): Promise<FrameNode> {
  return createLabelledCallout(parent, 'Doc/Do', 'Do', text, width, {
    fg: DESIGN_SYSTEM.colors.success,
    bg: { r: 0.94, g: 0.98, b: 0.95 },
  });
}

export function createDontCallout(parent: FrameNode, text: string, width: number = 350): Promise<FrameNode> {
  return createLabelledCallout(parent, 'Doc/Dont', "Don't", text, width, {
    fg: DESIGN_SYSTEM.colors.danger,
    bg: { r: 1, g: 0.95, b: 0.95 },
  });
}

export function createInfoCallout(parent: FrameNode, title: string, text: string, width: number = 350): Promise<FrameNode> {
  return createLabelledCallout(parent, 'Doc/Callout', title, text, width, {
    fg: DESIGN_SYSTEM.colors.primary,
    bg: DESIGN_SYSTEM.colors.secondary,
  });
}

export const DESIGN = DESIGN_SYSTEM;
