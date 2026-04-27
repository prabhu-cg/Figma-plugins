import type { SemanticColorRole } from '@/types/schemas';

type RoleKeywords = Record<Exclude<SemanticColorRole, 'unknown'>, string[]>;

const ROLE_KEYWORDS: RoleKeywords = {
  primary:    ['primary', 'brand', 'main', 'key'],
  secondary:  ['secondary', 'accent'],
  success:    ['success', 'positive', 'confirm'],
  warning:    ['warning', 'caution', 'alert'],
  error:      ['error', 'danger', 'destructive'],
  neutral:    ['neutral', 'gray', 'grey', 'slate'],
  surface:    ['surface', 'background', 'bg', 'canvas'],
  'on-surface': ['on-surface', 'foreground', 'fg', 'text'],
};

const COLOR_NAME_TO_ROLE: Record<string, SemanticColorRole> = {
  red:    'error',
  green:  'success',
  yellow: 'warning',
  blue:   'primary',
  white:  'surface',
  black:  'on-surface',
};

export function inferColorRole(tokenName: string): SemanticColorRole {
  const lower = tokenName.toLowerCase();

  for (const [role, keywords] of Object.entries(ROLE_KEYWORDS) as [SemanticColorRole, string[]][]) {
    if (keywords.some(kw => lower.includes(kw))) return role;
  }

  for (const [colorName, role] of Object.entries(COLOR_NAME_TO_ROLE)) {
    if (lower.includes(colorName)) return role;
  }

  return 'unknown';
}
