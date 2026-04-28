import React from 'react';
import { FileText, FileHtml, BracketsCurly, FigmaLogo } from 'phosphor-react';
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
    description: 'Structured data format',
    icon: <BracketsCurly size={32} color={colors.textPrimary} weight="regular" />,
  },
  {
    key: 'exportMarkdown' as const,
    title: 'Markdown',
    description: 'Readable documentation',
    icon: <FileText size={32} color={colors.textPrimary} weight="regular" />,
  },
  {
    key: 'exportHtml' as const,
    title: 'HTML',
    description: 'Interactive web page',
    icon: <FileHtml size={32} color={colors.textPrimary} weight="regular" />,
  },
  {
    key: 'exportFigmaPage' as const,
    title: 'Figma Page',
    description: 'Create in Figma',
    icon: <FigmaLogo size={32} color={colors.textPrimary} weight="regular" />,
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
    <div style={{ ...screenStyle, flexDirection: 'column', justifyContent: 'space-between', padding: 12, gap: 8 }}>
      <div>
        <div style={{ ...chooseOptionLabelStyle, marginBottom: 10 }}>Select your format to export</div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {exportOptions.map((option) => {
            const isSelected = selectedKey === option.key;
            const isHovered = hoveredCard === option.key;

            return (
              <div
                key={option.key}
                onClick={() => handleOptionChange(option.key)}
                style={{
                  padding: '12px 10px',
                  borderRadius: 6,
                  border: `1px solid ${isSelected || isHovered ? colors.borderHover : colors.border}`,
                  background: isSelected || isHovered ? '#FFF9EB' : 'transparent',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  flexDirection: 'column' as const,
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 6,
                }}
                onMouseEnter={() => setHoveredCard(option.key)}
                onMouseLeave={() => setHoveredCard(null)}
              >
                <div
                  style={{
                    flexShrink: 0,
                    width: 36,
                    height: 36,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {option.icon}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: colors.textPrimary, lineHeight: 1.2 }}>
                    {option.title}
                  </div>
                  <div style={{ fontSize: 10, color: colors.textSecondary, lineHeight: 1.2, marginTop: 2 }}>
                    {option.description}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ textAlign: 'center', marginBottom: 10, fontSize: 11, color: colors.textSecondary }}>
          {selectionCount} frame{selectionCount !== 1 ? 's' : ''} selected
        </div>

        <button
          onClick={onGenerate}
          disabled={!canGenerate}
          style={{
            ...buttonStyle,
            ...(isHovering && canGenerate ? buttonHoverStyle : {}),
            ...(canGenerate ? {} : buttonDisabledStyle),
            width: '100%',
            height: 38,
            fontSize: 13,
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
