import React from 'react';
import type { GenerationOptions } from '@/types/messages';
import {
  screenStyle,
  chooseOptionLabelStyle,
  chooseOptionDescStyle,
  exportCardStyle,
  exportCardHoverStyle,
  exportCardContentStyle,
  exportCardTitleStyle,
  exportCardDescriptionStyle,
  buttonStyle,
  buttonHoverStyle,
  buttonDisabledStyle,
  selectedBadgeStyle,
  colors,
} from '../styles';

interface IdleScreenProps {
  selectionCount: number;
  options: GenerationOptions;
  onOptionsChange: (options: GenerationOptions) => void;
  onGenerate: () => void;
}

const exportOptions = [
  {
    key: 'exportJson' as const,
    title: 'JSON',
    description: 'Export design system as structured JSON data for programmatic access',
    icon: '{}',
  },
  {
    key: 'exportMarkdown' as const,
    title: 'Markdown',
    description: 'Export design system as readable Markdown documentation',
    icon: '📝',
  },
  {
    key: 'exportHtml' as const,
    title: 'HTML',
    description: 'Export design system as interactive HTML page',
    icon: '🌐',
  },
  {
    key: 'exportFigmaPage' as const,
    title: 'Figma Page',
    description: 'Create a new Figma page with design system documentation',
    icon: '✦',
  },
];

export function IdleScreen({ selectionCount, options, onOptionsChange, onGenerate }: IdleScreenProps) {
  const [hoveredCard, setHoveredCard] = React.useState<string | null>(null);
  const [isHovering, setIsHovering] = React.useState(false);

  const handleOptionChange = (key: keyof GenerationOptions) => {
    onOptionsChange({
      ...options,
      [key]: !options[key],
    });
  };

  const canGenerate = selectionCount > 0;
  const selectedCount = Object.values(options).filter(Boolean).length;

  return (
    <div style={screenStyle}>
      <div style={chooseOptionLabelStyle}>Choose your option</div>
      <div style={chooseOptionDescStyle}>Select which formats to export</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {exportOptions.map((option) => (
          <div
            key={option.key}
            onClick={() => handleOptionChange(option.key)}
            style={{
              ...(hoveredCard === option.key ? { ...exportCardStyle, ...exportCardHoverStyle } : exportCardStyle),
              cursor: 'pointer',
            }}
            onMouseEnter={() => setHoveredCard(option.key)}
            onMouseLeave={() => setHoveredCard(null)}
          >
            <div
              style={{
                fontSize: 24,
                flexShrink: 0,
                width: 40,
                height: 40,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: hoveredCard === option.key ? colors.hoverBg : colors.bg,
                borderRadius: 6,
                transition: 'all 0.2s ease',
              }}
            >
              {option.icon}
            </div>
            <div style={exportCardContentStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={exportCardTitleStyle}>{option.title}</div>
                {options[option.key] && (
                  <div style={selectedBadgeStyle}>
                    ✓
                  </div>
                )}
              </div>
              <div style={exportCardDescriptionStyle}>{option.description}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 4 }}>
        {selectedCount > 0 && (
          <div style={{ fontSize: 12, color: colors.textTertiary, marginBottom: 8 }}>
            {selectedCount} format{selectedCount !== 1 ? 's' : ''} selected
          </div>
        )}
      </div>

      <button
        onClick={onGenerate}
        disabled={!canGenerate}
        style={{
          ...buttonStyle,
          ...(isHovering && canGenerate ? buttonHoverStyle : {}),
          ...(canGenerate ? {} : buttonDisabledStyle),
          marginTop: 8,
          width: '100%',
          height: 40,
        }}
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
      >
        Generate Docs
      </button>
    </div>
  );
}
