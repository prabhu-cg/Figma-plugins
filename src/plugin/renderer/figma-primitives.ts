// ─── Figma Documentation Primitives ─────────────────────────────────────────
// Reusable components for building polished documentation pages inside Figma

import type { RootManifest } from '@/types/schemas';

// ─── Design System ──────────────────────────────────────────────────────────

const DESIGN_SYSTEM = {
  colors: {
    text: { r: 0.13, g: 0.13, b: 0.13 }, // #212121
    textSecondary: { r: 0.5, g: 0.5, b: 0.5 }, // #808080
    textTertiary: { r: 0.7, g: 0.7, b: 0.7 }, // #B3B3B3
    border: { r: 0.92, g: 0.92, b: 0.92 }, // #EBEBEB
    background: { r: 0.98, g: 0.98, b: 0.98 }, // #FAFAFA
    white: { r: 1, g: 1, b: 1 },
    primary: { r: 0.7804, g: 0.2706, b: 0.0157 }, // #C74504 — brand primary CTA
    secondary: { r: 1, g: 0.9804, b: 0.9373 }, // #FFFAEF — brand secondary / warm wash
    success: { r: 0, g: 0.6, b: 0.3 }, // #009933
    warning: { r: 1, g: 0.6, b: 0 }, // #FF9900
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  radius: {
    sm: 4,
    md: 8,
    lg: 12,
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
      xs: 10,
      sm: 11,
      base: 12,
      lg: 14,
      xl: 16,
      xxl: 20,
      xxxl: 28,
    },
    lineHeights: {
      xs: 14,
      sm: 16,
      base: 18,
      lg: 20,
      xl: 24,
      xxl: 28,
      xxxl: 36,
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

  const accent = DESIGN_SYSTEM.colors.primary;      // brand primary (#C74504)
  const tint = DESIGN_SYSTEM.colors.secondary;      // brand secondary wash (#FFFAEF)
  const pillBorder = { r: 0.86, g: 0.62, b: 0.5 };  // muted orange outline for pills

  // Hero container: full-width cream band with a flush accent bar along the
  // bottom edge (square corners, so the bar reads as a clean underline).
  const header = createFrame(parent, 'Doc/Header', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: 0,
    background: tint,
  });
  header.layoutSizingHorizontal = 'FILL';

  // Padded content column (added first — the accent bar sits below it).
  const content = createFrame(header, 'Header Content', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.sm,
    padding: DESIGN_SYSTEM.spacing.xl,
  });
  content.layoutSizingHorizontal = 'FILL';

  // Eyebrow / kicker — small, uppercase, letter-spaced accent label.
  if (meta?.kicker) {
    const kicker = createText(content, meta.kicker.toUpperCase(), {
      fontSize: DESIGN_SYSTEM.typography.sizes.xs,
      fontWeight: DESIGN_SYSTEM.typography.weights.bold,
      color: accent,
    });
    // Hug the text so it stays on one line instead of wrapping in a fixed box.
    kicker.textAutoResize = 'WIDTH_AND_HEIGHT';
    kicker.letterSpacing = { value: 8, unit: 'PERCENT' };
  }

  // Large title — fills the header width so long names wrap instead of clipping.
  const titleText = createText(content, title, {
    fontSize: DESIGN_SYSTEM.typography.sizes.xxxl,
    fontWeight: DESIGN_SYSTEM.typography.weights.bold,
    color: DESIGN_SYSTEM.colors.text,
    width: width - DESIGN_SYSTEM.spacing.xl * 2,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.xxxl,
  });
  titleText.layoutSizingHorizontal = 'FILL';

  if (description) {
    const descText = createText(content, description, {
      fontSize: DESIGN_SYSTEM.typography.sizes.base,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.textSecondary,
      width: width - DESIGN_SYSTEM.spacing.xl * 2,
      lineHeight: DESIGN_SYSTEM.typography.lineHeights.lg,
    });
    descText.layoutSizingHorizontal = 'FILL';
  }

  // Metadata as pills instead of a flat dot-separated line.
  const tags = (meta?.tags || []).filter(Boolean);
  if (tags.length > 0) {
    const pillRow = createFrame(content, 'Header Meta', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN_SYSTEM.spacing.sm,
      padding: { top: DESIGN_SYSTEM.spacing.xs, right: 0, bottom: 0, left: 0 },
    });
    pillRow.layoutSizingHorizontal = 'FILL';
    pillRow.layoutWrap = 'WRAP';
    pillRow.counterAxisSpacing = DESIGN_SYSTEM.spacing.sm;
    for (const tag of tags) {
      const pill = createFrame(pillRow, 'Pill', {
        autoLayout: true,
        layoutMode: 'HORIZONTAL',
        padding: { top: 4, right: 10, bottom: 4, left: 10 },
        background: tint, // blend into the cream band; the orange outline defines it
        cornerRadius: 999,
        borderColor: pillBorder,
        borderWidth: 1,
      });
      pill.counterAxisAlignItems = 'CENTER';
      createText(pill, tag, {
        fontSize: DESIGN_SYSTEM.typography.sizes.xs,
        fontWeight: DESIGN_SYSTEM.typography.weights.medium,
        color: accent,
      });
    }
  }

  // Flush accent bar along the bottom edge — the brand "underline".
  const bar = figma.createRectangle();
  bar.resize(width, 6);
  bar.fills = [{ type: 'SOLID', color: accent }];
  header.appendChild(bar);
  bar.layoutSizingHorizontal = 'FILL';
  bar.layoutSizingVertical = 'FIXED';

  return header;
}

// ─── Section Primitive ──────────────────────────────────────────────────────

export async function createDocSection(
  parent: FrameNode,
  title: string,
  width: number = 400
): Promise<FrameNode> {
  const section = createFrame(parent, 'Doc/Section', {
    width,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.md,
    padding: DESIGN_SYSTEM.spacing.md,
  });

  section.layoutSizingHorizontal = 'FILL';

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  createText(section, title, {
    fontSize: DESIGN_SYSTEM.typography.sizes.lg,
    fontWeight: DESIGN_SYSTEM.typography.weights.semibold,
    color: DESIGN_SYSTEM.colors.text,
  });

  const sectionDivider = createDivider(section, width - DESIGN_SYSTEM.spacing.md * 2);
  sectionDivider.layoutSizingHorizontal = 'FILL';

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

  const LABEL_W = 100;

  properties.forEach(({ label, value }, index) => {
    const row = createFrame(grid, 'Property Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: DESIGN_SYSTEM.spacing.md,
      padding: {
        top: DESIGN_SYSTEM.spacing.sm,
        right: DESIGN_SYSTEM.spacing.sm,
        bottom: DESIGN_SYSTEM.spacing.sm,
        left: DESIGN_SYSTEM.spacing.sm,
      },
    });
    row.layoutSizingHorizontal = 'FILL';
    if (index % 2 === 0) {
      row.fills = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.background }];
    }

    createText(row, label, {
      fontSize: DESIGN_SYSTEM.typography.sizes.sm,
      fontWeight: DESIGN_SYSTEM.typography.weights.medium,
      color: DESIGN_SYSTEM.colors.textSecondary,
      width: LABEL_W,
    });

    const valueText = createText(row, value, {
      fontSize: DESIGN_SYSTEM.typography.sizes.sm,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.text,
      width: 200,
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

// ─── Property Cards (2-column grid) ───────────────────────────────────────

export async function createPropertyCards(
  parent: FrameNode,
  properties: Array<{ label: string; value: string; icon?: SpecIconKind }>,
  withBackground: boolean = false,
): Promise<FrameNode> {
  const container = createFrame(parent, 'Doc/PropertyGrid', {
    autoLayout: true,
    layoutMode: 'HORIZONTAL',
    spacing: DESIGN_SYSTEM.spacing.sm,
  });
  container.layoutSizingHorizontal = 'FILL';
  container.counterAxisAlignItems = 'MIN';

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);

  const addCard = (col: FrameNode, label: string, value: string, icon?: SpecIconKind) => {
    const cardOptions: any = {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: DESIGN_SYSTEM.spacing.xs,
      padding: DESIGN_SYSTEM.spacing.sm,
      cornerRadius: DESIGN_SYSTEM.radius.sm,
    };
    if (withBackground) {
      cardOptions.background = DESIGN_SYSTEM.colors.background;
    }
    const card = createFrame(col, 'Property Card', cardOptions);
    card.layoutSizingHorizontal = 'FILL';

    const labelRow = createFrame(card, 'Label Row', {
      autoLayout: true,
      layoutMode: 'HORIZONTAL',
      spacing: 4,
    });
    labelRow.counterAxisAlignItems = 'CENTER';
    if (icon) createSpecIcon(labelRow, icon);
    createText(labelRow, label.toUpperCase(), {
      fontSize: DESIGN_SYSTEM.typography.sizes.xs,
      fontWeight: DESIGN_SYSTEM.typography.weights.semibold,
      color: DESIGN_SYSTEM.colors.textSecondary,
    });

    const valText = createText(card, value, {
      fontSize: DESIGN_SYSTEM.typography.sizes.sm,
      fontWeight: DESIGN_SYSTEM.typography.weights.regular,
      color: DESIGN_SYSTEM.colors.text,
      width: 150,
    });
    valText.layoutSizingHorizontal = 'FILL';
  };

  const leftProps = properties.filter((_, i) => i % 2 === 0);
  const rightProps = properties.filter((_, i) => i % 2 === 1);

  const leftCol = createFrame(container, 'Left', {
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.sm,
  });
  leftCol.layoutSizingHorizontal = 'FILL';
  leftProps.forEach(({ label, value, icon }) => addCard(leftCol, label, value, icon));

  if (rightProps.length > 0) {
    const rightCol = createFrame(container, 'Right', {
      autoLayout: true,
      layoutMode: 'VERTICAL',
      spacing: DESIGN_SYSTEM.spacing.sm,
    });
    rightCol.layoutSizingHorizontal = 'FILL';
    rightProps.forEach(({ label, value, icon }) => addCard(rightCol, label, value, icon));
  }

  return container;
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

// ─── Do/Don't Callout ──────────────────────────────────────────────────────

export async function createDoCallout(parent: FrameNode, text: string, width: number = 350): Promise<FrameNode> {
  const callout = createFrame(parent, 'Doc/Do', {
    width,
    autoLayout: true,
    layoutMode: 'HORIZONTAL',
    spacing: DESIGN_SYSTEM.spacing.md,
    padding: DESIGN_SYSTEM.spacing.md,
    background: { r: 0.95, g: 1, b: 0.97 }, // Light green
    borderColor: DESIGN_SYSTEM.colors.success,
    borderWidth: 1,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });

  const indicator = figma.createRectangle();
  indicator.resize(4, 100);
  indicator.fills = [{ type: 'SOLID', color: DESIGN_SYSTEM.colors.success }];
  indicator.cornerRadius = 2;
  callout.appendChild(indicator);

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);
  createText(callout, text, {
    fontSize: DESIGN_SYSTEM.typography.sizes.sm,
    fontWeight: DESIGN_SYSTEM.typography.weights.regular,
    color: DESIGN_SYSTEM.colors.text,
    width: width - DESIGN_SYSTEM.spacing.md * 3,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.lg,
  });

  parent.appendChild(callout);
  return callout;
}

export async function createDontCallout(parent: FrameNode, text: string, width: number = 350): Promise<FrameNode> {
  const callout = createFrame(parent, 'Doc/Dont', {
    width,
    autoLayout: true,
    layoutMode: 'HORIZONTAL',
    spacing: DESIGN_SYSTEM.spacing.md,
    padding: DESIGN_SYSTEM.spacing.md,
    background: { r: 1, g: 0.95, b: 0.95 }, // Light red
    borderColor: { r: 1, g: 0.2, b: 0.2 },
    borderWidth: 1,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });

  const indicator = figma.createRectangle();
  indicator.resize(4, 100);
  indicator.fills = [{ type: 'SOLID', color: { r: 1, g: 0.2, b: 0.2 } }];
  indicator.cornerRadius = 2;
  callout.appendChild(indicator);

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);
  createText(callout, text, {
    fontSize: DESIGN_SYSTEM.typography.sizes.sm,
    fontWeight: DESIGN_SYSTEM.typography.weights.regular,
    color: DESIGN_SYSTEM.colors.text,
    width: width - DESIGN_SYSTEM.spacing.md * 3,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.lg,
  });

  parent.appendChild(callout);
  return callout;
}

// ─── Callout/Info Box ──────────────────────────────────────────────────────

export async function createInfoCallout(parent: FrameNode, title: string, text: string, width: number = 350): Promise<FrameNode> {
  const callout = createFrame(parent, 'Doc/Callout', {
    width,
    autoLayout: true,
    layoutMode: 'VERTICAL',
    spacing: DESIGN_SYSTEM.spacing.sm,
    padding: DESIGN_SYSTEM.spacing.md,
    background: { r: 0.95, g: 0.98, b: 1 }, // Light blue
    borderColor: DESIGN_SYSTEM.colors.primary,
    borderWidth: 1,
    cornerRadius: DESIGN_SYSTEM.radius.md,
  });

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.semibold);
  createText(callout, title, {
    fontSize: DESIGN_SYSTEM.typography.sizes.sm,
    fontWeight: DESIGN_SYSTEM.typography.weights.semibold,
    color: DESIGN_SYSTEM.colors.primary,
  });

  await loadFont(DESIGN_SYSTEM.typography.fontFamily, DESIGN_SYSTEM.typography.weights.regular);
  createText(callout, text, {
    fontSize: DESIGN_SYSTEM.typography.sizes.xs,
    fontWeight: DESIGN_SYSTEM.typography.weights.regular,
    color: DESIGN_SYSTEM.colors.text,
    width: width - DESIGN_SYSTEM.spacing.md * 2,
    lineHeight: DESIGN_SYSTEM.typography.lineHeights.base,
  });

  parent.appendChild(callout);
  return callout;
}

export const DESIGN = DESIGN_SYSTEM;
