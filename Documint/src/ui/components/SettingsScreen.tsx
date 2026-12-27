import React from 'react';
import { Desktop, Moon, Sun } from 'phosphor-react';
import type { GenerationOptions, ThemeMode } from '@/types/messages';
import { colors } from '../styles';

declare const __VERSION__: string;

const OUTPUT: Array<{ key: 'themeFromDesignSystem' | 'exportDataJson'; title: string; description: string }> = [
  { key: 'themeFromDesignSystem', title: 'Use my brand color', description: 'Instead of Documint orange, when the file has one.' },
  { key: 'exportDataJson', title: 'Download JSON', description: 'Also save the documentation as a data file.' },
];

const THEMES: Array<{ mode: ThemeMode; label: string; Icon: typeof Sun }> = [
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
  { mode: 'system', label: 'System', Icon: Desktop },
];

const cardStyle = { marginTop: 12, padding: 16, border: `1px solid ${colors.border}`, borderRadius: 8 };
const headingStyle = { margin: 0, fontSize: 12, fontWeight: 600, color: colors.textSecondary };

interface SettingsScreenProps {
  options: GenerationOptions;
  onOptionsChange: (options: GenerationOptions) => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
}

export function SettingsScreen({ options, onOptionsChange, theme, onThemeChange }: SettingsScreenProps) {
  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
      <h1 style={{ margin: 0, fontSize: 16, lineHeight: '24px', fontWeight: 600 }}>Settings</h1>
      <p style={{ margin: '4px 0 8px', fontSize: 12, color: colors.textSecondary }}>Apply to every type of spec.</p>

      <section style={cardStyle}>
        <h2 style={headingStyle}>Output</h2>
        {OUTPUT.map((o) => (
          <label key={o.key} className="dm-row" style={{ alignItems: 'flex-start', margin: '8px -8px 0' }}>
            <input type="checkbox" role="switch" checked={!!options[o.key]} onChange={() => onOptionsChange({ ...options, [o.key]: !options[o.key] })} />
            <span className="dm-switch" aria-hidden="true" />
            <span>
              <span style={{ display: 'block', fontWeight: 600, lineHeight: '16px' }}>{o.title}</span>
              <span style={{ display: 'block', marginTop: 2, color: colors.textSecondary, lineHeight: 1.4 }}>{o.description}</span>
            </span>
          </label>
        ))}
      </section>

      <section style={cardStyle}>
        <h2 style={headingStyle}>Appearance</h2>
        <div role="radiogroup" aria-label="Appearance" className="dm-segments">
          {THEMES.map(({ mode, label, Icon }) => (
            <label key={mode}>
              <input type="radio" name="theme" checked={theme === mode} onChange={() => onThemeChange(mode)} />
              <Icon size={14} />
              {label}
            </label>
          ))}
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 11, color: colors.textSecondary }}>System matches Figma’s theme.</p>
      </section>

      <section style={cardStyle}>
        <h2 style={headingStyle}>About Documint</h2>
        <p style={{ margin: '8px 0 0', fontSize: 12, lineHeight: 1.5 }}>
          Draws a spec page for the component you select. It runs inside Figma and sends nothing over the network.
        </p>
        <p style={{ margin: '8px 0 0', fontSize: 12, color: colors.textSecondary }}>Version {__VERSION__}</p>
      </section>
    </div>
  );
}
