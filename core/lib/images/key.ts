const IMAGE_WIDTHS = [160, 320, 640, 960, 1280, 1600]

export function sized(src: string, px: number): string {
  if (!src.startsWith('/img/')) return src
  const w = IMAGE_WIDTHS.find((x) => x >= px) ?? 1600
  return `${src.split('?')[0]}?w=${w}`
}
