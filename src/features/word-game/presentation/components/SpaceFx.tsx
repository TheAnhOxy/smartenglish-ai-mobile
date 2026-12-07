import React, { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient as ExpoGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { NEON } from '../gameTheme';

// ---------------------------------------------------------------------------
// Nền vũ trụ 4 lớp: không gian sâu + tinh vân → sao xa (lấp lánh) → bụi gần (trôi, thị sai) → hiệu ứng game
// ---------------------------------------------------------------------------

const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

const DeepSpace = memo(({ width, height }: { width: number; height: number }) => (
  <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
    <Defs>
      <RadialGradient id="neb-a" cx="22%" cy="28%" r="55%">
        <Stop offset="0" stopColor="#6D28D9" stopOpacity="0.32" />
        <Stop offset="1" stopColor="#6D28D9" stopOpacity="0" />
      </RadialGradient>
      <RadialGradient id="neb-b" cx="82%" cy="62%" r="55%">
        <Stop offset="0" stopColor="#0EA5E9" stopOpacity="0.2" />
        <Stop offset="1" stopColor="#0EA5E9" stopOpacity="0" />
      </RadialGradient>
      <RadialGradient id="planet" cx="35%" cy="30%" r="70%">
        <Stop offset="0" stopColor="#818CF8" stopOpacity="0.55" />
        <Stop offset="1" stopColor="#1E1B4B" stopOpacity="0.35" />
      </RadialGradient>
      <LinearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#1B1F45" stopOpacity="0.9" />
        <Stop offset="1" stopColor={NEON.deep} />
      </LinearGradient>
    </Defs>
    <Ellipse cx={width * 0.22} cy={height * 0.28} rx={width * 0.7} ry={height * 0.35} fill="url(#neb-a)" />
    <Ellipse cx={width * 0.82} cy={height * 0.62} rx={width * 0.7} ry={height * 0.4} fill="url(#neb-b)" />
    {/* Hành tinh ở xa */}
    <Circle cx={width * 0.86} cy={height * 0.12} r={Math.min(width, height) * 0.09} fill="url(#planet)" />
    <Ellipse
      cx={width * 0.86}
      cy={height * 0.12}
      rx={Math.min(width, height) * 0.15}
      ry={Math.min(width, height) * 0.03}
      fill="none"
      stroke="#A5B4FC"
      strokeOpacity={0.25}
      strokeWidth={1.2}
    />
    {/* Sao xa (tĩnh) */}
    {Array.from({ length: 70 }, (_, i) => (
      <Circle key={i} cx={rand(i) * width} cy={rand(i + 100) * height} r={rand(i + 200) < 0.9 ? 0.6 : 1.2} fill="#CBD5F5" opacity={0.2 + rand(i + 300) * 0.5} />
    ))}
    {/* Đường năng lượng mờ */}
    <Path d={`M0,${height * 0.42} Q${width * 0.5},${height * 0.32} ${width},${height * 0.46}`} stroke={NEON.purple} strokeOpacity={0.08} strokeWidth={1.2} fill="none" />
    <Path d={`M0,${height * 0.58} Q${width * 0.45},${height * 0.7} ${width},${height * 0.55}`} stroke={NEON.cyan} strokeOpacity={0.06} strokeWidth={1.2} fill="none" />
    {/* Địa hình mờ ở đáy */}
    <Path
      d={`M0,${height} L0,${height - 34} Q${width * 0.18},${height - 58} ${width * 0.32},${height - 40} T${width * 0.62},${height - 46} T${width},${height - 30} L${width},${height} Z`}
      fill="url(#ground)"
      opacity={0.8}
    />
  </Svg>
));
DeepSpace.displayName = 'DeepSpace';

const TwinkleStar = memo(({ x, y, delay, active }: { x: number; y: number; delay: number; active: boolean }) => {
  const t = useSharedValue(0.3);
  useEffect(() => {
    if (!active) return;
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 1300 }), withTiming(0.3, { duration: 1600 })), -1));
    return () => cancelAnimation(t);
  }, [active, delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 0.7 + t.value * 0.5 }] }));
  return <Animated.View style={[styles.star, { left: x, top: y, backgroundColor: '#FFFFFF' }, style]} />;
});
TwinkleStar.displayName = 'TwinkleStar';

const Dust = memo(({ x, height, size, duration, delay, active }: { x: number; height: number; size: number; duration: number; delay: number; active: boolean }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(t);
  }, [active, delay, duration, t]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -20 + t.value * (height + 40) }],
    opacity: interpolate(t.value, [0, 0.1, 0.9, 1], [0, 0.6, 0.6, 0]),
  }));
  return <Animated.View style={[styles.dust, { left: x, width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(199, 210, 254, 0.7)' }, style]} />;
});
Dust.displayName = 'Dust';

/** Toàn bộ nền vũ trụ. `active=false` (tạm dừng / giảm chuyển động) thì đứng yên. */
export const SpaceBackground = memo(({ width, height, active, reduced }: { width: number; height: number; active: boolean; reduced: boolean }) => {
  const twinkles = useMemo(() => Array.from({ length: 10 }, (_, i) => ({ x: rand(i + 500) * width, y: rand(i + 600) * height * 0.9, delay: i * 330 })), [width, height]);
  const dust = useMemo(
    () => Array.from({ length: 14 }, (_, i) => ({ x: rand(i + 700) * width, size: 1.5 + rand(i + 800) * 2.5, duration: 9000 + rand(i + 900) * 9000, delay: rand(i + 1000) * 8000 })),
    [width, height],
  );
  const anim = active && !reduced;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <ExpoGradient colors={[NEON.deep, NEON.bg, NEON.bgSoft]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {width > 0 ? <DeepSpace width={width} height={height} /> : null}
      {width > 0 && !reduced ? twinkles.map((s, i) => <TwinkleStar key={i} {...s} active={anim} />) : null}
      {width > 0 && !reduced ? dust.map((d, i) => <Dust key={i} {...d} height={height} active={anim} />) : null}
    </View>
  );
});
SpaceBackground.displayName = 'SpaceBackground';

// ---------------------------------------------------------------------------
// Tia laser: đầu đạn đi từ nòng tới mục tiêu, kéo theo vệt sáng
// ---------------------------------------------------------------------------

export interface LaserShared {
  fromX: SharedValue<number>;
  fromY: SharedValue<number>;
  toX: SharedValue<number>;
  toY: SharedValue<number>;
  progress: SharedValue<number>;
  opacity: SharedValue<number>;
  color: string;
}

export const LaserProjectile = ({ fromX, fromY, toX, toY, progress, opacity, color }: LaserShared) => {
  const beam = useAnimatedStyle(() => {
    const hx = fromX.value + (toX.value - fromX.value) * progress.value;
    const hy = fromY.value + (toY.value - fromY.value) * progress.value;
    // Vệt sáng dài tối đa 140px phía sau đầu đạn
    const tail = Math.max(0, progress.value - 0.55);
    const sx = fromX.value + (toX.value - fromX.value) * tail;
    const sy = fromY.value + (toY.value - fromY.value) * tail;
    const len = Math.hypot(hx - sx, hy - sy);
    const ang = Math.atan2(hy - sy, hx - sx);
    return {
      opacity: opacity.value,
      width: len,
      transform: [{ translateX: (sx + hx) / 2 - len / 2 }, { translateY: (sy + hy) / 2 - 3 }, { rotate: `${ang}rad` }],
    };
  });
  const head = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: fromX.value + (toX.value - fromX.value) * progress.value - 10 },
      { translateY: fromY.value + (toY.value - fromY.value) * progress.value - 10 },
    ],
  }));
  const flash = useAnimatedStyle(() => ({
    opacity: opacity.value * interpolate(progress.value, [0, 0.25, 1], [1, 0, 0]),
    transform: [{ translateX: fromX.value - 16 }, { translateY: fromY.value - 16 }, { scale: 0.6 + (1 - progress.value) * 0.6 }],
  }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.beam, beam]}>
        <ExpoGradient colors={['transparent', color, '#FFFFFF']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.head, head]}>
        <View style={[styles.headGlow, { backgroundColor: color }]} />
        <View style={[styles.headCore, { backgroundColor: '#FFFFFF' }]} />
      </Animated.View>
      {/* Chớp sáng đầu nòng */}
      <Animated.View pointerEvents="none" style={[styles.muzzle, { borderColor: color, backgroundColor: 'rgba(255,255,255,0.35)' }, flash]} />
    </>
  );
};

// ---------------------------------------------------------------------------
// Nổ năng lượng: sóng xung kích + vòng mở rộng + hạt bắn ra (giới hạn 16 hạt)
// ---------------------------------------------------------------------------

export const ExplosionEffect = memo(({ x, y, size, color, reduced }: { x: number; y: number; size: number; color: string; reduced: boolean }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) });
  }, [t]);
  const particles = useMemo(
    () =>
      Array.from({ length: reduced ? 0 : 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2 + Math.random() * 0.35;
        const d = size * (0.55 + Math.random() * 0.55);
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, s: 3 + Math.random() * 4 };
      }),
    [size, reduced],
  );
  const shock = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 1], [0, 0.95, 0]),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.3, 2.1]) }],
  }));
  const core = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.12, 0.5], [0, 1, 0]),
    transform: [{ scale: interpolate(t.value, [0, 0.5], [0.4, 1.3]) }],
  }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size }, core]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="boom" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
              <Stop offset="0.35" stopColor={color} stopOpacity="0.85" />
              <Stop offset="1" stopColor={color} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={50} cy={50} r={50} fill="url(#boom)" />
        </Svg>
      </Animated.View>
      <Animated.View
        style={[
          { position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: color },
          shock,
        ]}
      />
      {particles.map((p, i) => (
        <Particle key={i} t={t} x={x} y={y} {...p} color={color} />
      ))}
    </View>
  );
});
ExplosionEffect.displayName = 'ExplosionEffect';

const Particle = ({ t, x, y, dx, dy, s, color }: { t: SharedValue<number>; x: number; y: number; dx: number; dy: number; s: number; color: string }) => {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.15, 1], [0, 1, 0]),
    transform: [{ translateX: dx * t.value }, { translateY: dy * t.value }, { scale: 1 - t.value * 0.6 }],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: x - s / 2, top: y - s / 2, width: s, height: s, borderRadius: s / 2, backgroundColor: color, shadowColor: color, shadowOpacity: 1, shadowRadius: 4 },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  star: { position: 'absolute', width: 3, height: 3, borderRadius: 1.5 },
  dust: { position: 'absolute', top: 0 },
  beam: { position: 'absolute', left: 0, top: 0, height: 6, borderRadius: 3, overflow: 'hidden' },
  head: { position: 'absolute', left: 0, top: 0, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  headGlow: { position: 'absolute', width: 20, height: 20, borderRadius: 10, opacity: 0.45 },
  headCore: { width: 8, height: 8, borderRadius: 4 },
  muzzle: { position: 'absolute', left: 0, top: 0, width: 32, height: 32, borderRadius: 16, borderWidth: 2 },
});
