import React from 'react';
import { Cursor } from 'phosphor-react';
import { colors } from '../styles';

export function EmptyStateScreen() {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}
    >
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          overflow: 'auto',
          background: colors.surface,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: colors.hoverBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 8,
            }}
          >
            <Cursor size={28} color={colors.accent} weight="regular" />
          </div>

          <div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: colors.textPrimary,
                marginBottom: 8,
              }}
            >
              Select a component
            </div>
            <div
              style={{
                fontSize: 13,
                color: colors.textSecondary,
                lineHeight: 1.5,
                maxWidth: 280,
              }}
            >
              Documint turns it into a spec page: anatomy, properties, variants and accessibility.
            </div>
          </div>

          <ol
            style={{
              margin: '8px 0 0',
              padding: 0,
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              textAlign: 'left',
              fontSize: 12,
              color: colors.textSecondary,
              lineHeight: 1.4,
            }}
          >
            {['Select a component or component set', 'Choose the sections to include', 'Generate the spec page'].map((t, i) => (
              <li key={t} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <span style={{
                  width: 20, height: 20, borderRadius: '50%', background: colors.hoverBg,
                  color: colors.accent, fontSize: 11, fontWeight: 600,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}>{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
