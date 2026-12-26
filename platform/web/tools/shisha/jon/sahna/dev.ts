import { BeastPainter, OVER } from '../../../../src/ui/beastPaint';
import { bones, poseAt } from '../../../../src/engine/beastPose';
import { RIGS } from '../../../../src/ui/beastRig';
import { life } from '../../../../src/ui/beast';
(window as any).B = { BeastPainter, OVER, RIGS, bones, poseAt, life };
