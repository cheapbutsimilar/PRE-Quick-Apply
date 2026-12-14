/**
 * Premiere Pro Opacity ▸ Blend Mode popup, as an ExtendScript enum index.
 * The popup's separator lines occupy indices, so Difference = 23 by default.
 * If your Premiere build differs, change "Difference blend value" in Settings.
 */
export const BLEND_MODES: { index: number; label: string; css: string }[] = [
  { index: 0, label: 'Normal', css: 'normal' },
  { index: 1, label: 'Dissolve', css: 'normal' },
  { index: 3, label: 'Darken', css: 'darken' },
  { index: 4, label: 'Multiply', css: 'multiply' },
  { index: 5, label: 'Color Burn', css: 'color-burn' },
  { index: 6, label: 'Linear Burn', css: 'color-burn' },
  { index: 7, label: 'Darker Color', css: 'darken' },
  { index: 9, label: 'Lighten', css: 'lighten' },
  { index: 10, label: 'Screen', css: 'screen' },
  { index: 11, label: 'Color Dodge', css: 'color-dodge' },
  { index: 12, label: 'Linear Dodge (Add)', css: 'screen' },
  { index: 13, label: 'Lighter Color', css: 'lighten' },
  { index: 15, label: 'Overlay', css: 'overlay' },
  { index: 16, label: 'Soft Light', css: 'soft-light' },
  { index: 17, label: 'Hard Light', css: 'hard-light' },
  { index: 18, label: 'Vivid Light', css: 'hard-light' },
  { index: 19, label: 'Linear Light', css: 'hard-light' },
  { index: 20, label: 'Pin Light', css: 'hard-light' },
  { index: 21, label: 'Hard Mix', css: 'hard-light' },
  { index: 23, label: 'Difference', css: 'difference' },
  { index: 24, label: 'Exclusion', css: 'exclusion' },
  { index: 25, label: 'Subtract', css: 'difference' },
  { index: 26, label: 'Divide', css: 'normal' },
  { index: 28, label: 'Hue', css: 'hue' },
  { index: 29, label: 'Saturation', css: 'saturation' },
  { index: 30, label: 'Color', css: 'color' },
  { index: 31, label: 'Luminosity', css: 'luminosity' },
];

export function blendLabel(index: number): string {
  return BLEND_MODES.find((b) => b.index === index)?.label ?? `#${index}`;
}

export function blendCss(index: number): string {
  return BLEND_MODES.find((b) => b.index === index)?.css ?? 'normal';
}
