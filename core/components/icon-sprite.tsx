'use client'

// A client component, so the sprite is cached with the JS instead of repeated in every page.

const SPRITE = `
<defs>
    <linearGradient id="sil-fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" style="stop-color: var(--blue)" stop-opacity="0.16"/>
      <stop offset="100%" style="stop-color: var(--blue)" stop-opacity="0.02"/>
    </linearGradient>
  </defs>

  <symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M8 4h4l4 4v4l-4 4H8l-4-4V8zM14 14l6 6"/>
  </symbol>
  <symbol id="i-grid" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>
  </symbol>
  <symbol id="i-compass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM16 8l-3 5-5 3 3-5z"/>
  </symbol>
  <symbol id="i-download" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M12 3v12M7 10l5 5 5-5M4 15v5h16v-5"/>
  </symbol>
  <symbol id="i-orbit" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M6 12a6 6 0 1 1 12 0a6 6 0 1 1-12 0M2 12a10 3 0 0 0 20 0"/>
  </symbol>
  <symbol id="i-ship" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M12 3l2 2v4l7 7v3h-7v2h-4v-2H3v-3l7-7V5zM3 16v-4M21 16v-4"/>
  </symbol>
  <symbol id="i-box" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 9h12v12H3zM3 9l6-6h12v12l-6 6M15 9l6-6"/>
  </symbol>
  <symbol id="i-news" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M5 3h10l4 4v14H5zM8 9h5M8 13h8M8 17h8"/>
  </symbol>
  <symbol id="i-chip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M7 7h10v10H7zM10 10h4v4h-4zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>
  </symbol>
  <symbol id="i-event" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 5h14l4 4v12H3zM3 10h18M8 3v4M13 3v4M7 14h3v3H7z"/>
  </symbol>
  <symbol id="i-ext" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M11 4H4v16h16v-7M14 4h6v6M20 4l-9 9"/>
  </symbol>
  <symbol id="i-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M5 9l7 7 7-7"/>
  </symbol>
  <symbol id="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 12l5 5L20 6"/>
  </symbol>
  <symbol id="i-filter" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 4h18l-7 7v6l-4 4V11z"/>
  </symbol>
  <symbol id="i-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 7v5h4"/>
  </symbol>
  <symbol id="i-db" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
    <ellipse cx="12" cy="6" ry="3"/><path d="M4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6"/>
    <path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"/>
  </symbol>
  <symbol id="i-alert" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>
  </symbol>
  <symbol id="i-logo" viewBox="0 0 64 64" fill="currentColor">
    <path fill-rule="evenodd" d="M32 2A30 30 0 0 1 62 32h-6A24 24 0 0 0 32 8zM32 62A30 30 0 0 1 2 32h6A24 24 0 0 0 32 56zM17 17l10 5h10l10-5-5 10v10l5 10-10-5H27l-10 5 5-10V27zM29 29h6v6h-6z"/>
  </symbol>
  <symbol id="i-hex" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="miter">
    <path d="M12 2.5 20.5 7.3v9.4L12 21.5 3.5 16.7V7.3z"/><path d="M12 7.5 16.5 10v5L12 17.5 7.5 15v-5z" opacity=".5"/>
  </symbol>
  <symbol id="i-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
    <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </symbol>
  <symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
    <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </symbol>
  <symbol id="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </symbol>
  <symbol id="i-external" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M11 4H4v16h16v-7M14 4h6v6M20 4l-9 9"/>
  </symbol>
  <symbol id="i-arrow-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
    <path d="M12 19V5M6 11l6-6 6 6"/>
  </symbol>
  <symbol id="i-arrow-down" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">
    <path d="M12 5v14M6 13l6 6 6-6"/>
  </symbol>
  <symbol id="i-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 2v6M12 16v6M2 12h6M16 12h6"/>
  </symbol>
  <symbol id="i-bookmark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="miter">
    <path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1z"/>
  </symbol>

  <symbol id="i-star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M12 3l3 6h6l-5 4 2 7-6-4-6 4 2-7-5-4h6z"/>
  </symbol>
  <symbol id="i-home" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 12l9-9 9 9M5 10v11h14V10M10 21v-6h4v6"/>
  </symbol>
  <symbol id="i-chart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>
  </symbol>
  <symbol id="i-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 10h4v4H3zM17 4h4v4h-4zM17 16h4v4h-4zM17 6h-5v12h5M7 12h5"/>
  </symbol>
  <symbol id="i-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M10 14l4-4M9 7l2-2a4 4 0 0 1 6 0 4 4 0 0 1 0 6l-2 2M15 17l-2 2a4 4 0 0 1-6 0 4 4 0 0 1 0-6l2-2"/>
  </symbol>
  <symbol id="i-heart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="miter">
    <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.9 3.8 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.5 3.4 4.4 6.6-1.7 4.8-9.2 9.4-9.2 9.4z"/>
  </symbol>
  <symbol id="i-coins" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8l4 4-4 4-4-4z"/>
  </symbol>
  <symbol id="i-wrench" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M6 3v5l3 3h2v10h2V11h2l3-3V3h-4v4h-4V3z"/>
  </symbol>
  <symbol id="i-pick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M8 3h8v5l-2 2h-4l-2-2zM12 10v4M3 21v-2l3-3h3l2 2 3-3h3l4 4v2z"/>
  </symbol>
  <symbol id="i-shield" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 4h16v8l-8 8-8-8z"/>
  </symbol>
  <symbol id="i-recycle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 11V6h12M13 3l3 3-3 3M20 13v5H8M11 21l-3-3 3-3"/>
  </symbol>
  <symbol id="i-fuel" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M5 7h10l4 4v10H5zM17 9l3-3M7 7V4h5v3"/>
  </symbol>
  <symbol id="i-gem" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M7 6h10l4 4-9 9-9-9zM3 10h18M8 10l4-4 4 4"/>
  </symbol>
  <symbol id="i-swap" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>
  </symbol>
  <symbol id="i-helmet" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 20V10l6-6h4l6 6v10h-5v-4H9v4zM8 11h8"/>
  </symbol>
  <symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter">
    <circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.6-3.8 3.5-6 7.5-6s6.9 2.2 7.5 6"/>
  </symbol>
  <symbol id="i-key" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square">
    <circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18.5 4.5l2 2"/>
  </symbol>
  <symbol id="i-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M2 12l5-6h10l5 6-5 6H7zM4 3l16 18"/>
  </symbol>

  <symbol id="i-cart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M2 4h3v12h13l3-3V8H5M6 19h2v2H6zM16 19h2v2h-2z"/>
  </symbol>
  <symbol id="i-card" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 5h18v14H3zM3 10h18M7 15h4"/>
  </symbol>
  <symbol id="i-route" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 17h4v4H3zM17 3h4v4h-4zM7 19h5V5h5"/>
  </symbol>
  <symbol id="i-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter">
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>
  </symbol>
  <symbol id="i-help" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 4h12l4 4v12H4zM9 10V8h6v4h-3v2M12 17v.5"/>
  </symbol>
  <symbol id="i-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M2 12l5-6h10l5 6-5 6H7zM12 10l2 2-2 2-2-2z"/>
  </symbol>
  <symbol id="i-play" viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 4l13 8-13 8z"/>
  </symbol>
  <symbol id="i-pause" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 4h4v16H6zM14 4h4v16h-4z"/>
  </symbol>
  <symbol id="i-sound" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M3 9h4l5-4v14l-5-4H3zM16 9v6M20 6v12"/>
  </symbol>

  <symbol id="i-grip" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>
  </symbol>

  <symbol id="i-layout" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter">
    <rect x="3.5" y="4" width="17" height="5"/><rect x="3.5" y="12" width="7.5" height="8"/><rect x="14" y="12" width="6.5" height="8"/>
  </symbol>

  <symbol id="i-undo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M8 4L4 8l4 4M4 8h10l5 5v1l-5 5H7"/>
  </symbol>

  <symbol id="i-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M4 6h16M9 6V3h6v3M6 6v15h12V6M10 10v7M14 10v7"/>
  </symbol>

  <symbol id="sil-cutlass" viewBox="0 0 200 92">
    <path d="M100 6 112 24 113 39 126 43 149 35 158 46 151 62 128 66 127 78 112 86 88 86 73 78 72 66 49 62 42 46 51 35 74 43 87 39 88 24Z"
          fill="url(#sil-fill)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M100 26v40M92 40h16M84 60h32" stroke="currentColor" stroke-width=".9" opacity=".55"/>
    <circle cx="100" cy="42" r="6" fill="none" stroke="currentColor" stroke-width=".9" opacity=".7"/>
    <path d="M73 78 66 86M127 78l7 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
  </symbol>
  <symbol id="sil-freelancer" viewBox="0 0 200 92">
    <path d="M100 8c11 0 17 9 19 21l9 7 24 5 3 12-17 8-15 2-4 12-14 6H85l-14-6-4-12-15-2-17-8 3-12 24-5 9-7c2-12 8-21 19-21Z"
          fill="url(#sil-fill)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M100 22v46M86 34h28M82 54h36" stroke="currentColor" stroke-width=".9" opacity=".5"/>
    <circle cx="100" cy="34" r="7" fill="none" stroke="currentColor" stroke-width=".9" opacity=".7"/>
  </symbol>
  <symbol id="sil-arrow" viewBox="0 0 200 92">
    <path d="M100 4 112 32 137 47 118 55 108 82H92L82 55 63 47 88 32Z"
          fill="url(#sil-fill)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M100 20v42M88 44h24" stroke="currentColor" stroke-width=".9" opacity=".55"/>
    <circle cx="100" cy="34" r="4.5" fill="none" stroke="currentColor" stroke-width=".9" opacity=".7"/>
  </symbol>
  <symbol id="sil-prospector" viewBox="0 0 200 92">
    <path d="M100 10h20l8 20 22 7 4 15-20 6-6 18H72l-6-18-20-6 4-15 22-7 8-20Z"
          fill="url(#sil-fill)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M100 24v44M84 40h32M78 62h44" stroke="currentColor" stroke-width=".9" opacity=".5"/>
    <path d="M62 32 48 20M138 32l14-12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>
  </symbol>
`

export function IconSprite() {
  return (
    <svg
      width={0}
      height={0}
      style={{ position: 'absolute', overflow: 'hidden' }}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: SPRITE }}
    />
  )
}
