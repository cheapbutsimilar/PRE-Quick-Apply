import { PremiereSim, ProjectItem, TPS } from './premiereDom';

export interface DemoProject {
  sim: PremiereSim;
  media: Record<'plateA' | 'vfxA' | 'plateB' | 'vfxB' | 'score' | 'adjustment', ProjectItem>;
}

const sec = (s: number) => s * TPS;

/**
 * A small VFX-review scenario:
 *   V2  [ SH010_comp_v002 ]  ← delivered VFX, dropped roughly (misaligned, selected)
 *   V1  [ SH010_plate ][ SH020_plate ]
 *   A1  [ SH010_plate ][ SH020_plate ]
 *   A2  [ temp_score ...................... ]
 * Bin "VFX Deliveries" also holds SH020_comp_v001 (for the Project-panel workflow).
 */
export function createDemoProject(): DemoProject {
  const sim = new PremiereSim('SQ010_Review.prproj');
  const media = {
    plateA: new ProjectItem('SH010_plate.mov', 1, { key: 'plate-a', durationTicks: sec(6), hasVideo: true, hasAudio: true }),
    vfxA: new ProjectItem('SH010_comp_v002.mov', 1, { key: 'vfx-a', durationTicks: sec(6), hasVideo: true, hasAudio: false }),
    plateB: new ProjectItem('SH020_plate.mov', 1, { key: 'plate-b', durationTicks: sec(5), hasVideo: true, hasAudio: true }),
    vfxB: new ProjectItem('SH020_comp_v001.mov', 1, { key: 'vfx-b', durationTicks: sec(5), hasVideo: true, hasAudio: false }),
    score: new ProjectItem('temp_score.wav', 1, { key: 'audio', durationTicks: sec(12), hasVideo: false, hasAudio: true }),
    adjustment: new ProjectItem('Adjustment Layer', 1, null, true),
  };
  const plates = new ProjectItem('Plates', 2, null).add(media.plateA, media.plateB);
  const deliveries = new ProjectItem('VFX Deliveries', 2, null).add(media.vfxA, media.vfxB);
  sim.app.project.rootItem.add(plates, deliveries, media.score, media.adjustment);

  const seq = sim.createSequence('SQ010_edit_v12', 24, 3, 2);
  const [v1, v2] = seq.vTracks;
  const [a1, a2] = seq.aTracks;
  v1.place(media.plateA, 0, sec(5), sec(0.5));
  v1.place(media.plateB, sec(5), sec(4), sec(0.5));
  a1.place(media.plateA, 0, sec(5), sec(0.5));
  a1.place(media.plateB, sec(5), sec(4), sec(0.5));
  a2.place(media.score, 0, sec(9));
  const dropped = v2.place(media.vfxA, sec(1.25), sec(5), sec(0.5));
  v1.setTargeted(true);
  a1.setTargeted(true);
  seq.playheadTicks = sec(2.5);
  dropped.setSelected(true);
  sim.projectSelection = [media.vfxB];
  sim.log = [];
  return { sim, media };
}
