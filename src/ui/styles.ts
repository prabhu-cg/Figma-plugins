import type { ProgressStep } from '@/types/messages';

// Figma native design palette
export const colors = {
  bg: '#ffffff',
  surface: '#F8F8FA',
  border: '#E6E6E8',
  borderHover: '#C74504',
  accent: '#C74504',
  accentHover: '#A93A03',
  textPrimary: '#1e1e1e',
  textSecondary: '#5E5E63',
  textTertiary: '#757579',
  error: '#C72929',
  warning: '#ffa800',
  success: '#1bc47d',
  info: '#C74504',
  disabled: '#C4C4C8',
  hoverBg: '#FFF7EC',
  hoverBorder: '#C74504',
  badgeBg: '#FFF7EC',
  badgeBorder: '#C74504',
  badgeText: '#C74504',
};

export const STEP_LABELS: Record<ProgressStep, string> = {
  EXTRACTING_STYLES: 'Extracting styles…',
  EXTRACTING_VARIABLES: 'Extracting variables…',
  EXTRACTING_COMPONENTS: 'Extracting components…',
  BUILDING_SCHEMA: 'Building schema…',
  RENDERING_FIGMA_PAGE: 'Rendering Figma page…',
  EXPORTING_FILES: 'Exporting files…',
};

export const baseFont = {
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontSize: 12,
};

export const containerStyle = {
  width: '100%',
  height: '100%',
  display: 'flex' as const,
  flexDirection: 'column' as const,
  background: colors.surface,
  color: colors.textPrimary,
  ...baseFont,
  boxSizing: 'border-box' as const,
  overflow: 'hidden' as const,
};

export const headerStyle = {
  padding: '16px',
  display: 'flex' as const,
  justifyContent: 'space-between' as const,
  alignItems: 'flex-start' as const,
  gap: 12,
  borderBottom: `1px solid ${colors.border}`,
  flexShrink: 0,
  background: colors.bg,
};

export const headerTitleStyle = {
  fontSize: 17,
  color: colors.textPrimary,
  fontWeight: 700,
  letterSpacing: 0,
};

export const headerIntroStyle = {
  fontSize: 12,
  color: colors.textSecondary,
  fontWeight: 400,
  marginTop: 4,
  lineHeight: 1.4,
};

export const chooseOptionLabelStyle = {
  fontSize: 14,
  color: colors.textPrimary,
  fontWeight: 600,
  marginBottom: 8,
};

export const chooseOptionDescStyle = {
  fontSize: 12,
  color: colors.textSecondary,
  marginBottom: 12,
};

export const selectedBadgeStyle = {
  display: 'inline-flex' as const,
  alignItems: 'center' as const,
  gap: 6,
  padding: '6px 10px',
  borderRadius: 4,
  border: `1px solid ${colors.badgeBorder}`,
  background: colors.badgeBg,
  fontSize: 11,
  fontWeight: 500,
  color: colors.badgeText,
};

export const badgeStyle = {
  padding: '6px 10px',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 500,
  background: colors.badgeBg,
  color: colors.badgeText,
  border: `1px solid ${colors.badgeBorder}`,
  whiteSpace: 'nowrap' as const,
};

export const badgeDisabledStyle = {
  ...badgeStyle,
  background: colors.border,
  color: colors.textTertiary,
  borderColor: colors.border,
};

export const screenStyle = {
  flex: 1,
  display: 'flex' as const,
  flexDirection: 'column' as const,
  overflow: 'auto' as const,
  padding: 16,
  gap: 12,
  background: colors.surface,
};

export const buttonStyle = {
  padding: '10px 16px',
  borderRadius: 6,
  border: 'none',
  background: '#C74504',
  color: '#ffffff',
  ...baseFont,
  fontWeight: 500,
  fontSize: 13,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease-out, border-color 0.15s ease-out',
};

export const buttonHoverStyle = {
  ...buttonStyle,
  background: '#A93A03',
  color: '#ffffff',
};

export const buttonDisabledStyle = {
  ...buttonStyle,
  background: colors.border,
  color: colors.textTertiary,
  cursor: 'not-allowed',
};

export const ghostButtonStyle = {
  padding: '10px 16px',
  borderRadius: 6,
  border: `1px solid ${colors.border}`,
  background: colors.bg,
  color: colors.textPrimary,
  ...baseFont,
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease-out, border-color 0.15s ease-out',
};

export const sectionLabelStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  fontWeight: 600,
  textTransform: 'uppercase' as const,
  letterSpacing: 0.5,
  marginTop: 0,
  marginBottom: 4,
};

export const exportCardStyle = {
  padding: 14,
  borderRadius: 8,
  border: `2px solid ${colors.border}`,
  background: colors.bg,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease-out, border-color 0.15s ease-out',
  display: 'flex' as const,
  gap: 12,
  alignItems: 'flex-start' as const,
};

export const exportCardHoverStyle = {
  border: `2px solid ${colors.borderHover}`,
  background: colors.hoverBg,
};

export const checkboxInputStyle = {
  accentColor: colors.accent,
  flexShrink: 0,
  marginTop: 2,
  cursor: 'pointer',
};

export const exportCardContentStyle = {
  flex: 1,
  display: 'flex' as const,
  flexDirection: 'column' as const,
  gap: 4,
};

export const exportCardTitleStyle = {
  fontSize: 12,
  fontWeight: 500,
  color: colors.textPrimary,
};

export const exportCardDescriptionStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  lineHeight: 1.4,
};

export const progressBarContainerStyle = {
  width: '100%',
  height: 8,
  background: colors.border,
  borderRadius: 4,
  overflow: 'hidden' as const,
};

export const progressBarFillStyle = (percent: number) => ({
  width: '100%',
  height: '100%',
  background: colors.accent,
  transformOrigin: 'left center',
  transform: `scaleX(${percent / 100})`,
  transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
});

export const progressTextStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  textAlign: 'right' as const,
  marginTop: 4,
};

export const stepLabelStyle = {
  fontSize: 13,
  color: colors.textPrimary,
  textAlign: 'center' as const,
  fontWeight: 500,
  marginBottom: 12,
};

export const tabBarStyle = {
  display: 'flex' as const,
  borderBottom: `1px solid ${colors.border}`,
  gap: 0,
  flexShrink: 0,
  background: colors.bg,
};

export const tabButtonStyle = {
  flex: 1,
  padding: '12px 16px',
  background: 'transparent',
  border: 'none',
  color: colors.textSecondary,
  ...baseFont,
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
  borderBottom: `2px solid transparent`,
  transition: 'background-color 0.15s ease-out, border-color 0.15s ease-out',
};

export const tabButtonActiveStyle = {
  ...tabButtonStyle,
  color: colors.accent,
  borderBottomColor: colors.accent,
};

export const tabContentStyle = {
  flex: 1,
  overflowY: 'auto' as const,
  padding: '16px',
  background: colors.surface,
};

export const statGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gap: 12,
};

export const statCellStyle = {
  padding: 12,
  background: colors.bg,
  border: `1px solid ${colors.border}`,
  borderRadius: 6,
  textAlign: 'center' as const,
};

export const statLabelStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  textTransform: 'uppercase' as const,
  letterSpacing: 0.5,
  marginBottom: 4,
  fontWeight: 500,
};

export const statValueStyle = {
  fontSize: 24,
  fontWeight: 700,
  color: colors.accent,
};

export const warningRowStyle = {
  display: 'flex' as const,
  gap: 8,
  padding: '10px 0',
  borderBottom: `1px solid ${colors.border}`,
  fontSize: 11,
};

export const warningIconStyle = {
  flexShrink: 0,
  width: 6,
  height: 6,
  borderRadius: '50%',
  marginTop: 3,
};

export const warningContentStyle = {
  flex: 1,
  display: 'flex' as const,
  flexDirection: 'column' as const,
  gap: 2,
};

export const warningMessageStyle = {
  color: colors.textPrimary,
  lineHeight: 1.4,
};

export const warningSuggestionStyle = {
  color: colors.textSecondary,
  fontSize: 10,
  lineHeight: 1.3,
  fontStyle: 'italic' as const,
};

export const scoreRingStyle = {
  width: 100,
  height: 100,
  borderRadius: '50%',
  display: 'flex' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  margin: '16px auto',
  border: '3px solid',
  background: colors.bg,
};

export const scoreValueStyle = {
  fontSize: 28,
  fontWeight: 700,
  color: colors.textPrimary,
};

export const subScoreRowStyle = {
  padding: '8px 0',
};

export const subScoreLabelStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  marginBottom: 4,
};

export const subScoreBarStyle = {
  height: 4,
  background: colors.surface,
  borderRadius: 2,
  overflow: 'hidden' as const,
};

export const subScoreBarFillStyle = (percent: number) => ({
  width: `${percent}%`,
  height: '100%',
  background: colors.accent,
});

export const exportRowStyle = {
  display: 'flex' as const,
  justifyContent: 'space-between' as const,
  alignItems: 'center' as const,
  padding: '12px',
  background: colors.bg,
  borderRadius: 6,
  border: `1px solid ${colors.border}`,
  marginBottom: 8,
};
export const exportRowLastStyle = {
  ...exportRowStyle,
  marginBottom: 0,
};

export const exportLabelStyle = {
  fontSize: 12,
  color: colors.textPrimary,
  fontWeight: 500,
};

export const centerColumnStyle = {
  display: 'flex' as const,
  flexDirection: 'column' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  flex: 1,
  gap: 16,
};

export const errorCircleStyle = {
  width: 56,
  height: 56,
  borderRadius: '50%',
  background: `${colors.error}15`,
  border: `2px solid ${colors.error}`,
  display: 'flex' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  fontSize: 28,
  color: colors.error,
};

export const errorMessageStyle = {
  fontSize: 12,
  color: colors.textPrimary,
  textAlign: 'center' as const,
  maxWidth: 280,
  lineHeight: 1.4,
};

export const toggleSwitchStyle = (isEnabled: boolean) => ({
  position: 'relative' as const,
  display: 'inline-flex' as const,
  width: 40,
  height: 24,
  background: isEnabled ? colors.accent : colors.border,
  border: 'none',
  borderRadius: 12,
  padding: 2,
  cursor: 'pointer',
  transition: 'background 0.2s ease',
  flexShrink: 0,
});

export const toggleSwitchThumbStyle = (isEnabled: boolean) => ({
  position: 'absolute' as const,
  top: 2,
  left: isEnabled ? 'calc(100% - 22px)' : 2,
  width: 20,
  height: 20,
  background: '#ffffff',
  borderRadius: '50%',
  transition: 'left 0.2s ease',
  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
});

// Add global keyframe animation for spinner
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    .dm-option { cursor: pointer; transition: background-color 0.15s ease-out, border-color 0.15s ease-out; }
    .dm-option:hover { background: #FFF7EC; }
    .dm-option:has(input:checked) { border-color: #C74504; background: #FFF7EC; }
    .dm-option:has(input:focus-visible), button:focus-visible { outline: 2px solid #C74504; outline-offset: 2px; }
    .dm-option input { position: absolute; opacity: 0; pointer-events: none; }
    .dm-option .dm-check { transition: background-color 0.15s ease-out, border-color 0.15s ease-out; }
    .dm-option input:checked + .dm-check { background: #C74504; border-color: #C74504; }
    ::selection { background: #FFE3CC; }
    @media (prefers-reduced-motion: reduce) { * { animation-duration: 1ms !important; transition-duration: 1ms !important; } }
    @keyframes spin {
      from {
        transform: rotate(0deg);
      }
      to {
        transform: rotate(360deg);
      }
    }
  `;
  document.head.appendChild(style);
}
