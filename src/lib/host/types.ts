import type { Shortcuts } from '../shortcuts';
import type { InstalledLists, ItemKind } from '../catalog';

export type HostKind = 'cep' | 'uxp' | 'mock';

export type HostCommand =
  | 'ping'
  | 'getContext'
  | 'listInstalled'
  | 'apply'
  | 'applyPreset'
  | 'capturePreset'
  | 'diffRun'
  | 'diffBlend'
  | 'diffContrast'
  | 'diffCompare'
  | 'diffRestore'
  | 'diffState';

export class HostError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HostError';
  }
}

export interface HostAdapter {
  kind: HostKind;
  /** Short label for the status pill. */
  label: string;
  /** A standalone search window, including its browser preview. */
  isPalette: boolean;
  call<T = unknown>(command: HostCommand, payload?: unknown): Promise<T>;
  /** Replace the CEP key interests while capturing or after rebinding. */
  registerShortcuts?: (bindings: Shortcuts, capturing?: boolean) => void;
  /** Resize a modeless host window when switching between search and tools. */
  resizeWindow?: (compact: boolean) => void;
  /** Close this window (palette mode). */
  close?: () => void;
}

/* ------------------------------ payloads ------------------------------ */

export interface ApplyPayload {
  kind: Exclude<ItemKind, 'preset' | 'command'>;
  name: string;
  matchName?: string;
  placement?: 'start' | 'end' | 'both';
  transitionFrames?: number;
  fallbackPlayhead?: boolean;
}

export interface ApplyResult {
  name: string;
  kind: string;
  applied: number;
  failed: string[];
  targets: string[];
}

export interface PresetParam {
  name: string;
  value: number | boolean | number[];
}

export interface PresetEffect {
  kind: 'video-effect' | 'audio-effect';
  name: string;
  matchName: string;
  params: PresetParam[];
}

export interface CaptureResult {
  clipName: string;
  effects: PresetEffect[];
}

export interface PresetApplyResult {
  name: string;
  applied: number;
  missing: string[];
  targets: string[];
}

export interface ClipRef {
  name: string;
  track: number;
  start: number;
  end: number;
}

export type BlendState = 'difference' | 'normal';
export type CompareMode = 'off' | 'split' | 'wipe';
export type ContrastLevel = 'low' | 'medium' | 'high';

export interface DiffSummary {
  original: ClipRef;
  vfx: ClipRef;
  blend: BlendState;
  contrast: { track: number; level: ContrastLevel; look: string } | null;
  compare: CompareMode;
  comparePosition: number;
  alignedFrom: { track: number; startSeconds: number } | null;
}

export interface RestoreResult {
  restored: string[];
  removedInspection: boolean;
}

export interface SelectionInfo {
  name: string;
  type: 'video' | 'audio';
  track: number;
  startSeconds: number;
  endSeconds: number;
}

export interface HostContext {
  appVersion: string;
  projectName: string;
  sequence: { id: string; name: string; videoTracks: number; audioTracks: number; fps: number } | null;
  selection: SelectionInfo[];
  playheadSeconds: number;
  diff: DiffSummary | null;
}

export type { InstalledLists };
