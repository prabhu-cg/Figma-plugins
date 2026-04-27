import React from 'react';
import type { GenerationOptions } from '@/types/messages';
import {
  screenStyle,
  sectionLabelStyle,
  checkboxRowStyle,
  checkboxInputStyle,
  checkboxLabelStyle,
  buttonStyle,
  buttonHoverStyle,
  buttonDisabledStyle,
  colors,
} from '../styles';

interface IdleScreenProps {
  selectionCount: number;
  options: GenerationOptions;
  onOptionsChange: (options: GenerationOptions) => void;
  onGenerate: () => void;
}

export function IdleScreen({ selectionCount, options, onOptionsChange, onGenerate }: IdleScreenProps) {
  const handleOptionChange = (key: keyof GenerationOptions) => {
    onOptionsChange({
      ...options,
      [key]: !options[key],
    });
  };

  const canGenerate = selectionCount > 0;
  const [isHovering, setIsHovering] = React.useState(false);

  return (
    <div style={screenStyle}>
      <div style={sectionLabelStyle}>Export options</div>

      <div style={checkboxRowStyle}>
        <input
          type="checkbox"
          id="opt-json"
          checked={options.exportJson}
          onChange={() => handleOptionChange('exportJson')}
          style={checkboxInputStyle}
        />
        <label htmlFor="opt-json" style={checkboxLabelStyle}>
          JSON
        </label>
      </div>

      <div style={checkboxRowStyle}>
        <input
          type="checkbox"
          id="opt-markdown"
          checked={options.exportMarkdown}
          onChange={() => handleOptionChange('exportMarkdown')}
          style={checkboxInputStyle}
        />
        <label htmlFor="opt-markdown" style={checkboxLabelStyle}>
          Markdown
        </label>
      </div>

      <div style={checkboxRowStyle}>
        <input
          type="checkbox"
          id="opt-html"
          checked={options.exportHtml}
          onChange={() => handleOptionChange('exportHtml')}
          style={checkboxInputStyle}
        />
        <label htmlFor="opt-html" style={checkboxLabelStyle}>
          HTML
        </label>
      </div>

      <div style={checkboxRowStyle}>
        <input
          type="checkbox"
          id="opt-figma"
          checked={options.exportFigmaPage}
          onChange={() => handleOptionChange('exportFigmaPage')}
          style={checkboxInputStyle}
        />
        <label htmlFor="opt-figma" style={checkboxLabelStyle}>
          Figma Page
        </label>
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
          height: 36,
        }}
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
      >
        Generate Docs
      </button>
    </div>
  );
}
