import type { AnatomyRole, ComponentCategory, AccessibilityRole } from '@/types/schemas';

// ─── Anatomy ──────────────────────────────────────────────────────────────────

interface AnatomyRule { keywords: string[]; role: AnatomyRole }

const ANATOMY_RULES: AnatomyRule[] = [
  { keywords: ['icon', 'leading-icon', 'trailing-icon'],                role: 'icon' },
  { keywords: ['label', 'text', 'title', 'caption'],                    role: 'text' },
  { keywords: ['container', 'background', 'fill', 'wrapper', 'frame'],  role: 'container' },
  { keywords: ['indicator', 'dot', 'badge', 'chip'],                    role: 'indicator' },
  { keywords: ['image', 'thumbnail', 'avatar', 'media', 'photo'],       role: 'media' },
];

export function inferAnatomyRole(layerName: string): AnatomyRole {
  const lower = layerName.toLowerCase();
  for (const { keywords, role } of ANATOMY_RULES) {
    if (keywords.some(kw => lower.includes(kw))) return role;
  }
  return 'unknown';
}

// ─── Component Category ───────────────────────────────────────────────────────

const ATOM_KEYWORDS    = ['button', 'input', 'checkbox', 'radio', 'icon', 'badge', 'tag', 'chip', 'avatar', 'tooltip', 'toggle', 'switch'];
const MOLECULE_KEYWORDS = ['card', 'form', 'field', 'search', 'dropdown', 'select', 'menu', 'list', 'item', 'row', 'tab'];
const ORGANISM_KEYWORDS = ['header', 'footer', 'nav', 'navigation', 'sidebar', 'modal', 'dialog', 'table', 'banner', 'hero'];

export function inferComponentCategory(name: string): ComponentCategory {
  const lower = name.toLowerCase();
  if (ATOM_KEYWORDS.some(kw => lower.includes(kw)))     return 'atom';
  if (MOLECULE_KEYWORDS.some(kw => lower.includes(kw))) return 'molecule';
  if (ORGANISM_KEYWORDS.some(kw => lower.includes(kw))) return 'organism';
  return 'unknown';
}

// ─── Accessibility ────────────────────────────────────────────────────────────

const A11Y_ROLE_MAP: Array<[string, AccessibilityRole]> = [
  ['button', 'button'], ['btn', 'button'],
  ['link', 'link'],     ['anchor', 'link'],
  ['input', 'input'],   ['textfield', 'input'], ['textarea', 'input'],
  ['checkbox', 'checkbox'],
  ['radio', 'radio'],
  ['listitem', 'listitem'], ['item', 'listitem'],
];

export function inferAccessibilityRole(name: string): AccessibilityRole {
  const lower = name.toLowerCase();
  for (const [kw, role] of A11Y_ROLE_MAP) {
    if (lower.includes(kw)) return role;
  }
  return 'unknown';
}

export function inferKeyboardInteraction(role: AccessibilityRole): string {
  const map: Record<AccessibilityRole, string> = {
    button:   'Enter or Space to activate',
    link:     'Enter to navigate',
    input:    'Type to enter text; Tab to move focus',
    checkbox: 'Space to toggle',
    radio:    'Arrow keys to select between options',
    listitem: 'Arrow keys to navigate; Enter to select',
    unknown:  'Tab to focus',
  };
  return map[role];
}

// The full set of ARIA attributes an engineer might apply to a control of this
// role — a complete reference, independent of which variants exist in the file.
// Each entry pairs the attribute with a short note on when to reach for it.
// Distinct from `inferAriaAttributes`, which returns only the minimal subset
// actually implied by the detected role + variant states.
export function possibleAriaAttributes(role: AccessibilityRole): string[] {
  const byRole: Record<AccessibilityRole, string[]> = {
    button: [
      'aria-pressed — for toggle buttons (on / off)',
      'aria-expanded — when it discloses or collapses content',
      'aria-haspopup — when it opens a menu, listbox or dialog',
      'aria-controls — id of the element it controls',
      'aria-disabled — mirror the disabled state',
      'aria-busy — during an in-progress / loading action',
    ],
    link: [
      'aria-current — mark the current page or step',
      'aria-disabled — for a visually-disabled link',
      'aria-haspopup — when it opens a popup',
    ],
    input: [
      'aria-required — when the field is mandatory',
      'aria-invalid — when the value fails validation',
      'aria-readonly — when the field is read-only',
      'aria-disabled — mirror the disabled state',
      'aria-placeholder — programmatic placeholder text',
      'aria-autocomplete — for suggestion / autocomplete inputs',
      'aria-multiline — for multi-line text areas',
    ],
    checkbox: [
      'aria-checked — true / false / mixed (required)',
      'aria-required — when the control is mandatory',
      'aria-invalid — when validation fails',
      'aria-disabled — mirror the disabled state',
    ],
    radio: [
      'aria-checked — true / false (required)',
      'aria-disabled — mirror the disabled state',
    ],
    listitem: [
      'aria-selected — selection state within the list',
      'aria-disabled — for a non-selectable item',
      'aria-setsize — total number of items in the set',
      'aria-posinset — position of this item in the set',
    ],
    unknown: [],
  };

  // Attributes useful on almost any interactive element.
  const common = [
    'aria-label — when there is no visible text label',
    'aria-labelledby — to reference a visible label element',
    'aria-describedby — to reference help / error text',
  ];

  const roleAttrs = byRole[role] || [];
  return [...roleAttrs, ...common];
}

// General, principle-based "when to use / when not to use" guidance keyed by
// the inferred control role. This is NOT measured from the file — it is
// category-level guidance drawn from established references (W3C WAI-ARIA
// Authoring Practices, Material Design, Apple Human Interface Guidelines).
// It is intentionally returned only for confidently-detected roles; callers
// must label it as general guidance (see `sources`) rather than presenting it
// as component-specific fact. Returns null for `unknown` so nothing is shown.
export function roleUsageGuidance(
  role: AccessibilityRole
): { whenToUse: string[]; whenNotToUse: string[]; sources: string } | null {
  const SOURCES = 'WAI-ARIA APG, Material Design & Apple HIG';

  const guidance: Partial<Record<AccessibilityRole, { whenToUse: string[]; whenNotToUse: string[] }>> = {
    button: {
      whenToUse: [
        'Trigger an immediate, in-place action (submit, save, delete, open a dialog)',
        'Give a clear, high-emphasis call to action on the current view',
      ],
      whenNotToUse: [
        'Navigating to another page or view — use a link instead',
        'Toggling a single on/off setting — use a switch or checkbox',
      ],
    },
    link: {
      whenToUse: [
        'Navigate to another page, view, or an anchor on the page',
        'Point to a downloadable file or external resource with a real URL',
      ],
      whenNotToUse: [
        'Performing an in-place action — use a button instead',
        'Submitting a form or otherwise mutating data',
      ],
    },
    input: {
      whenToUse: [
        'Collect short, free-form text or numeric input',
        'The expected value is open-ended (name, email, search query)',
      ],
      whenNotToUse: [
        'Choosing from a small fixed set — use radios, a select, or chips',
        'Toggling a boolean — use a checkbox or switch',
      ],
    },
    checkbox: {
      whenToUse: [
        'Toggle an independent on/off option',
        'Select zero or more items from a list',
      ],
      whenNotToUse: [
        'Choosing exactly one option from several — use radio buttons',
        'Applying a change instantly with no submit — consider a switch',
      ],
    },
    radio: {
      whenToUse: [
        'Choose exactly one option from a small, visible set (2–5)',
        'All options should be visible at once for comparison',
      ],
      whenNotToUse: [
        'Selecting multiple values — use checkboxes',
        'More than ~6 options — use a select/dropdown',
      ],
    },
    listitem: {
      whenToUse: [
        'Present one selectable entry within a list or menu',
        'Items share a parent list with consistent structure',
      ],
      whenNotToUse: [
        'Standalone actions outside a list — use a button or link',
      ],
    },
  };

  const entry = guidance[role];
  if (!entry) return null;
  return { whenToUse: entry.whenToUse, whenNotToUse: entry.whenNotToUse, sources: SOURCES };
}

export function inferAriaAttributes(role: AccessibilityRole, states: string[]): string[] {
  const attrs: string[] = [];
  // States come from Figma variant option values (e.g. "Disabled", "Pressed")
  // as authored, so match case-insensitively rather than against literals.
  const lowerStates = states.map(s => s.toLowerCase());
  const has = (kw: string) => lowerStates.some(s => s.includes(kw));

  // Role-based baseline — attributes any accessible implementation of this
  // role needs to support, independent of which variants exist in the file.
  if (role === 'checkbox') attrs.push('aria-checked');
  if (role === 'radio') attrs.push('aria-checked');
  if (role === 'input') attrs.push('aria-required', 'aria-invalid');

  // State-derived — only added when a matching variant was actually detected.
  if (has('disabled')) attrs.push('aria-disabled');
  if (role === 'button' && has('press')) attrs.push('aria-pressed');
  if (has('expanded') || has('open')) attrs.push('aria-expanded');
  if (has('selected') || (role === 'listitem' && has('active'))) attrs.push('aria-selected');
  if (has('loading') || has('busy')) attrs.push('aria-busy');
  if (has('readonly') || has('read-only') || has('read only')) attrs.push('aria-readonly');
  if (role === 'link' && (has('current') || has('active'))) attrs.push('aria-current');

  return Array.from(new Set(attrs));
}
