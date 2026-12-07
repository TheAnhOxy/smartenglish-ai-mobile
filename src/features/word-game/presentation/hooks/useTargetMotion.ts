import { useCallback } from 'react';
import { useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';

/**
 * Chuyển động "trôi trong không trọng lực" của các mục tiêu, chạy hoàn toàn trên UI thread:
 *  - mỗi mục tiêu có vận tốc riêng (drift) + dao động sin/cos riêng (pha, tần số khác nhau)
 *  - đẩy nhẹ khi hai mục tiêu tiến gần nhau (giữ khoảng cách an toàn, không chồng lên nhau)
 *  - gần biên thì đổi hướng mềm, không bật nảy đột ngột; luôn kẹp trong vùng chơi
 * Không dùng React state cho tọa độ → không re-render màn hình mỗi khung hình.
 */
export interface Bodies {
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  /** Vị trí hiển thị thực tế (đã cộng dao động) — dùng cho vẽ, chạm và ngắm bắn. */
  rx: number[];
  ry: number[];
  phase: number[];
  freq: number[];
  /** 1 = đứng yên (bị khóa mục tiêu / đã trúng). */
  frozen: number[];
  t: number;
}

export interface Arena {
  w: number;
  h: number;
}

const empty = (): Bodies => ({ x: [], y: [], vx: [], vy: [], rx: [], ry: [], phase: [], freq: [], frozen: [], t: 0 });

// Bố cục mẫu (tỉ lệ trong vùng an toàn), cân bằng hai bên — mỗi câu lật/lệch ngẫu nhiên nên vị trí luôn khác
const LAYOUTS: Record<number, Array<[number, number]>> = {
  3: [[0.08, 0.12], [0.92, 0.32], [0.38, 0.92]],
  4: [[0.06, 0.08], [0.94, 0.22], [0.1, 0.88], [0.9, 0.94]],
  5: [[0.04, 0.04], [0.96, 0.1], [0.5, 0.5], [0.06, 0.94], [0.94, 0.96]],
};

const minGap = (pts: Array<[number, number]>) => {
  let g = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) g = Math.min(g, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
  return g;
};

/** Rải mục tiêu cân bằng, đủ xa nhau, không vượt vùng chơi (tính cả biên dao động). */
export const spawnBodies = (count: number, radius: number, arena: Arena, speed: number, wobble: number): Bodies => {
  const margin = radius + wobble + 6;
  const minDist = radius * 2 + wobble * 2 + 14;
  const usableW = Math.max(1, arena.w - margin * 2);
  const usableH = Math.max(1, arena.h - margin * 2);
  const toPx = ([fx, fy]: [number, number]): [number, number] => [margin + fx * usableW, margin + fy * usableH];

  let best: Array<[number, number]> = [];
  let bestGap = -1;
  const template = LAYOUTS[count];
  for (let attempt = 0; attempt < 60; attempt++) {
    let pts: Array<[number, number]>;
    if (template && attempt < 40) {
      const flipX = Math.random() < 0.5;
      const flipY = Math.random() < 0.5;
      const jitter = attempt < 20 ? 0.08 : 0.03;
      pts = template.map(([fx, fy]) => {
        const x = Math.min(1, Math.max(0, (flipX ? 1 - fx : fx) + (Math.random() - 0.5) * jitter * 2));
        const y = Math.min(1, Math.max(0, (flipY ? 1 - fy : fy) + (Math.random() - 0.5) * jitter * 2));
        return toPx([x, y]);
      });
    } else {
      pts = Array.from({ length: count }, () => toPx([Math.random(), Math.random()]));
    }
    const gap = count > 1 ? minGap(pts) : Infinity;
    if (gap > bestGap) {
      bestGap = gap;
      best = pts;
    }
    if (gap >= minDist) break;
  }
  // Xáo thứ tự để vị trí không gắn với thứ tự đáp án
  for (let i = best.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [best[i], best[j]] = [best[j], best[i]];
  }

  const out = empty();
  for (const [px, py] of best) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.75 + Math.random() * 0.5);
    out.x.push(px);
    out.y.push(py);
    out.vx.push(Math.cos(angle) * v);
    out.vy.push(Math.sin(angle) * v);
    // vị trí hiển thị khớp công thức dao động tại t = 0 → khung hình đầu không bị nhảy
    const phase = Math.random() * Math.PI * 2;
    out.rx.push(px + Math.sin(phase) * wobble);
    out.ry.push(py + Math.cos(phase * 1.3) * wobble * 0.75);
    out.phase.push(phase);
    out.freq.push(0.75 + Math.random() * 0.6);
    out.frozen.push(0);
  }
  return out;
};


/** Một bước chuyển động (worklet thuần, dùng chung cho UI thread và test mô phỏng). */
export const stepBodies = (b: Bodies, dt: number, r: number, w: number, h: number, speed: number, wobble: number, cycle: number): Bodies => {
  'worklet';
  const n = b.x.length;
  if (n === 0 || w <= 0) return b;
  b.t += dt;
  const margin = r + wobble + 4;
  // Khoảng cách tâm tối thiểu tính cả biên dao động của hai mục tiêu → vùng hiển thị/chạm không chồng nhau
  const minDist = r * 2 + wobble * 2 + 10;
  const omega = (Math.PI * 2) / cycle;

  for (let i = 0; i < n; i++) {
    if (b.frozen[i] === 1) continue;
    // Tách nhau khi quá gần (lực đẩy mềm + chỉnh vị trí nhẹ, không giật)
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dx = b.x[i] - b.x[j];
      const dy = b.y[i] - b.y[j];
      const d = Math.max(0.001, Math.sqrt(dx * dx + dy * dy));
      if (d < minDist + 24) {
        const push = (minDist + 24 - d) / (minDist + 24);
        b.vx[i] += (dx / d) * push * speed * 3 * dt;
        b.vy[i] += (dy / d) * push * speed * 3 * dt;
        if (d < minDist) {
          // chỉnh vị trí tối đa 1.2px mỗi khung hình để không giật
          const corr = Math.min(1.2, (minDist - d) * 0.12);
          b.x[i] += (dx / d) * corr;
          b.y[i] += (dy / d) * corr;
        }
      }
    }
    // Biên: lái về phía trong khi tới gần mép
    if (b.x[i] < margin + 20) b.vx[i] += (margin + 20 - b.x[i]) * 0.9 * dt;
    if (b.x[i] > w - margin - 20) b.vx[i] -= (b.x[i] - (w - margin - 20)) * 0.9 * dt;
    if (b.y[i] < margin + 20) b.vy[i] += (margin + 20 - b.y[i]) * 0.9 * dt;
    if (b.y[i] > h - margin - 20) b.vy[i] -= (b.y[i] - (h - margin - 20)) * 0.9 * dt;
    // Giữ tốc độ quanh mức chuẩn của cụm trình độ
    const s = Math.max(0.001, Math.sqrt(b.vx[i] * b.vx[i] + b.vy[i] * b.vy[i]));
    const k = 1 + (speed / s - 1) * Math.min(1, dt * 1.5);
    b.vx[i] *= k;
    b.vy[i] *= k;

    b.x[i] = Math.min(w - margin, Math.max(margin, b.x[i] + b.vx[i] * dt));
    b.y[i] = Math.min(h - margin, Math.max(margin, b.y[i] + b.vy[i] * dt));
    const ph = b.phase[i];
    const f = b.freq[i];
    b.rx[i] = b.x[i] + Math.sin(b.t * omega * f + ph) * wobble;
    b.ry[i] = b.y[i] + Math.cos(b.t * omega * f * 0.8 + ph * 1.3) * wobble * 0.75;
  }
  return b;
};

interface MotionOptions {
  radius: SharedValue<number>;
  arena: SharedValue<Arena>;
  speed: number;
  wobble: number;
  cycle: number;
  /** 1 = đang chạy, 0 = dừng (tạm dừng / đang hiện phản hồi). */
  running: SharedValue<number>;
}

export const useTargetMotion = ({ radius, arena, speed, wobble, cycle, running }: MotionOptions) => {
  const bodies = useSharedValue<Bodies>(empty());

  useFrameCallback((frame) => {
    'worklet';
    if (running.value !== 1) return;
    const dt = Math.min(0.05, (frame.timeSincePreviousFrame ?? 16) / 1000);
    const r = radius.value;
    const { w, h } = arena.value;
    bodies.modify((b) => {
      'worklet';
      return stepBodies(b, dt, r, w, h, speed, wobble, cycle);
    });
  });

  const spawn = useCallback(
    (count: number) => {
      bodies.value = spawnBodies(count, radius.value, arena.value, speed, wobble);
    },
    [bodies, radius, arena, speed, wobble],
  );

  return { bodies, spawn };
};
