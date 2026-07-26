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
      border: '2px solid rgba(102,102,102,0.25)',
      borderTopColor: '#666666',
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
    description: 'Inferred role, keyboard & ARIA guidance, contrast and target-size checks',
    icon: <Wheelchair {...iconProps} />,
  },
];

const OPTIONAL_SECTIONS: SectionDef[] = [
  {
    key: 'includeFoundations',
    title: 'Foundations',
    description: 'Colors, typography and spacing tokens used across the selection',
    icon: <Palette {...iconProps} />,
  },
  {
    key: 'includeModes',
    title: 'Modes',
    description: 'Variable modes (e.g. light / dark) documented side by side',
    icon: <CircleHalf {...iconProps} />,
  },
  {
    key: 'themeFromDesignSystem',
    title: 'Match design system colors',
    description: "Theme the spec's accent from a primary/brand color in your color tokens (falls back to the default)",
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
    const isHovered = hoveredCard === section.key;
    return (
      <div
        key={section.key}
        onClick={() => toggle(section.key)}
        onMouseEnter={() => setHoveredCard(section.key)}
        onMouseLeave={() => setHoveredCard(null)}
        style={{
          ...exportCardStyle,
          ...(isHovered && !isChecked ? exportCardHoverStyle : {}),
          ...(isChecked ? { border: `2px solid ${colors.borderHover}`, background: colors.hoverBg } : {}),
        }}
      >
        {/* Icon */}
        <div
          style={{
            flexShrink: 0,
            width: 40,
            height: 40,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 8,
            backgroundColor: isChecked ? colors.hoverBg : '#F5F5F5',
          }}
        >
          {section.icon}
        </div>

        {/* Text */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: colors.textPrimary, marginBottom: 4 }}>
            {section.title}
          </div>
          <div style={{ fontSize: 11, color: colors.textSecondary, lineHeight: 1.5 }}>
            {section.description}
          </div>
        </div>

        {/* Checkbox indicator */}
        <div
          style={{
            flexShrink: 0,
            width: 22,
            height: 22,
            borderRadius: '50%',
            border: isChecked ? 'none' : `2px solid ${colors.border}`,
            backgroundColor: isChecked ? colors.borderHover : 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.15s',
          }}
        >
          {isChecked && <Check size={13} color="white" weight="bold" />}
        </div>
      </div>
    );
  };

  const sectionHeader = (label: string, sublabel: string) => (
    <div style={{ marginTop: 4, marginBottom: 2 }}>
      <div style={{
        fontSize: 9,
        fontWeight: 700,
        color: colors.textTertiary,
        textTransform: 'uppercase' as const,
        letterSpacing: 0.8,
      }}>
        {label}
      </div>
      <div style={{ fontSize: 10, color: colors.textTertiary }}>{sublabel}</div>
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
            <div style={{ fontSize: 13, fontWeight: 600, color: colors.textPrimary, marginBottom: 2 }}>
              Choose what to document
            </div>
            <div style={{ fontSize: 11, color: colors.textSecondary, lineHeight: 1.4 }}>
              A Figma spec page is generated for your selection with the sections you pick
            </div>
          </div>

          {sectionHeader('Core sections', 'Included by default')}
          {CORE_SECTIONS.map(renderCard)}

          {sectionHeader('Optional', 'Off by default')}
          {OPTIONAL_SECTIONS.map(renderCard)}

          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {/* Footer */}
      <div style={{ padding: '12px 16px 16px', flexShrink: 0, borderTop: `1px solid ${colors.border}` }}>
        {isMinting ? (
          <>
            <div style={{ height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden', marginBottom: 8 }}>
              <div style={{
                height: '100%',
                borderRadius: 2,
                backgroundColor: colors.borderHover,
                width: `${mintingPercent ?? 0}%`,
                transition: 'width 0.4s ease',
              }} />
            </div>
            <button
              onClick={onCancel}
              style={{
                width: '100%',
                height: 40,
                borderRadius: 6,
                border: `1px solid ${colors.border}`,
                background: '#f5f5f5',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '0 12px',
                gap: 8,
                boxSizing: 'border-box' as const,
              }}
            >
              <SpinnerRing />
              <span style={{ flex: 1, textAlign: 'left', fontSize: 12, color: colors.textSecondary }}>
                {mintingStep ? STEP_LABELS[mintingStep] : 'Generating…'}
              </span>
              <span style={{ fontSize: 11, color: colors.textTertiary, marginRight: 8 }}>
                {mintingPercent ?? 0}%
              </span>
              <span style={{
                fontSize: 11,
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
            <div style={{ textAlign: 'center', marginBottom: 8, fontSize: 11, color: colors.textSecondary }}>
              {selectionCount} item{selectionCount !== 1 ? 's' : ''} selected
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
