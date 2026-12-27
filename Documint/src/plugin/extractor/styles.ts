import type { RawColorStyle, RawTextStyle, RawEffectStyle, RawGridStyle } from '@/types/raw';

export async function extractColorStyles(): Promise<RawColorStyle[]> {
  return ((await figma.getLocalPaintStylesAsync()) as any[]).map((s: any) => ({
    id: s.id as string,
    name: s.name as string,
    paints: s.paints,
  }));
}

export async function extractTextStyles(): Promise<RawTextStyle[]> {
  return ((await figma.getLocalTextStylesAsync()) as any[]).map((s: any) => ({
    id: s.id as string,
    name: s.name as string,
    fontName: s.fontName,
    fontSize: s.fontSize as number,
    lineHeight: s.lineHeight,
    letterSpacing: s.letterSpacing,
    textCase: s.textCase,
    textDecoration: s.textDecoration,
  }));
}

export async function extractEffectStyles(): Promise<RawEffectStyle[]> {
  return ((await figma.getLocalEffectStylesAsync()) as any[]).map((s: any) => ({
    id: s.id as string,
    name: s.name as string,
    effects: s.effects,
  }));
}

export async function extractGridStyles(): Promise<RawGridStyle[]> {
  return ((await figma.getLocalGridStylesAsync()) as any[]).map((s: any) => ({
    id: s.id as string,
    name: s.name as string,
    grids: s.layoutGrids,
  }));
}
