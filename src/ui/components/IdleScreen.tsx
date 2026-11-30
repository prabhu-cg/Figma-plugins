import React from 'react';
import {
  TreeStructure,
  SlidersHorizontal,
  Wheelchair,
  Palette,
  CircleHalf,
  BracketsCurly,
  Eyedropper,
  Check,
  Coins,
  ArrowsHorizontal,
  Ruler,
} from 'phosphor-react';
import type { GenerationOptions, ProgressStep } from '@/types/messages';
import {
  buttonStyle,
  buttonHoverStyle,
  buttonDisabledStyle,
  STEP_LABELS,
  exportCardStyle,
  exportCardHoverStyle,
  colors,
} from '../styles';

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
  options: GenerationOptions;
  onOptionsChange: (options: GenerationOptions) => void;
  onGenerate: () => void;
  onCancel?: () => void;
  isMinting?: boolean;
  mintingStep?: ProgressStep;
  mintingPercent?: number;
}

type SectionKey = keyof GenerationOptions;

interface SectionDef {
  key: SectionKey;
  title: string;
  description: string;
  icon: React.ReactNode;
}

const iconProps = { size: 22, color: colors.textPrimary, weight: 'regular' as const };

const CORE_SECTIONS: SectionDef[] = [
  {
    key: 'includeAnatomy',
    title: 'Anatomy',
    description: 'Layer breakdown with a numbered diagram and per-part specs',
    icon: <TreeStructure {...iconProps} />,
  },
  {
    key: 'includeProps',
    title: 'Properties',
    description: 'Every component property and its values, with visual comparisons',
    icon: <SlidersHorizontal {...iconProps} />,
  },
  {
    key: 'includeAccessibility',
    title: 'Accessibility',
    description: 'Inferred role, keyboard and ARIA guidance, target size, and text contrast in every state and mode',
    icon: <Wheelchair {...iconProps} />,
  },
  {
    key: 'includeHealth',
    title: 'Token coverage',
    description: 'How much of the component uses tokens and styles, and which fixed values match an existing token',
    icon: <Coins {...iconProps} />,
  },
];

const OPTIONAL_SECTIONS: SectionDef[] = [
  {
    key: 'includeResize',
    title: 'Resizing',
    description: 'Shows the component at a narrow, default and wide width, and flags overflow',
    icon: <ArrowsHorizontal {...iconProps} />,
  },
  {
    key: 'includeRedlines',
    title: 'Redlines',
    description: 'Measures padding and gaps directly on the component',
    icon: <Ruler {...iconProps} />,
  },
  {
    key: 'includeFoundations',
    title: 'Foundations',
    description: 'Adds a page listing the color, text and spacing styles and variables in your file',
    icon: <Palette {...iconProps} />,
  },
  {
    key: 'includeModes',
    title: 'Modes',
    description: 'Shows the component in each variable mode, like Light and Dark. Needs a variable collection with 2+ modes',
    icon: <CircleHalf {...iconProps} />,
  },
  {
    key: 'themeFromDesignSystem',
    title: 'Match design system colors',
    description: "Colors the spec page (header rule, markers) with your brand color instead of Documint orange. Falls back if none is found",
    icon: <Eyedropper {...iconProps} />,
  },
  {
    key: 'exportDataJson',
    title: 'Export raw data (JSON)',
    description: 'Also download the full documentation as a machine-readable JSON file',
    icon: <BracketsCurly {...iconProps} />,
  },
];

export function IdleScreen({
  selectionCount,
  options,
  onOptionsChange,
  onGenerate,
  onCancel,
  isMinting = false,
  mintingStep,
  mintingPercent,
}: IdleScreenProps) {
  const [hoveredCard, setHoveredCard] = React.useState<string | null>(null);
  const [isHoveringButton, setIsHoveringButton] = React.useState(false);

  const toggle = (key: SectionKey) => {
    onOptionsChange({ ...options, [key]: !options[key] });
  };

  const selectedCount = [...CORE_SECTIONS, ...OPTIONAL_SECTIONS]
    .filter((s) => options[s.key]).length;

  const canGenerate = selectionCount > 0 && selectedCount > 0;

  const renderCard = (section: SectionDef) => {
    const isChecked = !!options[section.key];
    return (
      <label
        key={section.key}
        className="dm-option"
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 12px',
          borderRadius: 8,
          border: `1px solid ${isChecked ? colors.borderHover : colors.border}`,
          background: isChecked ? colors.hoverBg : colors.bg,
        }}
      >
        <input
          type="checkbox"
          checked={isChecked}
          onChange={() => toggle(section.key)}
        />
        <span
          className="dm-check"
          aria-hidden="true"
          style={{
            flexShrink: 0,
            width: 18,
            height: 18,
            borderRadius: 5,
            border: `1.5px solid ${isChecked ? colors.borderHover : colors.textTertiary}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isChecked && <Check size={12} color="white" weight="bold" />}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: colors.textPrimary, marginBottom: 2 }}>
            {section.title}
          </span>
          <span style={{ display: 'block', fontSize: 12, color: colors.textSecondary, lineHeight: 1.4 }}>
            {section.description}
          </span>
        </span>
      </label>
    );
  };

  const groupHeader = (label: string, sublabel: string) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
      <h2 style={{ margin: 0, fontSize: 12, fontWeight: 600, color: colors.textPrimary }}>{label}</h2>
      <span style={{ fontSize: 12, color: colors.textTertiary }}>{sublabel}</span>
    </div>
  );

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

      {/* Options list */}
      {!isMinting && (
        <div style={{
          flex: 1,
          overflow: 'auto',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          minHeight: 0,
        }}>
          <div style={{ marginBottom: 2 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: colors.textPrimary, marginBottom: 2 }}>
              Choose what to document
            </div>
            <div style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 1.4 }}>
              Pick the sections for your spec page.
            </div>
          </div>

          {groupHeader('Core', 'On by default')}
          <div role="group" aria-label="Core sections" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{CORE_SECTIONS.map(renderCard)}</div>

          {groupHeader('Optional', 'Off by default')}
          <div role="group" aria-label="Optional sections" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{OPTIONAL_SECTIONS.map(renderCard)}</div>

          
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
              {selectionCount} item{selectionCount !== 1 ? 's' : ''} selected · {selectedCount} section{selectedCount !== 1 ? 's' : ''}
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
