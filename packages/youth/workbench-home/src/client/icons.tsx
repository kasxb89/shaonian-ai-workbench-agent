/** Direction card icons: one stroked 24px glyph each, drawn in `currentColor`. */
import type { ReactNode } from 'react'

/** Shared icon props: the square edge in pixels, default 20. */
export interface DirectionIconProps {
  /** Square edge in pixels. */
  readonly size?: number | undefined
}

function Svg({ size = 20, children }: { readonly size?: number | undefined; readonly children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** Gamepad: direction pad and two action buttons. */
export function GameIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <rect x="2.5" y="7" width="19" height="10.5" rx="4.8" />
      <path d="M7 10.6v3.8M5.1 12.5h3.8" />
      <circle cx="15.6" cy="11.6" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="17.9" cy="13.7" r="0.9" fill="currentColor" stroke="none" />
    </Svg>
  )
}

/** Globe: circle with meridian ellipse and equator. */
export function WebIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </Svg>
  )
}

/** Smartphone: phone body with a home indicator. */
export function MiniProgramIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.6" />
      <path d="M10.5 18.6h3" />
    </Svg>
  )
}

/** Open book: two pages meeting at the spine. */
export function StoryIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M12 6.3C10 4.9 7.3 4.4 4 4.5v13c3.3-.1 6 .4 8 1.7 2-1.3 4.7-1.8 8-1.7v-13c-3.3-.1-6 .4-8 1.7z" />
      <path d="M12 6.3v12.9" />
    </Svg>
  )
}

/** Robot head: antenna, eyes, and a smile. */
export function AssistantIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <rect x="4" y="8" width="16" height="11.5" rx="3.6" />
      <path d="M12 8V4.6" />
      <circle cx="12" cy="3.4" r="1.1" />
      <circle cx="9" cy="13.3" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="15" cy="13.3" r="0.95" fill="currentColor" stroke="none" />
      <path d="M9.6 16.3c.9.7 3.9.7 4.8 0" />
    </Svg>
  )
}

/** Film strip: a movie frame with perforation rows. */
export function AnimationIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21" />
    </Svg>
  )
}

/** Paint palette with four paint dots. */
export function ArtIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.7 2-1.7 0-.8-.4-1.3-.4-2 0-1 .8-1.8 1.9-1.8H17a4 4 0 0 0 4-4A8.5 8.5 0 0 0 12 3z" />
      <circle cx="7.5" cy="11" r="1" fill="currentColor" stroke="none" />
      <circle cx="10" cy="7.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.3" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="17.4" cy="10.2" r="1" fill="currentColor" stroke="none" />
    </Svg>
  )
}

/** Beamed music note. */
export function MusicIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M9 18.5V6l10.5-2.2v12.2" />
      <circle cx="6.5" cy="18.5" r="2.5" />
      <circle cx="17" cy="16" r="2.5" />
    </Svg>
  )
}

/** Wireframe cube for a 3D world. */
export function World3dIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z" />
      <path d="M12 12l8-4.6M12 12L4 7.4M12 12v9.2" />
    </Svg>
  )
}

/** Bar chart over a baseline. */
export function DataIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M4 20V12.5M10 20V6.5M16 20v-5.5M21 20H3" />
    </Svg>
  )
}

/** Flag marking a level goal. */
export function PuzzleIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M6 21V4" />
      <path d="M6 4.5c4-2 7 2 12 0v9c-5 2-8-2-12 0" />
    </Svg>
  )
}

/** Laboratory flask with liquid line. */
export function LabIcon({ size }: DirectionIconProps) {
  return (
    <Svg size={size}>
      <path d="M9.5 3.5h5" />
      <path d="M10.5 3.5v5.2L5.2 18.4A2 2 0 0 0 7 21h10a2 2 0 0 0 1.8-2.6L13.5 8.7V3.5" />
      <path d="M8.2 14.8h7.6" />
    </Svg>
  )
}
