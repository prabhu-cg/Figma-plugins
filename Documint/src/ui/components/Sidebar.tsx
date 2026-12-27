import React from 'react';
import { Books, Code, Eye, GearSix } from 'phosphor-react';
import { PRESETS, type PresetId } from '../presets';
import { colors } from '../styles';

declare const __VERSION__: string; // set from package.json by webpack

const ICONS: Record<PresetId, typeof Eye> = { overview: Eye, handoff: Code, full: Books };

/** A spec page: few, bold shapes so it stays clear at 36px. */
function Logo() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="36" height="36" rx="9" fill={colors.accent} />
      <path d="M10 10a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V10Z" fill="white" />
      <path d="M20 8l6 6h-4.5a1.5 1.5 0 0 1-1.5-1.5V8Z" fill="#FFC9A8" />
      <path d="M14 18.5h8M14 23h5" stroke={colors.accent} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

interface SidebarProps {
  tab: PresetId;
  isSettings: boolean;
  disabled: boolean;
  onTabChange: (tab: PresetId) => void;
  onSettings: () => void;
}

export function Sidebar({ tab, isSettings, disabled, onTabChange, onSettings }: SidebarProps) {
  // Vertical tabs: arrows move the selection, as in any native tab list.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (PRESETS.findIndex((p) => p.id === tab) + step + PRESETS.length) % PRESETS.length;
    onTabChange(PRESETS[i].id);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };

  return (
    <nav className="dm-rail">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 4px 16px' }}>
        <Logo />
        <div>
          <div style={{ fontSize: 15, lineHeight: '18px', fontWeight: 700, color: colors.textPrimary }}>
            Docu<span style={{ color: colors.accent }}>mint</span>
          </div>
          <div style={{ fontSize: 11, lineHeight: '14px', color: colors.textSecondary }}>Component specs</div>
        </div>
      </div>

      <div role="tablist" aria-label="Type of spec" aria-orientation="vertical" className="dm-tabs" onKeyDown={onKeyDown}>
        {PRESETS.map((p) => {
          const selected = !isSettings && p.id === tab;
          const Icon = ICONS[p.id];
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              id={`tab-${p.id}`}
              className="dm-nav"
              aria-selected={selected}
              aria-controls="spec-panel"
              tabIndex={p.id === tab ? 0 : -1}
              disabled={disabled}
              onClick={() => onTabChange(p.id)}
            >
              <Icon size={16} weight={selected ? 'fill' : 'regular'} />
              {p.label}
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 'auto' }}>
        <button type="button" className="dm-nav" aria-current={isSettings ? 'page' : undefined} disabled={disabled} onClick={onSettings}>
          <GearSix size={16} weight={isSettings ? 'fill' : 'regular'} />
          Settings
        </button>
        <div style={{ padding: '6px 10px 0', fontSize: 11, color: colors.textTertiary }}>Version {__VERSION__}</div>
      </div>
    </nav>
  );
}
