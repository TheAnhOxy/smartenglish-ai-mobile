jest.mock('react-native-reanimated', () => ({ useFrameCallback: jest.fn(), useSharedValue: jest.fn() }));

import { MOTION } from '../../gameTheme';
import { spawnBodies, stepBodies } from '../useTargetMotion';

const ARENA = { w: 390, h: 420 };
const R = 52;

const minPairDistance = (xs: number[], ys: number[]) => {
  let m = Infinity;
  for (let i = 0; i < xs.length; i++)
    for (let j = i + 1; j < xs.length; j++) m = Math.min(m, Math.hypot(xs[i] - xs[j], ys[i] - ys[j]));
  return m;
};

describe('mục tiêu: xuất hiện và bay', () => {
  it.each([3, 4, 5])('%i mục tiêu xuất hiện trong vùng chơi, không chồng nhau', (n) => {
    for (let run = 0; run < 40; run++) {
      const b = spawnBodies(n, R, ARENA, 20, 10);
      expect(b.x).toHaveLength(n);
      for (let i = 0; i < n; i++) {
        expect(b.x[i]).toBeGreaterThanOrEqual(R);
        expect(b.x[i]).toBeLessThanOrEqual(ARENA.w - R);
        expect(b.y[i]).toBeGreaterThanOrEqual(R);
        expect(b.y[i]).toBeLessThanOrEqual(ARENA.h - R);
      }
      expect(minPairDistance(b.x, b.y)).toBeGreaterThan(R * 2);
    }
  });

  it.each([
    ['beginner', 3],
    ['intermediate', 4],
    ['advanced', 5],
  ] as const)('%s: bay 30 giây vẫn trong vùng chơi, thực sự di chuyển, không chồng nhau', (key, n) => {
    const m = MOTION[key];
    const b = spawnBodies(n, R, ARENA, m.speed, m.wobble);
    const startX = [...b.x];
    let worst = Infinity;
    let travelled = 0;
    for (let f = 0; f < 30 * 60; f++) {
      const px = [...b.rx];
      const py = [...b.ry];
      stepBodies(b, 1 / 60, R, ARENA.w, ARENA.h, m.speed, m.wobble, m.cycle);
      for (let i = 0; i < n; i++) {
        // không "teleport": mỗi khung hình chỉ dịch chuyển vài pixel
        expect(Math.hypot(b.rx[i] - px[i], b.ry[i] - py[i])).toBeLessThan(6);
        expect(b.rx[i] - R).toBeGreaterThanOrEqual(-0.5);
        expect(b.rx[i] + R).toBeLessThanOrEqual(ARENA.w + 0.5);
        expect(b.ry[i] - R).toBeGreaterThanOrEqual(-0.5);
        expect(b.ry[i] + R).toBeLessThanOrEqual(ARENA.h + 0.5);
      }
      if (f > 30) worst = Math.min(worst, minPairDistance(b.rx, b.ry));
    }
    for (let i = 0; i < n; i++) travelled = Math.max(travelled, Math.abs(b.x[i] - startX[i]));
    expect(travelled).toBeGreaterThan(20);
    // hai mục tiêu không bao giờ đè lên nhau
    expect(worst).toBeGreaterThan(R * 2);
  });

  it('mục tiêu bị khóa đứng yên', () => {
    const b = spawnBodies(4, R, ARENA, 20, 10);
    b.frozen[2] = 1;
    const x = b.rx[2];
    const y = b.ry[2];
    for (let f = 0; f < 120; f++) stepBodies(b, 1 / 60, R, ARENA.w, ARENA.h, 20, 10, 5);
    expect(b.rx[2]).toBe(x);
    expect(b.ry[2]).toBe(y);
  });
});
