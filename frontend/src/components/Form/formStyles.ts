export const SECTION_CARD_CLASS =
  'bg-surface-card dark:bg-gray-900 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] border border-border-subtle dark:border-gray-800 overflow-hidden transition-colors duration-[var(--duration-fast)]';

export const SECTION_HEADER_CLASS =
  'w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-ink-primary dark:text-gray-100 hover:bg-surface-subtle/70 dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)] cursor-pointer text-left';

export const SECTION_BODY_CLASS =
  'anim-section-enter px-5 py-4 border-t border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900';

export const ITEM_CARD_CLASS =
  'relative p-4 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-850/70 transition-colors duration-[var(--duration-fast)]';

export const LABEL_CLASS =
  'block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5';

export const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

export const INPUT_ERROR_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-status-danger/60 dark:border-rose-500/60 rounded-[var(--radius-control)] focus:outline-none focus:border-status-danger focus:ring-2 focus:ring-status-danger/20 transition-colors duration-[var(--duration-fast)]';

export const TEXTAREA_CLASS =
  'w-full px-3 py-2.5 text-sm leading-relaxed bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

export const PREVIEW_BOX_CLASS =
  'anim-section-enter w-full px-3.5 py-3 bg-surface-subtle/50 dark:bg-gray-950 text-ink-primary dark:text-gray-200 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] text-sm leading-relaxed';

export const SEGMENTED_GROUP_CLASS =
  'inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80';

export const getSegmentedBtnClass = (isActive: boolean) =>
  `btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
    isActive
      ? 'bg-surface-card dark:bg-gray-900 text-accent shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
      : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100'
  }`;

export const AI_SECONDARY_BTN_CLASS =
  'btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium text-accent bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 border border-accent-border dark:border-indigo-800/80 w-max cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const ADD_ITEM_BTN_CLASS =
  'btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold text-accent hover:text-accent-hover bg-accent-subtle/70 hover:bg-accent-subtle dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 border border-accent-border/70 dark:border-indigo-900/70 cursor-pointer';

export const DELETE_ICON_BTN_CLASS =
  'btn-press p-1.5 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/50 cursor-pointer';
