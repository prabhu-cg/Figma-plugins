/// <reference types="@figma/plugin-typings" />

// Raw shapes extracted directly from the Figma API — no inference applied.
// These types mirror the Figma API as closely as possible.

export interface RawColorStyle {
  id: string;
  name: string;
  paints: readonly Paint[];
}

export interface RawTextStyle {
  id: string;
  name: string;
  fontName: FontName;
  fontSize: number;
  lineHeight: LineHeight;
  letterSpacing: LetterSpacing;
  textCase: TextCase;
  textDecoration: TextDecoration;
}

export interface RawEffectStyle {
  id: string;
  name: string;
  effects: readonly Effect[];
}

export interface RawGridStyle {
  id: string;
  name: string;
  grids: readonly LayoutGrid[];
}

export interface RawVariable {
  id: string;
  name: string;
  collectionId: string;
  collectionName: string;
  resolvedType: VariableResolvedDataType;
  valuesByMode: Record<string, unknown>;
  aliasedVariableId: string | null;
}

export interface RawComponentNode {
  id: string;
  name: string;
  key: string;
  type: 'COMPONENT';
  children?: readonly RawNode[];
  componentPropertyDefinitions?: ComponentPropertyDefinitions;
  fillStyleId?: string;
  strokeStyleIds?: readonly string[];
  textStyleId?: string;
  effectStyleId?: string;
  fills?: readonly Paint[];
  strokes?: readonly Paint[];
  effects?: readonly Effect[];
}

export interface RawVariantNode {
  id: string;
  name: string;
  type: 'COMPONENT_SET';
  children: readonly RawNode[];
  variantGroupProperties?: Record<string, VariableAlias | VariableAlias>;
}

export interface RawInstanceNode {
  id: string;
  name: string;
  type: 'INSTANCE';
  componentKey?: string;
  mainComponent?: RawComponentNode;
  componentProperties?: ComponentProperties;
  children?: readonly RawNode[];
  fills?: readonly Paint[];
  strokes?: readonly Paint[];
  effects?: readonly Effect[];
}

export type RawNode =
  | RawComponentNode
  | RawVariantNode
  | RawInstanceNode
  | SceneNode;
