import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  IconChat,
  IconArena,
  IconRAG,
  IconCodeReview,
  IconCopywriter,
  IconSecurity,
  IconImageStudio,
  IconAds,
  IconResearch,
  IconModels,
  IconGrowth,
  IconDeck,
  IconBuilder,
  IconSpecGate,
  IconSettings,
  IconEclipseLogo,
} from './icons/EclipseIcons';
import { ModuleId } from '../types';

type Page = ModuleId | 'settings';

interface NavItem {
  id: Page;
  label: string;
  icon: React.ElementType;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'chat',          label: 'Чат',          icon: IconChat },
  { id: 'arena',         label: 'Арена',        icon: IconArena },
  { id: 'rag',           label: 'RAG',          icon: IconRAG },
  { id: 'project-memory', label: 'Память проектов', icon: IconRAG },
  { id: 'growth-os',     label: 'Growth OS',    icon: IconGrowth },
  { id: 'automation-audit', label: 'Automation Audit', icon: IconSpecGate },
  { id: 'editor-stylist', label: 'Редактор бренда', icon: IconCopywriter },
  { id: 'deck-studio',   label: 'Deck Studio',  icon: IconDeck },
  { id: 'ai-builder',     label: 'AI Builder',    icon: IconBuilder },
  { id: 'spec-gate',      label: 'Spec Gate',     icon: IconSpecGate },
  { id: 'research-room', label: 'Research Room', icon: IconResearch },
  { id: 'ads-audit',     label: 'Реклама',       icon: IconAds },
  { id: 'model-registry', label: 'Модели',       icon: IconModels },
  { id: 'code-review',   label: 'Code Review',  icon: IconCodeReview },
  { id: 'copywriter',    label: 'Копирайтер',   icon: IconCopywriter },
  { id: 'security-scan', label: 'Сканер',       icon: IconSecurity },
  { id: 'image-studio', label: 'Image Studio', icon: IconImageStudio },
];

interface SidebarProps {
  current: Page;
  onNavigate: (page: Page) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ current, onNavigate }) => {
  const [expanded, setExpanded] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900);
  const toggle = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    const narrow = window.matchMedia('(max-width: 899px)');
    const update = () => setExpanded(!narrow.matches);
    narrow.addEventListener('change', update);
    return () => narrow.removeEventListener('change', update);
  }, []);
  function navigate(id: SidebarProps['current']) {
    if (window.innerWidth < 900) setExpanded(false);
    onNavigate(id);
  }

  return (
    <aside
      onKeyDown={event => {
        if (event.key === 'Escape' && expanded) {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
      className={`
        eclipse-sidebar eclipse-sidebar-noise
        flex flex-col h-screen border-r border-hub-border
        transition-[width] duration-200 ease-soft shrink-0
        ${expanded ? 'w-64' : 'w-16'}
      `}
    >
      {/* Logo / Header */}
      <div className={`relative z-10 flex items-center border-b border-hub-border shrink-0 ${expanded ? 'gap-3 px-4 h-16' : 'flex-col justify-center gap-1 px-1 h-24'}`}>
        <div className="eclipse-icon-glow w-8 h-8 rounded-lg bg-hub-accent/20 flex items-center justify-center shrink-0">
          <IconEclipseLogo size={18} className="relative z-10 text-hub-accent" />
        </div>
        {expanded && (
          <span className="text-sm font-bold text-white whitespace-nowrap overflow-hidden text-glow">
            Eclipse AI Hub
          </span>
        )}
        <button
          ref={toggle}
          onClick={() => setExpanded(!expanded)}
          className={`${expanded ? 'ml-auto' : ''} p-1 rounded hover:bg-white/5 text-gray-400 hover:text-white transition-colors shrink-0`}
          title={expanded ? 'Свернуть' : 'Развернуть'}
          aria-label={expanded ? 'Свернуть меню' : 'Развернуть меню'}
          aria-expanded={expanded}
        >
          {expanded ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="relative z-10 flex-1 py-3 px-2 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = current === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`
                hub-nav-item w-full flex items-center gap-3 rounded-lg text-sm
                ${expanded ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center'}
                ${isActive
                  ? `bg-hub-accent/15 text-hub-accent-light ${expanded ? 'eclipse-active-indicator' : ''}`
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
                }
                ${!expanded ? 'eclipse-tooltip' : ''}
              `}
              data-tooltip={!expanded ? item.label : undefined}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={20} className="shrink-0" />
              {expanded && <span className="truncate">{item.label}</span>}
              {isActive && !expanded && (
                <span className="absolute left-0 w-0.5 h-6 bg-hub-accent rounded-r" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Settings (bottom) */}
      <div className="relative z-10 border-t border-hub-border px-2 py-3 shrink-0">
        <button
          onClick={() => navigate('settings')}
          className={`
            hub-nav-item w-full flex items-center gap-3 rounded-lg text-sm
            ${expanded ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center'}
            ${current === 'settings'
              ? `bg-hub-accent/15 text-hub-accent-light ${expanded ? 'eclipse-active-indicator' : ''}`
              : 'text-gray-400 hover:text-white hover:bg-white/5'
            }
            ${!expanded ? 'eclipse-tooltip' : ''}
          `}
          data-tooltip={!expanded ? 'Настройки' : undefined}
          aria-label="Настройки"
          aria-current={current === 'settings' ? 'page' : undefined}
        >
          <IconSettings size={20} className="shrink-0" />
          {expanded && <span>Настройки</span>}
        </button>
      </div>
    </aside>
  );
};
