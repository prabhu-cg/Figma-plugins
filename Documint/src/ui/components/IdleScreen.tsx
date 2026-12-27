import React from 'react';
import { Check } from 'phosphor-react';
import type { GenerationOptions, ProgressStep } from '@/types/messages';
import {
  buttonStyle,
  buttonHoverStyle,
  buttonDisabledStyle,
  STEP_LABELS,
  colors,
} from '../styles';
import { CONTENT_KEYS, PRESETS, type PresetId, type SectionKey } from '../presets';

function SpinnerRing() {
  return (
    <div style={{
      width: 14,
      height: 14,
      borderRadius: '50%',
      border: '2px solid rgba(94,94,99,0.25)',
      borderTopColor: '#5E5E63',
      animation: 'spin 0.75s linear infinite',
      flexShrink: 0,
    }} />
  );
}

interface IdleScreenProps {
  selectionCount: number;
  selectedNames?: string[];
  options: GenerationOptions;
  onOptionsChange: (options: GenerationOptions) => void;
  tab: PresetId;
  onReset: () => void;
  onGenerate: () => void;
  onCancel?: () => void;
  isMinting?: boolean;
  mintingStep?: ProgressStep;
  mintingPercent?: number;
}

interface SectionDef {
  key: SectionKey;
  title: string;
  detail: string;
}

// Adding a section is one entry here; presets and counts follow from it.
const GROUPS: Array<{ label: string; sections: SectionDef[] }> = [
  {
    label: 'Structure',
    sections: [
      { key: 'includeAnatomy', title: 'Anatomy', detail: 'A numbered diagram with one card per part' },
      { key: 'includeProps', title: 'Properties', detail: 'Every component property and its values, with visual comparisons' },
      { key: 'includeRedlines', title: 'Redlines', detail: 'Measures padding and gaps directly on the component' },
      { key: 'includeResize', title: 'Resizing', detail: 'Shows the component at three widths and flags overflow' },
    ],
  },
  {
    label: 'Quality',
    sections: [
      { key: 'includeAccessibility', title: 'Accessibility', detail: 'Inferred role, keyboard and ARIA guidance, target size, and text contrast in every state and mode' },
      { key: 'includeHealth', title: 'Token coverage', detail: 'How much of the component uses tokens and styles, and which fixed values match an existing token' },
    ],
  },
  {
    label: 'Theming',
    sections: [
      { key: 'includeFoundations', title: 'Foundations', detail: 'Lists the color, text and spacing styles and variables in your file' },
      { key: 'includeModes', title: 'Modes', detail: 'Shows the component in each variable mode. Needs a variable collection with 2+ modes' },
    ],
  },
];

export function IdleScreen({
  selectionCount,
  selectedNames,
  options,
  onOptionsChange,
  tab,
  onReset,
  onGenerate,
  onCancel,
  isMinting = false,
  mintingStep,
  mintingPercent,
}: IdleScreenProps) {
  const [isHoveringButton, setIsHoveringButton] = React.useState(false);

  const toggle = (key: SectionKey) => {
    onOptionsChange({ ...options, [key]: !options[key] });
  };

  const selectedCount = CONTENT_KEYS.filter((key) => options[key]).length;
  const preset = PRESETS.find((p) => p.id === tab)!;
  const isCustom = CONTENT_KEYS.some((key) => !!options[key] !== preset.keys.includes(key));

  const canGenerate = selectionCount > 0 && selectedCount > 0;

  const renderRow = (section: SectionDef) => {
    const isChecked = !!options[section.key];
    return (
      <label key={section.key} className="dm-row" title={section.detail}>
        <input type="checkbox" checked={isChecked} onChange={() => toggle(section.key)} />
        <span className="dm-check" aria-hidden="true">
          {isChecked && <Check size={11} color="white" weight="bold" />}
        </span>
        {section.title}
      </label>
    );
  };

  const content = GROUPS.flatMap((g) => g.sections);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Generating summary */}
      {isMinting && (
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '24px 20px',
          textAlign: 'center' as const,
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.textPrimary, marginBottom: 4 }}>
            Generating your spec
          </div>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 10px',
            borderRadius: 6,
            background: colors.hoverBg,
            border: `1px solid ${colors.borderHover}`,
            fontSize: 11,
            color: colors.borderHover,
            fontWeight: 500,
          }}>
            Figma spec
            <span style={{ opacity: 0.4 }}>·</span>
            {selectedCount} section{selectedCount !== 1 ? 's' : ''}
          </div>
        </div>
      )}

      {!isMinting && (
          <div id="spec-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} style={{ flex: 1, minWidth: 0, overflow: 'auto', padding: 24, background: colors.bg }}>
            <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.5, color: colors.textSecondary }}>{preset.output}</p>
            <div role="group" aria-label="Sections" className="dm-list">{content.map(renderRow)}</div>
            {isCustom && (
              <button type="button" className="dm-link" onClick={onReset} style={{ marginTop: 12 }}>Reset to default</button>
            )}
          </div>
      )}

      {/* Footer */}
      <div style={{ padding: '12px 16px 16px', flexShrink: 0, borderTop: `1px solid ${colors.border}` }}>
        {isMinting ? (
          <>
            <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={mintingPercent ?? 0} aria-label="Generating spec" style={{ height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden', marginBottom: 8 }}>
              <div style={{
                height: '100%',
                borderRadius: 2,
                backgroundColor: colors.borderHover,
                width: '100%',
                transformOrigin: 'left center',
                transform: `scaleX(${(mintingPercent ?? 0) / 100})`,
                transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
              }} />
            </div>
            <button
              onClick={onCancel}
              style={{
                width: '100%',
                height: 40,
                borderRadius: 6,
                border: `1px solid ${colors.border}`,
                background: colors.surface,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '0 12px',
                gap: 8,
                boxSizing: 'border-box' as const,
              }}
            >
              <SpinnerRing />
              <span style={{ flex: 1, textAlign: 'left', fontSize: 12, color: colors.textPrimary }}>
                {mintingStep ? STEP_LABELS[mintingStep] : 'Generating…'}
              </span>
              <span style={{ fontSize: 12, color: colors.textSecondary, marginRight: 8 }}>
                {mintingPercent ?? 0}%
              </span>
              <span style={{
                fontSize: 12,
                fontWeight: 600,
                color: colors.textSecondary,
                borderLeft: `1px solid ${colors.border}`,
                paddingLeft: 10,
              }}>
                Cancel
              </span>
            </button>
          </>
        ) : (
          <>
            <div style={{ textAlign: 'center', marginBottom: 8, fontSize: 12, color: colors.textSecondary }}>
              {selectedNames && selectedNames.length === 1 ? selectedNames[0] : `${selectionCount} items`} · {selectedCount} section{selectedCount !== 1 ? 's' : ''}
            </div>
            <button
              onClick={onGenerate}
              disabled={!canGenerate}
              onMouseEnter={() => setIsHoveringButton(true)}
              onMouseLeave={() => setIsHoveringButton(false)}
              style={{
                ...buttonStyle,
                ...(isHoveringButton && canGenerate ? buttonHoverStyle : {}),
                ...(!canGenerate ? buttonDisabledStyle : {}),
                width: '100%',
                height: 40,
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              Generate spec
            </button>
          </>
        )}
      </div>
    </div>
  );
}
