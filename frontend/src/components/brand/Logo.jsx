import React from 'react'

/**
 * Autara wordmark — the name itself is the logo.
 *
 * Three designs are kept while the team chooses; switch the whole site by changing DEFAULT_VARIANT.
 *   shelter : the first "A" is an arch with a small dot beneath it (a child under a parent's shelter)
 *   sprout  : lowercase "autara" whose "t" grows a leaf (early growth)
 *   caps    : spaced capitals whose A's have no bar; the first carries the child-dot
 *
 * Colours come from CSS: the letters use `currentColor`, the accent uses --logo-accent.
 * Props: variant, iconOnly (just the symbol, e.g. favicon/app icon), size (px number, or any CSS length such as
 * 'clamp(6rem, 18vw, 16rem)' — the custom letters scale in em with the text), title.
 */
export const DEFAULT_VARIANT = 'sprout'   // chosen by the team: lowercase "autara" with the growing leaf

const ArchA = ({ h }) => (
  <svg viewBox="0 0 58 56" aria-hidden="true" focusable="false" style={{ height: h, width: 'auto', marginRight: '.02em' }}>
    <path d="M8 56V30C8 15.6 17.4 5 29 5s21 10.6 21 25v26" fill="none" stroke="currentColor" strokeWidth="11" />
    <circle cx="29" cy="40" r="7" fill="var(--logo-accent, currentColor)" />
  </svg>
)

const SproutT = ({ h }) => (
  <svg viewBox="0 0 36 62" aria-hidden="true" focusable="false" style={{ height: h, width: 'auto', margin: '0 -.015em' }}>
    <path d="M14 13v35c0 6 3 9 9 9h6" fill="none" stroke="currentColor" strokeWidth="10" />
    <path d="M3 25h25" stroke="currentColor" strokeWidth="9" />
    <path d="M19 13C19 5 25 0 35 0c0 8-6 13-16 13Z" fill="var(--logo-accent, currentColor)" />
  </svg>
)

const OpenA = ({ h, dot }) => (
  <svg viewBox="0 0 56 52" aria-hidden="true" focusable="false" style={{ height: h, width: 'auto', margin: '0 .06em' }}>
    <path d="M5 52 28 5l23 47" fill="none" stroke="currentColor" strokeWidth="10" strokeLinejoin="round" />
    {dot && <circle cx="28" cy="40" r="6" fill="var(--logo-accent, currentColor)" />}
  </svg>
)

export default function Logo({ variant = DEFAULT_VARIANT, iconOnly = false, size = 28, title = 'Autara', className = '' }) {
  const css = typeof size === 'number' ? `${size}px` : size
  const wordStyle = { fontSize: css }
  if (iconOnly) {
    const h = css
    return (
      <span className={`logo logo--icon ${className}`} role="img" aria-label={title}>
        {variant === 'sprout' ? <SproutT h={h} /> : variant === 'caps' ? <OpenA h={h} dot /> : <ArchA h={h} />}
      </span>
    )
  }
  return (
    <span className={`logo logo--${variant} ${className}`} role="img" aria-label={title} style={wordStyle}>
      {variant === 'sprout' && <>au<SproutT h="0.8em" />ara</>}
      {variant === 'caps' && <><OpenA h="0.72em" dot />UT<OpenA h="0.72em" />R<OpenA h="0.72em" /></>}
      {variant === 'shelter' && <><ArchA h="0.71em" />utara</>}
    </span>
  )
}
