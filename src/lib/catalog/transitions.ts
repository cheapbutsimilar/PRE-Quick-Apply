import { slug, type CatalogItem } from './types';

type Row = [name: string, matchName: string, popularity?: number, keywords?: string[]];

const VIDEO: Record<string, Row[]> = {
  Dissolve: [
    ['Cross Dissolve', 'ADBE Cross Dissolve New', 10, ['fade', 'mix', '디졸브', '크로스디졸브']],
    ['Additive Dissolve', 'ADBE Additive Dissolve', 3],
    ['Dip to Black', 'ADBE Dip To Black', 9, ['fade to black', 'fade out', '페이드아웃', '블랙']],
    ['Dip to White', 'ADBE Dip To White', 7, ['flash', 'fade to white', '화이트', '플래시']],
    ['Film Dissolve', 'ADBE Film Dissolve', 7],
    ['Morph Cut', 'ADBE MorphCut', 6, ['jump cut', 'interview', '모프컷', '점프컷']],
    ['Non-Additive Dissolve', 'ADBE Non-Additive Dissolve', 2],
  ],
  Iris: [
    ['Iris Box', 'ADBE Iris Box', 1],
    ['Iris Cross', 'ADBE Iris Cross', 1],
    ['Iris Diamond', 'ADBE Iris Diamond', 1],
    ['Iris Round', 'ADBE Iris Round', 2],
  ],
  'Page Peel': [
    ['Page Peel', 'ADBE Page Peel', 1],
    ['Page Turn', 'ADBE Page Turn', 1],
  ],
  Slide: [
    ['Band Slide', 'ADBE Band Slide', 1],
    ['Center Split', 'ADBE Center Split', 2],
    ['Push', 'ADBE Push', 6],
    ['Slide', 'ADBE Slide', 5],
    ['Split', 'ADBE Split', 2],
    ['Whip', 'ADBE Whip', 4, ['swipe']],
  ],
  Wipe: [
    ['Band Wipe', 'ADBE Band Wipe', 1],
    ['Barn Doors', 'ADBE Barn Doors', 2],
    ['Checker Wipe', 'ADBE Checker Wipe', 1],
    ['CheckerBoard', 'ADBE CheckerBoard', 1],
    ['Clock Wipe', 'ADBE Clock Wipe', 2],
    ['Gradient Wipe', 'ADBE Gradient Wipe Transition', 2],
    ['Inset', 'ADBE Inset', 1],
    ['Paint Splatter', 'ADBE Paint Splatter', 1],
    ['Pinwheel', 'ADBE Pinwheel', 1],
    ['Radial Wipe', 'ADBE Radial Wipe Transition', 1],
    ['Random Blocks', 'ADBE Random Blocks', 1],
    ['Random Wipe', 'ADBE Random Wipe', 1],
    ['Spiral Boxes', 'ADBE Spiral Boxes', 1],
    ['Venetian Blinds', 'ADBE Venetian Blinds Transition', 1],
    ['Wedge Wipe', 'ADBE Wedge Wipe', 1],
    ['Wipe', 'ADBE Wipe', 4],
    ['Zig-Zag Blocks', 'ADBE Zig-Zag Blocks', 1],
  ],
  Zoom: [['Cross Zoom', 'ADBE Cross Zoom', 4, ['zoom']]],
  '3D Motion': [
    ['Cube Spin', 'ADBE Cube Spin', 1],
    ['Flip Over', 'ADBE Flip Over', 1],
  ],
  'Immersive Video': [
    ['VR Chroma Leaks', 'ADBE VR Chroma Leaks', 1],
    ['VR Gradient Wipe', 'ADBE VR Gradient Wipe', 1],
    ['VR Iris Wipe', 'ADBE VR Iris Wipe', 1],
    ['VR Light Leaks', 'ADBE VR Light Leaks', 1],
    ['VR Light Rays', 'ADBE VR Light Rays', 1],
    ['VR Mobius Zoom', 'ADBE VR Mobius Zoom', 1],
    ['VR Random Blocks', 'ADBE VR Random Blocks', 1],
    ['VR Spherical Blur', 'ADBE VR Spherical Blur', 1],
  ],
};

const AUDIO: Record<string, Row[]> = {
  Crossfade: [
    ['Constant Power', 'ADBE Constant Power', 9, ['audio crossfade', 'fade', '오디오페이드', '크로스페이드']],
    ['Constant Gain', 'ADBE Constant Gain', 5, ['audio crossfade', 'fade']],
    ['Exponential Fade', 'ADBE Exponential Fade', 6, ['audio crossfade', 'fade']],
  ],
};

function build(map: Record<string, Row[]>, kind: 'video-transition' | 'audio-transition', prefix: string): CatalogItem[] {
  return Object.entries(map).flatMap(([category, rows]) =>
    rows.map(([name, matchName, popularity = 1, keywords]) => ({
      id: `${prefix}.${slug(name)}`,
      kind,
      name,
      matchName,
      category,
      keywords,
      popularity,
      source: 'builtin' as const,
    })),
  );
}

export const VIDEO_TRANSITIONS = build(VIDEO, 'video-transition', 'vtr');
export const AUDIO_TRANSITIONS = build(AUDIO, 'audio-transition', 'atr');
