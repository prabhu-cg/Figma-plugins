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
    icon: '📋',
  },
  {
    key: 'exportHtml' as const,
    title: 'HTML',
    description: 'Export design system as interactive HTML page',
    icon: '⌘',
  },
  {
    key: 'exportFigmaPage' as const,
    title: 'Figma Page',
    description: 'Create a new Figma page with design system documentation',
    icon: '◼',
  },
];

export function IdleScreen({ selectionCount, options, onOptionsChange, onGenerate }: IdleScreenProps) {
  const [hoveredCard, setHoveredCard] = React.useState<string | null>(null);
  const [isHovering, setIsHovering] = React.useState(false);

  const selectedKey = Object.entries(options).find(([_, value]) => value)?.[0] as keyof GenerationOptions | undefined;

  const handleOptionChange = (key: keyof GenerationOptions) => {
    onOptionsChange({
      exportJson: false,
      exportMarkdown: false,
      exportHtml: false,
      exportFigmaPage: false,
      [key]: true,
    });
  };

  const canGenerate = selectionCount > 0 && selectedKey;

  return (
    <div style={{ ...screenStyle, flexDirection: 'column', justifyContent: 'space-between' }}>
      <div>
        <div style={chooseOptionLabelStyle}>Select your format to export</div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
          {exportOptions.map((option) => {
            const isSelected = selectedKey === option.key;
            const isHovered = hoveredCard === option.key;

            return (
              <div
                key={option.key}
                onClick={() => handleOptionChange(option.key)}
                style={{
                  padding: 16,
                  borderRadius: 8,
                  border: `2px solid ${isSelected ? colors.borderHover : isHovered ? colors.borderHover : colors.border}`,
                  background: 'transparent',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  flexDirection: 'column' as const,
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 8,
                }}
                onMouseEnter={() => setHoveredCard(option.key)}
                onMouseLeave={() => setHoveredCard(null)}
              >
                <div
                  style={{
                    fontSize: 36,
                    flexShrink: 0,
                    width: 56,
                    height: 56,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: colors.textPrimary,
                  }}
                >
                  {option.icon}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: colors.textPrimary }}>
                    {option.title}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ textAlign: 'center', marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: colors.textSecondary }}>
            {selectionCount} frame{selectionCount !== 1 ? 's' : ''} selected
          </div>
        </div>

        <button
          onClick={onGenerate}
          disabled={!canGenerate}
          style={{
            ...buttonStyle,
            ...(isHovering && canGenerate ? buttonHoverStyle : {}),
            ...(canGenerate ? {} : buttonDisabledStyle),
            width: '100%',
            height: 40,
          }}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => setIsHovering(false)}
        >
          Generate Docs
        </button>
      </div>
    </div>
  );
}
