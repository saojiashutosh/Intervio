import type { ReactNode } from 'react'

/** The icons the app shell uses (top bar, tabs, course tree), kept apart from the diagram icons in icons.tsx so the first
 *  page load carries these 14 instead of all 50. icons.tsx includes them too, so a diagram can still use any of them. */
export const UI_PATHS: Record<string, ReactNode> = {
  search: <><circle cx="11" cy="11" r="6" /><path d="M16 16l5 5" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  repeat: <><path d="M17 3l3 3-3 3" /><path d="M4 11V9a3 3 0 0 1 3-3h13" /><path d="M7 21l-3-3 3-3" /><path d="M20 13v2a3 3 0 0 1-3 3H4" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" /></>,
  palette: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-.9.8-1.7 1.7-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7.5" r="1" /><circle cx="15" cy="7.5" r="1" /></>,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  book: <><path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h10" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  terminal: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9l3 3-3 3M12 15h5" /></>,
  chevron: <path d="M9 6l6 6-6 6" />,
}

/** Draws one icon from `paths`, centred on (x, y), stroked with the current text colour. */
export function IconFrom({ paths, name, size = 16, x = 0, y = 0 }: { paths: Record<string, ReactNode>; name: string; size?: number; x?: number; y?: number }) {
  const p = paths[name]
  if (!p) return null
  const s = size / 24
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${s})`} fill="none" stroke="currentColor" strokeWidth={1.7 / s} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {p}
    </g>
  )
}

/** A shell icon for ordinary HTML (buttons, tabs): wrapped in its own <svg>. */
export function UiIcon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden focusable="false">
      <IconFrom paths={UI_PATHS} name={name} size={size} />
    </svg>
  )
}
