import React from 'react';
import type { GenerationOptions } from '@/types/messages';
import {
  screenStyle,
  sectionLabelStyle,
  exportCardStyle,
  exportCardHoverStyle,
  checkboxInputStyle,
  exportCardContentStyle,
  exportCardTitleStyle,
  exportCardDescriptionStyle,
  buttonStyle,
  buttonHoverStyle,
  buttonDisabledStyle,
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
  },
  {
    key: 'exportMarkdown' as const,
    title: 'Markdown',
    description: 'Export design system as readable Markdown documentation',
  },
  {
    key: 'exportHtml' as const,
    title: 'HTML',
    description: 'Export design system as interactive HTML page',
  },
  {
    key: 'exportFigmaPage' as const,
    title: 'Figma Page',
    description: 'Create a new Figma page with design system documentation',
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

  return (
    <div style={screenStyle}>
      <div style={sectionLabelStyle}>EXPORT OPTIONS</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {exportOptions.map((option) => (
          <label
            key={option.key}
            style={{
              ...(hoveredCard === option.key ? exportCardHoverStyle : exportCardStyle),
              cursor: 'pointer',
            }}
            onMouseEnter={() => setHoveredCard(option.key)}
            onMouseLeave={() => setHoveredCard(null)}
          >
            <input
              type="checkbox"
              checked={options[option.key]}
              onChange={() => handleOptionChange(option.key)}
              style={checkboxInputStyle}
            />
            <div style={exportCardContentStyle}>
              <div style={exportCardTitleStyle}>{option.title}</div>
              <div style={exportCardDescriptionStyle}>{option.description}</div>
            </div>
          </label>
        ))}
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
