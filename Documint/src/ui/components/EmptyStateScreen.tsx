import React from 'react';
import { Cursor } from 'phosphor-react';
import { colors } from '../styles';

const STEPS = ['Select a component or set', 'Choose the sections to include', 'Generate the spec page'];

// Spacing: 24 around the screen, 16 icon → title, 8 title → text, 24 text → steps.
export function EmptyStateScreen() {
  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'auto', padding: 24, background: colors.surface }}>
      {/* margin: auto centres, and still scrolls from the top if space runs out */}
      <div style={{ margin: 'auto', width: '100%', maxWidth: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div
          aria-hidden="true"
          style={{ width: 48, height: 48, borderRadius: '50%', background: colors.hoverBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Cursor size={24} color={colors.accent} weight="regular" />
        </div>

        <h1 style={{ margin: '16px 0 0', fontSize: 16, lineHeight: '24px', fontWeight: 600, color: colors.textPrimary }}>
          Select a component
        </h1>
        <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: '20px', color: colors.textSecondary }}>
          Documint turns it into a spec page: anatomy, properties, variants and accessibility.
        </p>

        <ol
          style={{
            alignSelf: 'stretch',
            margin: '24px 0 0',
            padding: '0 16px',
            listStyle: 'none',
            textAlign: 'left',
            background: colors.bg,
            border: `1px solid ${colors.border}`,
            borderRadius: 8,
          }}
        >
          {STEPS.map((step, i) => (
            <li
              key={step}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 0',
                fontSize: 12,
                lineHeight: '20px',
                color: colors.textPrimary,
                borderTop: i ? `1px solid ${colors.border}` : 'none',
              }}
            >
              <span
                style={{
                  width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
                  background: colors.hoverBg, color: colors.accentHover, fontSize: 11, fontWeight: 600,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
