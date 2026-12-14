import { slug, type CatalogItem } from './types';

type Row = [name: string, matchName: string, popularity?: number, keywords?: string[]];

/** Premiere Pro audio effects (Effects panel ▸ Audio Effects). */
const BINS: Record<string, Row[]> = {
  'Amplitude & Compression': [
    ['Amplify', 'Audition.Amplify', 6, ['gain', 'volume', 'louder', '볼륨', '증폭']],
    ['Channel Mixer', 'Audition.ChannelMixer', 2],
    ['Channel Volume', 'Internal ChannelVolume', 3],
    ['DeEsser', 'Audition.DeEsser', 5, ['sibilance']],
    ['Dynamics', 'Audition.Dynamics', 4, ['gate', 'expander']],
    ['Dynamics Processing', 'Audition.DynamicsProcessing', 3],
    ['Hard Limiter', 'Audition.HardLimiter', 8, ['limiter', 'peak', '리미터']],
    ['Multiband Compressor', 'Audition.MultibandCompressor', 5],
    ['Single-band Compressor', 'Audition.SingleBandCompressor', 6, ['compressor']],
    ['Tube-modeled Compressor', 'Audition.TubeModeledCompressor', 3],
  ],
  Delay: [
    ['Analog Delay', 'Audition.AnalogDelay', 2],
    ['Delay', 'Audition.Delay', 3, ['echo']],
    ['Multitap Delay', 'Audition.MultitapDelay', 1],
  ],
  'Filter & EQ': [
    ['FFT Filter', 'Audition.FFTFilter', 2],
    ['Graphic Equalizer (10 Bands)', 'Audition.GraphicEQ10', 3, ['eq']],
    ['Graphic Equalizer (20 Bands)', 'Audition.GraphicEQ20', 2, ['eq']],
    ['Graphic Equalizer (30 Bands)', 'Audition.GraphicEQ30', 1, ['eq']],
    ['Highpass', 'Audition.Highpass', 5, ['low cut', 'rumble']],
    ['Lowpass', 'Audition.Lowpass', 4, ['high cut']],
    ['Bandpass', 'Audition.Bandpass', 2],
    ['Notch Filter', 'Audition.NotchFilter', 3, ['hum']],
    ['Parametric Equalizer', 'Audition.ParametricEQ', 8, ['eq', 'equalizer', '이퀄라이저']],
    ['Simple Notch Filter', 'Audition.SimpleNotchFilter', 1],
    ['Simple Parametric EQ', 'Audition.SimpleParametricEQ', 2, ['eq']],
    ['Bass', 'Audition.Bass', 3],
    ['Treble', 'Audition.Treble', 3],
  ],
  Modulation: [
    ['Chorus/Flanger', 'Audition.ChorusFlanger', 2],
    ['Flanger', 'Audition.Flanger', 1],
    ['Phaser', 'Audition.Phaser', 1],
  ],
  'Noise Reduction / Restoration': [
    ['Adaptive Noise Reduction', 'Audition.AdaptiveNoiseReduction', 5],
    ['Automatic Click Remover', 'Audition.AutomaticClickRemover', 3],
    ['DeHummer', 'Audition.DeHummer', 5, ['hum', '60hz', '50hz']],
    ['DeNoise', 'Audition.DeNoise', 9, ['noise reduction', 'hiss', '디노이즈', '잡음제거']],
    ['DeReverb', 'Audition.DeReverb', 7, ['room', 'echo', '디리버브', '울림제거']],
  ],
  Reverb: [
    ['Convolution Reverb', 'Audition.ConvolutionReverb', 3],
    ['Studio Reverb', 'Audition.StudioReverb', 6],
    ['Surround Reverb', 'Audition.SurroundReverb', 2],
  ],
  Special: [
    ['Distortion', 'Audition.Distortion', 3],
    ['Guitar Suite', 'Audition.GuitarSuite', 1],
    ['Loudness Radar', 'Audition.LoudnessRadar', 4, ['lufs', 'meter']],
    ['Mastering', 'Audition.Mastering', 4],
    ['Vocal Enhancer', 'Audition.VocalEnhancer', 6, ['voice', 'dialogue']],
  ],
  'Stereo Imagery': [
    ['Balance', 'Internal Balance', 3, ['pan']],
    ['Fill Left with Right', 'Internal FillLeft', 6, ['mono', 'dual mono']],
    ['Fill Right with Left', 'Internal FillRight', 6, ['mono', 'dual mono']],
    ['Swap Channels', 'Internal SwapChannels', 3],
    ['Stereo Expander', 'Audition.StereoExpander', 2],
    ['Graphic Phase Shifter', 'Audition.GraphicPhaseShifter', 1],
  ],
  'Time & Pitch': [['Pitch Shifter', 'Audition.PitchShifter', 4, ['voice', 'chipmunk']]],
  Utility: [
    ['Invert', 'Internal Invert', 1, ['phase']],
    ['Mute', 'Internal Mute', 3, ['silence']],
    ['Volume', 'Internal Volume', 2],
  ],
};

export const AUDIO_EFFECTS: CatalogItem[] = Object.entries(BINS).flatMap(([category, rows]) =>
  rows.map(([name, matchName, popularity = 1, keywords]) => ({
    id: `afx.${slug(name)}`,
    kind: 'audio-effect' as const,
    name,
    matchName,
    category,
    keywords,
    popularity,
    source: 'builtin' as const,
  })),
);
