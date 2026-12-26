// Buqa va ayiqning hayoti: yugurib kiradi, to'xtab salom beradi, keyin nafas olib turadi va navbat bilan ish qiladi (beastPose ACTS).
import { RIGS, type BeastKind } from '../ui/beastRig';
import { ACT_S, REST_S, blend, bones, idleAct, poseAt, type Act, type Pose } from './beastPose';
import { GAZE_S, REACT_GAP_S, WAIT_S, clamp, smooth, type Life } from './life';

const ENTER_S = 1.25;
const LEAVE_S = 0.95;         // kirish muvaffaqiyatli: oldinga yugurib chiqadi, to'xtab shox otadi
const FOLLOW = 17;            // holat yangisiga shu tezlikda yetib oladi (1/s)
const STRIDES: Record<BeastKind, number> = { bull: 3.4, bear: 2.3 };
const HELLO: Record<BeastKind, Act> = { bull: 'toss', bear: 'swipe' };

/** `from` — necha px o'ngdan yugurib kiradi; 0 — joyida turibdi. */
export function animal(kind: BeastKind, from: number): Life {
  const place = { x: 0, y: 0, scale: 1, alpha: 1 }, mats = new Float32Array(Object.keys(RIGS[kind]).length * 12);
  let t = from ? 0 : WAIT_S + ENTER_S, pose: Pose | null = null, act: Act | null = null, u = 0, lastReact = -9, gaze = 0, gazeTo = 0, gazeAt = 0, gone = 0, cheered = false;
  const start = (a: Act) => { act = a; u = 0; };
  return {
    mats, place,
    get busy() { return !!act || gone > 0 || t < WAIT_S + ENTER_S; },
    step(dt, box, run) {
      t += dt;
      const e = from ? clamp((t - WAIT_S) / ENTER_S, 0, 1) : 1, went = 1 - (1 - e) ** 2.2, left = 1 - went, hello = ACT_S[HELLO[kind]];
      gone = run ? gone + dt : 0;
      if (!run) cheered = false;
      else if (!cheered && gone > LEAVE_S * 0.8) { cheered = true; start(HELLO[kind]); }
      const idle = t - WAIT_S - ENTER_S;
      if (act) { u += dt / ACT_S[act]; if (u >= 1) act = null; } else if (from && e > 0.84 && lastReact < 0) { start(HELLO[kind]); lastReact = 0; }
      const own = act ? { act, u } : idle > hello ? idleAct(kind, idle - (from ? hello - REST_S * 0.4 : 0)) : { act: null, u: 0 };
      if (t > gazeAt) gazeTo = 0;
      gaze += (gazeTo - gaze) * (1 - Math.exp(-dt * 5));
      const gallop = Math.max(run ? 1 - smooth(LEAVE_S * 0.7, LEAVE_S * 1.1, gone) : 0, 1 - smooth(0.60, 0.92, e));
      const want = poseAt(kind, { t, run: gallop, stride: went * STRIDES[kind] + Math.min(gone, LEAVE_S * 1.1) * 2.9, ...own, gaze, brake: from ? smooth(0.56, 0.78, e) * (1 - smooth(0.84, 1, e)) : 0 });
      pose = pose ? blend(pose, want, 1 - Math.exp(-dt * FOLLOW)) : want;
      bones(RIGS[kind], pose, mats);
      place.x = from * left;
      place.y = -box * 0.16 * left;
      place.scale = 1 - 0.2 * left;
      place.alpha = from ? smooth(0, 0.16, e) : 1;
    },
    poke(to) {
      gazeTo = to;
      gazeAt = t + GAZE_S;
      if (t < WAIT_S + ENTER_S || t - lastReact < REACT_GAP_S) return;
      start(HELLO[kind]);
      lastReact = t;
    },
  };
}
