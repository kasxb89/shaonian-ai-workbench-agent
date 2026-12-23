/** Sidebar brand occupants: the workbench emblem and wordmark replace the local-build label. */
import type { SidebarBrandMarkOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import css from './WorkbenchHome.module.css'

/**
 * Sidebar brand mark: the workbench emblem at the owner-requested edge size.
 * @param props - the owner-requested square edge in pixels.
 * @returns the emblem svg.
 */
export function WorkbenchSidebarMark({ size }: SidebarBrandMarkOwnerProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label="少年 AI 工作台">
      <defs>
        <linearGradient id="wb-sidebar-gradient" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4F6BFF" />
          <stop offset="0.5" stopColor="#7C5CFF" />
          <stop offset="1" stopColor="#E5489B" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="34" height="34" rx="10" fill="url(#wb-sidebar-gradient)" />
      <path
        d="M17.5 7.6l2.3 5.9 5.9 2.3-5.9 2.3-2.3 5.9-2.9-5.9-5.9-2.3 5.9-2.3z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      <circle cx="26.6" cy="9.4" r="1.7" fill="#FFD75E" />
    </svg>
  )
}

/**
 * Sidebar brand name: the workbench wordmark.
 * @returns the wordmark span.
 */
export function WorkbenchSidebarName() {
  return <span className={css.sidebarName}>少年 AI 工作台</span>
}
