import { BUILTIN_CATALOG } from '../lib/catalog';
import type { ItemKind } from '../lib/catalog/types';

export type ParamValue = number | boolean | number[] | string;

export interface EffectDef {
  name: string;
  matchName: string;
  kind: ItemKind;
  params: [name: string, value: ParamValue][];
}

/** Parameter layouts for the effects the mock monitor understands (and the VFX checker touches). */
const PARAMS: Record<string, [string, ParamValue][]> = {
  'AE.ADBE Opacity': [
    ['Opacity', 100],
    ['Blend Mode', 0],
  ],
  'AE.ADBE Motion': [
    ['Position', [960, 540]],
    ['Scale', 100],
    ['Scale Width', 100],
    ['Uniform Scale', true],
    ['Rotation', 0],
    ['Anchor Point', [960, 540]],
    ['Anti-flicker Filter', 0],
  ],
  'AE.ADBE Crop': [
    ['Left', 0],
    ['Top', 0],
    ['Right', 0],
    ['Bottom', 0],
    ['Zoom', false],
    ['Edge Feather', 0],
  ],
  'AE.ADBE Easy Levels2': [
    ['(RGB) Black Input Level', 0],
    ['(RGB) White Input Level', 255],
    ['(RGB) Black Output Level', 0],
    ['(RGB) White Output Level', 255],
    ['(RGB) Gamma', 100],
  ],
  'AE.ADBE Brightness & Contrast 2': [
    ['Brightness', 0],
    ['Contrast', 0],
  ],
  'AE.ADBE ProcAmp': [
    ['Brightness', 0],
    ['Contrast', 100],
    ['Hue', 0],
    ['Saturation', 100],
  ],
  'AE.ADBE Gaussian Blur 2': [
    ['Blurriness', 0],
    ['Blur Dimensions', 1],
    ['Repeat Edge Pixels', false],
  ],
  'AE.ADBE Lumetri': [
    ['Exposure', 0],
    ['Contrast', 0],
    ['Highlights', 0],
    ['Shadows', 0],
    ['Saturation', 100],
  ],
  'AE.ADBE Tint': [['Amount to Tint', 100]],
  'AE.ADBE Invert': [['Blend With Original', 0]],
  'AE.ADBE SubspaceStabilizer': [
    ['Smoothness', 50],
    ['Crop Less <-> Smooth More', 50],
  ],
  'AE.ADBE Mosaic': [
    ['Horizontal Blocks', 10],
    ['Vertical Blocks', 10],
    ['Sharp Colors', false],
  ],
  'AE.ADBE Sharpen': [['Sharpen Amount', 0]],
  'AE.ADBE Geometry2': [
    ['Position', [960, 540]],
    ['Scale', 100],
    ['Rotation', 0],
    ['Opacity', 100],
  ],
  'Internal Volume': [
    ['Bypass', false],
    ['Level', 0],
  ],
  'Audition.Amplify': [
    ['Left Gain', 0],
    ['Right Gain', 0],
  ],
  'Audition.DeNoise': [['Amount', 40]],
};

/** Third-party / extra items the mock reports from QE's lists (to demo "Sync Installed Effects"). */
export const MOCK_THIRD_PARTY = {
  videoEffects: ['Halation Pro', 'Film Grain Studio', 'Glow Forge'],
  audioEffects: ['VoiceClean AI'],
  videoTransitions: ['Light Leak Swipe'],
  audioTransitions: [] as string[],
};

/** Built-ins this mock Premiere build "doesn't ship" (to demo the unverified badge). */
export const MOCK_MISSING = new Set(['RGB Color Corrector', 'Luma Corrector', 'Write-on']);

const thirdPartyDefs: EffectDef[] = [
  ...MOCK_THIRD_PARTY.videoEffects.map((name) => ({ name, matchName: `3P.${name}`, kind: 'video-effect' as const, params: [['Amount', 50]] as [string, ParamValue][] })),
  ...MOCK_THIRD_PARTY.audioEffects.map((name) => ({ name, matchName: `3P.${name}`, kind: 'audio-effect' as const, params: [] })),
  ...MOCK_THIRD_PARTY.videoTransitions.map((name) => ({ name, matchName: `3P.${name}`, kind: 'video-transition' as const, params: [] })),
];

export const EFFECT_DEFS: EffectDef[] = [
  ...BUILTIN_CATALOG.filter((i) => !MOCK_MISSING.has(i.name)).map((i) => ({
    name: i.name,
    matchName: i.matchName,
    kind: i.kind,
    params: PARAMS[i.matchName] ?? [],
  })),
  ...thirdPartyDefs,
];

export function intrinsic(matchName: string, name: string): EffectDef {
  return { name, matchName, kind: 'video-effect', params: PARAMS[matchName] ?? [] };
}
