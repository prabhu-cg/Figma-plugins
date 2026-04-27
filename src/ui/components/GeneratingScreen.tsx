import React from 'react';
import type { ProgressStep } from '@/types/messages';
import { ProgressBar } from './ProgressBar';
import { STEP_LABELS, screenStyle, stepLabelStyle, ghostButtonStyle, colors } from '../styles';

interface GeneratingScreenProps {
  step: ProgressStep;
  percent: number;
  onCancel: () => void;
}

export function GeneratingScreen({ step, percent, onCancel }: GeneratingScreenProps) {
  const [isHovering, setIsHovering] = React.useState(false);

  return (
    <div style={screenStyle}>
      <div style={stepLabelStyle}>{STEP_LABELS[step]}</div>

      <ProgressBar percent={percent} />

      <button
        onClick={onCancel}
        style={{
          ...ghostButtonStyle,
          ...(isHovering ? { borderColor: colors.textPrimary, color: colors.textPrimary } : {}),
          width: '100%',
          height: 36,
          marginTop: 8,
        }}
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
      >
        Cancel
      </button>
    </div>
  );
}
