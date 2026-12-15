/**
 * A small, faithful-enough simulation of Premiere Pro's ExtendScript DOM
 * (app / project / sequence / track / trackItem / component / param) and the
 * undocumented QE DOM, so the real `jsx/host.jsx` can run in the browser and
 * in Vitest. Only the surface host.jsx touches is modelled.
 */
import { EFFECT_DEFS, MOCK_THIRD_PARTY, intrinsic, type EffectDef, type ParamValue } from './effectRegistry';

export const TPS = 254016000000;

export class Time {
  private t = 0;
  get ticks(): string {
    return String(Math.round(this.t));
  }
  set ticks(v: string | number) {
    this.t = Number(v);
  }
  get seconds(): number {
    return this.t / TPS;
  }
  set seconds(v: number) {
    this.t = v * TPS;
  }
  static of(ticks: number): Time {
    const t = new Time();
    t.ticks = ticks;
    return t;
  }
}

/** Host passes seconds (number), Time objects, or tick strings — accept all. */
function toTicks(v: unknown): number {
  if (v instanceof Time) return Number(v.ticks);
  if (typeof v === 'number') return v * TPS;
  if (typeof v === 'string') return Number(v);
  if (v && typeof v === 'object' && 'ticks' in v) return Number((v as { ticks: string }).ticks);
  throw new Error(`Invalid time value: ${String(v)}`);
}

type Indexed<T> = { [index: number]: T; numItems: number; numTracks: number; length: number };

function collection<T>(arr: readonly T[]): Indexed<T> {
  const o = { numItems: arr.length, numTracks: arr.length, length: arr.length } as Indexed<T>;
  arr.forEach((v, i) => {
    o[i] = v;
  });
  return o;
}

let nodeCounter = 1000;
const nextNodeId = () => String(++nodeCounter);

/* ------------------------------------------------------------------ */

export class ComponentParam {
  constructor(
    public displayName: string,
    private value: ParamValue,
    private sim: PremiereSim,
  ) {}
  getValue(): ParamValue {
    return Array.isArray(this.value) ? [...this.value] : this.value;
  }
  setValue(v: ParamValue, _updateUI?: boolean): boolean {
    this.value = Array.isArray(v) ? [...v] : v;
    this.sim.bump();
    return true;
  }
  isTimeVarying(): boolean {
    return false;
  }
  setTimeVarying(_v: boolean): boolean {
    return true;
  }
}

export class Component {
  readonly displayName: string;
  readonly matchName: string;
  private params: ComponentParam[];
  constructor(def: EffectDef, sim: PremiereSim) {
    this.displayName = def.name;
    this.matchName = def.matchName;
    this.params = def.params.map(([n, v]) => new ComponentParam(n, Array.isArray(v) ? [...v] : v, sim));
  }
  get properties() {
    return collection(this.params);
  }
  /** Mock helper (not part of the real DOM). */
  param(name: string): ParamValue | undefined {
    return this.params.find((p) => p.displayName === name)?.getValue();
  }
}

export interface MediaInfo {
  key: string;
  durationTicks: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

export class ProjectItem {
  readonly nodeId = nextNodeId();
  inTicks: number | null = null;
  outTicks: number | null = null;
  private kids: ProjectItem[] = [];
  constructor(
    public name: string,
    public type: 1 | 2 | 3,
    public media: MediaInfo | null,
    public adjustment = false,
  ) {}
  get children() {
    return collection(this.kids);
  }
  add(...items: ProjectItem[]): this {
    this.kids.push(...items);
    return this;
  }
  removeChild(item: ProjectItem): this {
    this.kids = this.kids.filter((k) => k !== item);
    return this;
  }
  allItems(): ProjectItem[] {
    return this.kids.flatMap((k) => [k, ...k.allItems()]);
  }
  isSequence(): boolean {
    return false;
  }
  setInPoint(time: number | string, _mediaType?: number) {
    this.inTicks = toTicks(time);
  }
  setOutPoint(time: number | string, _mediaType?: number) {
    this.outTicks = toTicks(time);
  }
  clearInPoint() {
    this.inTicks = null;
  }
  clearOutPoint() {
    this.outTicks = null;
  }
}

export class TrackItem {
  readonly nodeId = nextNodeId();
  private comps: Component[] = [];
  private selected = false;
  disabled = false;
  private _name: string;
  constructor(
    public track: Track,
    public projectItem: ProjectItem,
    public startTicks: number,
    public endTicks: number,
    public inTicks: number,
    private sim: PremiereSim,
  ) {
    this._name = projectItem.name;
    if (track.type === 'video') {
      this.comps.push(new Component(intrinsic('AE.ADBE Opacity', 'Opacity'), sim));
      this.comps.push(new Component(intrinsic('AE.ADBE Motion', 'Motion'), sim));
    } else {
      this.comps.push(new Component({ ...intrinsic('Internal Volume', 'Volume'), kind: 'audio-effect' }, sim));
      this.comps.push(new Component({ name: 'Channel Volume', matchName: 'Internal Channel Volume', kind: 'audio-effect', params: [] }, sim));
      this.comps.push(new Component({ name: 'Panner', matchName: 'Internal Panner', kind: 'audio-effect', params: [['Balance', 0]] }, sim));
    }
  }
  get name() {
    return this._name;
  }
  set name(v: string) {
    this._name = v;
    this.sim.bump();
  }
  get mediaType() {
    return this.track.type === 'video' ? 'Video' : 'Audio';
  }
  get start() {
    return Time.of(this.startTicks);
  }
  set start(v: unknown) {
    const t = toTicks(v);
    this.inTicks += t - this.startTicks;
    this.startTicks = t;
    this.sim.bump();
  }
  get end() {
    return Time.of(this.endTicks);
  }
  set end(v: unknown) {
    this.endTicks = toTicks(v);
    this.sim.bump();
  }
  get inPoint() {
    return Time.of(this.inTicks);
  }
  get outPoint() {
    return Time.of(this.inTicks + (this.endTicks - this.startTicks));
  }
  get duration() {
    return Time.of(this.endTicks - this.startTicks);
  }
  get components() {
    return collection(this.comps);
  }
  get componentList(): readonly Component[] {
    return this.comps;
  }
  isSelected() {
    return this.selected;
  }
  setSelected(v: boolean, _updateUI?: boolean) {
    this.selected = v;
    this.sim.bump();
  }
  move(delta: Time) {
    const ticks = toTicks(delta);
    this.startTicks += ticks;
    this.endTicks += ticks;
    this.track.sort();
    this.sim.bump();
    return 0;
  }
  remove(_ripple?: boolean, _alignToVideo?: boolean) {
    this.track.removeItem(this);
    return 0;
  }
  /** Mock-internal: add an effect component. */
  addComponent(def: EffectDef) {
    if ((def.kind === 'audio-effect') !== (this.track.type === 'audio')) {
      throw new Error(`Cannot add ${def.kind} "${def.name}" to a ${this.track.type} clip`);
    }
    this.comps.push(new Component(def, this.sim));
    this.sim.bump();
  }
  /** Mock-internal: find a component by matchName. */
  component(matchName: string): Component | undefined {
    return [...this.comps].reverse().find((c) => c.matchName === matchName);
  }
}

export interface TransitionRecord {
  name: string;
  matchName: string;
  atTicks: number;
  durationTicks: number;
  clipName: string;
  atStart: boolean;
}

export class Track {
  readonly id = nextNodeId();
  items: TrackItem[] = [];
  targeted = false;
  transitionList: TransitionRecord[] = [];
  constructor(
    public name: string,
    public type: 'video' | 'audio',
    private sim: PremiereSim,
  ) {}
  get clips() {
    return collection(this.items);
  }
  get transitions() {
    return collection(this.transitionList);
  }
  isTargeted() {
    return this.targeted;
  }
  setTargeted(v: boolean) {
    this.targeted = v;
    this.sim.bump();
  }
  /** Mock-internal: place without overwrite semantics. */
  place(pi: ProjectItem, startTicks: number, durationTicks: number, inTicks = 0): TrackItem {
    const item = new TrackItem(this, pi, startTicks, startTicks + durationTicks, inTicks, this.sim);
    this.items.push(item);
    this.sort();
    this.sim.bump();
    return item;
  }
  overwriteClip(pi: ProjectItem, time: unknown) {
    const media = pi.media;
    if (!media && !pi.adjustment) throw new Error(`"${pi.name}" has no media`);
    if (this.type === 'video' && media && !media.hasVideo) throw new Error(`"${pi.name}" has no video`);
    const inT = pi.inTicks ?? 0;
    const outT = pi.outTicks ?? media?.durationTicks ?? 10 * TPS;
    const start = toTicks(time);
    const end = start + Math.max(outT - inT, 1);
    // Clear [start, end) on this track.
    for (const it of [...this.items]) {
      if (it.endTicks <= start || it.startTicks >= end) continue;
      if (it.startTicks >= start && it.endTicks <= end) this.removeItem(it, false);
      else if (it.startTicks < start) it.endTicks = start;
      else {
        it.inTicks += end - it.startTicks;
        it.startTicks = end;
      }
    }
    this.place(pi, start, end - start, inT);
    return true;
  }
  insertClip(pi: ProjectItem, time: unknown) {
    return this.overwriteClip(pi, time);
  }
  removeItem(item: TrackItem, bump = true) {
    this.items = this.items.filter((i) => i !== item);
    if (bump) this.sim.bump();
  }
  sort() {
    this.items.sort((a, b) => a.startTicks - b.startTicks);
  }
}

export class Sequence {
  readonly sequenceID = `seq-${nextNodeId()}`;
  vTracks: Track[] = [];
  aTracks: Track[] = [];
  playheadTicks = 0;
  constructor(
    public name: string,
    public fps: number,
    private sim: PremiereSim,
    videoTracks = 3,
    audioTracks = 2,
  ) {
    for (let i = 0; i < videoTracks; i++) this.vTracks.push(new Track(`Video ${i + 1}`, 'video', sim));
    for (let i = 0; i < audioTracks; i++) this.aTracks.push(new Track(`Audio ${i + 1}`, 'audio', sim));
  }
  get timebase() {
    return String(Math.round(TPS / this.fps));
  }
  get videoTracks() {
    return collection(this.vTracks);
  }
  get audioTracks() {
    return collection(this.aTracks);
  }
  get end() {
    return Time.of(Math.max(0, ...this.allItems().map((i) => i.endTicks)));
  }
  allItems(): TrackItem[] {
    return [...this.vTracks, ...this.aTracks].flatMap((t) => t.items);
  }
  getSelection(): TrackItem[] {
    return this.allItems().filter((i) => i.isSelected());
  }
  getPlayerPosition() {
    return Time.of(this.playheadTicks);
  }
  setPlayerPosition(ticks: string | number) {
    this.playheadTicks = Number(ticks);
    this.sim.bump();
  }
  addVideoTracks(n: number) {
    for (let i = 0; i < n; i++) this.vTracks.push(new Track(`Video ${this.vTracks.length + 1}`, 'video', this.sim));
    this.sim.bump();
  }
}

/* ------------------------------ QE DOM ------------------------------ */

interface QEEffect {
  name: string;
  matchName: string;
  kind: EffectDef['kind'];
}

class QETrackItem {
  readonly type: 'Clip' | 'Empty';
  constructor(
    private sim: PremiereSim,
    private item: TrackItem | null,
    private gapStart = 0,
    private gapEnd = 0,
  ) {
    this.type = item ? 'Clip' : 'Empty';
  }
  get name() {
    return this.item?.name ?? '';
  }
  get start() {
    const t = this.item ? this.item.startTicks : this.gapStart;
    return { ticks: String(t), secs: String(t / TPS) };
  }
  get end() {
    const t = this.item ? this.item.endTicks : this.gapEnd;
    return { ticks: String(t), secs: String(t / TPS) };
  }
  private def(fx: QEEffect): EffectDef {
    const def = EFFECT_DEFS.find((d) => d.matchName === fx.matchName && d.name === fx.name);
    if (!def) throw new Error(`Unknown QE effect ${fx.name}`);
    return def;
  }
  addVideoEffect(fx: QEEffect) {
    if (!this.item) throw new Error('Cannot add an effect to an empty track item');
    if (fx.kind !== 'video-effect') throw new Error('Not a video effect');
    this.item.addComponent(this.def(fx));
    this.sim.log.push(`addVideoEffect ${fx.name} → ${this.item.name}`);
    return true;
  }
  addAudioEffect(fx: QEEffect) {
    if (!this.item) throw new Error('Cannot add an effect to an empty track item');
    if (fx.kind !== 'audio-effect') throw new Error('Not an audio effect');
    this.item.addComponent(this.def(fx));
    this.sim.log.push(`addAudioEffect ${fx.name} → ${this.item.name}`);
    return true;
  }
  addTransition(fx: QEEffect, atStart: boolean, duration: string, _offset?: string, _alignment?: number, _single?: boolean, _alignToVideo?: boolean) {
    if (!this.item) throw new Error('Cannot add a transition to an empty track item');
    const wantAudio = fx.kind === 'audio-transition';
    if (wantAudio !== (this.item.track.type === 'audio')) throw new Error('Transition / track type mismatch');
    const seq = this.sim.app.project.activeSequence;
    const parts = duration.split(/[:;]/).map(Number);
    const fps = seq ? seq.fps : 24;
    const frames = parts.length === 4 ? ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * Math.round(fps) + parts[3] : 24;
    const rec: TransitionRecord = {
      name: fx.name,
      matchName: fx.matchName,
      atTicks: atStart ? this.item.startTicks : this.item.endTicks,
      durationTicks: (frames / fps) * TPS,
      clipName: this.item.name,
      atStart,
    };
    this.item.track.transitionList.push(rec);
    this.sim.log.push(`addTransition ${fx.name} ${atStart ? 'start' : 'end'} → ${this.item.name}`);
    this.sim.bump();
    return true;
  }
  removeEffects() {
    return false;
  }
}

class QETrack {
  constructor(
    private sim: PremiereSim,
    private track: Track,
  ) {}
  private list(): QETrackItem[] {
    const out: QETrackItem[] = [];
    let cursor = 0;
    for (const it of this.track.items) {
      if (it.startTicks > cursor) out.push(new QETrackItem(this.sim, null, cursor, it.startTicks));
      out.push(new QETrackItem(this.sim, it));
      cursor = it.endTicks;
    }
    return out;
  }
  get numItems() {
    return this.list().length;
  }
  getItemAt(i: number) {
    return this.list()[i];
  }
}

class QESequence {
  constructor(
    private sim: PremiereSim,
    private seq: Sequence,
  ) {}
  get numVideoTracks() {
    return this.seq.vTracks.length;
  }
  get numAudioTracks() {
    return this.seq.aTracks.length;
  }
  getVideoTrackAt(i: number) {
    const t = this.seq.vTracks[i];
    return t ? new QETrack(this.sim, t) : null;
  }
  getAudioTrackAt(i: number) {
    const t = this.seq.aTracks[i];
    return t ? new QETrack(this.sim, t) : null;
  }
  addTracks(numVideo: number, _videoIndex?: number, _numAudio?: number) {
    this.seq.addVideoTracks(numVideo);
    this.sim.log.push(`addTracks +${numVideo}V`);
    return true;
  }
}

/* ------------------------------ App ------------------------------ */

export class PremiereSim {
  version = 0;
  log: string[] = [];
  events: { message: string; level: string }[] = [];
  private listeners = new Set<() => void>();
  qeEnabled = false;
  projectSelection: ProjectItem[] = [];
  readonly global: Record<string, unknown> = {};

  readonly app: {
    version: string;
    project: { name: string; activeSequence: Sequence | null; rootItem: ProjectItem; sequences: Sequence[] };
    enableQE: () => boolean;
    getCurrentProjectViewSelection: () => ProjectItem[];
    setSDKEventMessage: (message: string, level: string) => boolean;
  };

  readonly qe: {
    project: {
      getActiveSequence: () => QESequence | null;
      getVideoEffectByName: (name: string, isMatchName?: boolean) => QEEffect | undefined;
      getAudioEffectByName: (name: string, isMatchName?: boolean) => QEEffect | undefined;
      getVideoTransitionByName: (name: string, isMatchName?: boolean) => QEEffect | undefined;
      getAudioTransitionByName: (name: string, isMatchName?: boolean) => QEEffect | undefined;
      getVideoEffectList: () => string[];
      getAudioEffectList: () => string[];
      getVideoTransitionList: () => string[];
      getAudioTransitionList: () => string[];
    };
  };

  readonly $ = { global: this.global, writeln: (..._a: unknown[]) => undefined };

  constructor(projectName = 'Mock_Project.prproj') {
    const root = new ProjectItem('Root', 3, null);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const sim = this;
    this.app = {
      version: '25.1.0',
      project: { name: projectName, activeSequence: null, rootItem: root, sequences: [] },
      enableQE: () => {
        sim.qeEnabled = true;
        return true;
      },
      getCurrentProjectViewSelection: () => [...sim.projectSelection],
      setSDKEventMessage: (message: string, level: string) => {
        sim.events.push({ message, level });
        return true;
      },
    };
    const lookup = (kind: EffectDef['kind']) => (name: string, isMatchName?: boolean) => {
      if (!sim.qeEnabled) throw new Error('QE DOM not enabled — call app.enableQE() first');
      const d = EFFECT_DEFS.find((e) => e.kind === kind && (isMatchName ? e.matchName === name : e.name === name));
      return d ? { name: d.name, matchName: d.matchName, kind: d.kind } : undefined;
    };
    const names = (kind: EffectDef['kind']) => () => EFFECT_DEFS.filter((e) => e.kind === kind).map((e) => e.name);
    this.qe = {
      project: {
        getActiveSequence: () => {
          const s = sim.app.project.activeSequence;
          return s ? new QESequence(sim, s) : null;
        },
        getVideoEffectByName: lookup('video-effect'),
        getAudioEffectByName: lookup('audio-effect'),
        getVideoTransitionByName: lookup('video-transition'),
        getAudioTransitionByName: lookup('audio-transition'),
        getVideoEffectList: names('video-effect'),
        getAudioEffectList: names('audio-effect'),
        getVideoTransitionList: names('video-transition'),
        getAudioTransitionList: () => [...names('audio-transition')(), ...MOCK_THIRD_PARTY.audioTransitions],
      },
    };
  }

  get sequence(): Sequence | null {
    return this.app.project.activeSequence;
  }

  createSequence(name: string, fps: number, videoTracks = 3, audioTracks = 2): Sequence {
    const s = new Sequence(name, fps, this, videoTracks, audioTracks);
    this.app.project.sequences.push(s);
    this.app.project.activeSequence = s;
    this.bump();
    return s;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = () => this.version;

  bump() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  clearSelection() {
    for (const it of this.sequence?.allItems() ?? []) it.setSelected(false);
  }
}
