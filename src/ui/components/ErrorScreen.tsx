import React from 'react';
import {
  centerColumnStyle,
  errorCircleStyle,
  errorMessageStyle,
  buttonStyle,
  buttonHoverStyle,
} from '../styles';

interface ErrorScreenProps {
  message: string;
  onRetry: () => void;
}

export function ErrorScreen({ message, onRetry }: ErrorScreenProps) {
  const [isHovering, setIsHovering] = React.useState(false);

  return (
    <div style={{ ...centerColumnStyle, gap: 20 }}>
      <div style={errorCircleStyle}>✕</div>
      <div style={errorMessageStyle}>{message}</div>
      <button
        onClick={onRetry}
        style={{
          ...buttonStyle,
          ...(isHovering ? buttonHoverStyle : {}),
          width: 160,
          height: 40,
        }}
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
      >
        Try Again
      </button>
    </div>
  );
}
