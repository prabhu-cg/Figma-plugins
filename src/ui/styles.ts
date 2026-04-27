import type { ProgressStep } from '@/types/messages';

export const colors = {
  bg: '#1e1e1e',
  surface: '#2c2c2c',
  border: '#3d3d3d',
  accent: '#18a0fb',
  accentHover: '#0d8ee8',
  textPrimary: '#ffffff',
  textSecondary: '#a0a0a0',
  error: '#f24822',
  warning: '#ffa800',
  success: '#1bc47d',
  info: '#18a0fb',
  disabled: '#484848',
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
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontSize: 12,
};

export const containerStyle = {
  width: '100%',
  height: '100%',
  display: 'flex' as const,
  flexDirection: 'column' as const,
  background: colors.bg,
  color: colors.textPrimary,
  ...baseFont,
  boxSizing: 'border-box' as const,
  overflow: 'hidden' as const,
};

export const headerStyle = {
  height: 40,
  padding: '8px 12px',
  display: 'flex' as const,
  justifyContent: 'space-between' as const,
  alignItems: 'center' as const,
  borderBottom: `1px solid ${colors.border}`,
  flexShrink: 0,
};

export const headerTitleStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  fontWeight: 600,
  letterSpacing: 0.5,
};

export const badgeStyle = {
  padding: '4px 8px',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 500,
  background: colors.surface,
  color: colors.textPrimary,
};

export const badgeDisabledStyle = {
  ...badgeStyle,
  background: colors.disabled,
  color: colors.textSecondary,
};

export const screenStyle = {
  flex: 1,
  display: 'flex' as const,
  flexDirection: 'column' as const,
  overflow: 'auto' as const,
  padding: 16,
  gap: 12,
};

export const buttonStyle = {
  padding: '8px 12px',
  borderRadius: 4,
  border: 'none',
  background: colors.accent,
  color: colors.textPrimary,
  ...baseFont,
  fontWeight: 500,
  cursor: 'pointer',
  transition: 'background 0.2s ease',
};

export const buttonHoverStyle = {
  ...buttonStyle,
  background: colors.accentHover,
};

export const buttonDisabledStyle = {
  ...buttonStyle,
  background: colors.disabled,
  opacity: 0.4,
  cursor: 'not-allowed',
};

export const ghostButtonStyle = {
  padding: '8px 12px',
  borderRadius: 4,
  border: `1px solid ${colors.border}`,
  background: 'transparent',
  color: colors.textSecondary,
  ...baseFont,
  fontWeight: 500,
  cursor: 'pointer',
  transition: 'all 0.2s ease',
};

export const sectionLabelStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  fontWeight: 600,
  textTransform: 'uppercase' as const,
  letterSpacing: 0.5,
  marginTop: 8,
};

export const checkboxRowStyle = {
  display: 'flex' as const,
  alignItems: 'center' as const,
  gap: 8,
  padding: '8px 0',
  cursor: 'pointer',
};

export const checkboxInputStyle = {
  accentColor: colors.accent,
};

export const checkboxLabelStyle = {
  fontSize: 12,
  color: colors.textPrimary,
  flex: 1,
  cursor: 'pointer',
};

export const progressBarContainerStyle = {
  width: '100%',
  height: 8,
  background: colors.surface,
  borderRadius: 4,
  overflow: 'hidden' as const,
};

export const progressBarFillStyle = (percent: number) => ({
  width: `${percent}%`,
  height: '100%',
  background: colors.accent,
  transition: 'width 0.4s ease',
});

export const progressTextStyle = {
  fontSize: 11,
  color: colors.textSecondary,
  textAlign: 'right' as const,
};

export const stepLabelStyle = {
  fontSize: 12,
  color: colors.textPrimary,
  textAlign: 'center' as const,
  fontWeight: 500,
};

export const tabBarStyle = {
  display: 'flex' as const,
  borderBottom: `1px solid ${colors.border}`,
  gap: 0,
  flexShrink: 0,
};

export const tabButtonStyle = {
  flex: 1,
  padding: '8px 12px',
  background: 'transparent',
  border: 'none',
  color: colors.textSecondary,
  ...baseFont,
  fontWeight: 500,
  cursor: 'pointer',
  borderBottom: `2px solid transparent`,
  transition: 'all 0.2s ease',
};

export const tabButtonActiveStyle = {
  ...tabButtonStyle,
  color: colors.textPrimary,
  borderBottomColor: colors.accent,
};

export const tabContentStyle = {
  flex: 1,
  overflowY: 'auto' as const,
  padding: '12px 0',
};

export const statGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gap: 12,
};

export const statCellStyle = {
  padding: 12,
  background: colors.surface,
  borderRadius: 4,
  textAlign: 'center' as const,
};

export const statLabelStyle = {
  fontSize: 10,
  color: colors.textSecondary,
  textTransform: 'uppercase' as const,
  letterSpacing: 0.5,
  marginBottom: 4,
};

export const statValueStyle = {
  fontSize: 20,
  fontWeight: 700,
  color: colors.textPrimary,
};

export const warningRowStyle = {
  display: 'flex' as const,
  gap: 8,
  padding: '8px 0',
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
  width: 80,
  height: 80,
  borderRadius: '50%',
  display: 'flex' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  margin: '0 auto',
  border: '3px solid',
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
  padding: '8px 0',
  borderBottom: `1px solid ${colors.border}`,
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
  width: 40,
  height: 40,
  borderRadius: '50%',
  background: `${colors.error}33`,
  border: `2px solid ${colors.error}`,
  display: 'flex' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  fontSize: 24,
  color: colors.error,
};

export const errorMessageStyle = {
  fontSize: 12,
  color: colors.textPrimary,
  textAlign: 'center' as const,
  maxWidth: 280,
  lineHeight: 1.4,
};
