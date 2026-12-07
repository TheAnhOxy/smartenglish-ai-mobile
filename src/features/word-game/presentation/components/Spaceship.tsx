import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';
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

/** Thân phi thuyền nhìn từ trên (mũi hướng lên): thân kim loại, cánh xuôi, buồng lái kính, lõi năng lượng, 2 nòng ở cánh. */
export const SpaceshipArt = memo(({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 120 120">
    <Defs>
      <LinearGradient id="ss-hull" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#3B4470" />
        <Stop offset="0.38" stopColor="#E2E8F0" />
        <Stop offset="0.55" stopColor="#A5B4CF" />
        <Stop offset="1" stopColor="#262C4D" />
      </LinearGradient>
      <LinearGradient id="ss-wing" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#8B95B8" />
        <Stop offset="1" stopColor="#252B4A" />
      </LinearGradient>
      <LinearGradient id="ss-glass" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#E0FBFF" />
        <Stop offset="0.45" stopColor={NEON.cyan} />
        <Stop offset="1" stopColor="#0E3A66" />
      </LinearGradient>
      <RadialGradient id="ss-core" cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset="0.4" stopColor={NEON.purple} />
        <Stop offset="1" stopColor="#3B0764" />
      </RadialGradient>
    </Defs>
    {/* Cánh xuôi */}
    <Path d="M60,46 L14,86 L16,94 L46,86 L60,78 Z" fill="url(#ss-wing)" />
    <Path d="M60,46 L106,86 L104,94 L74,86 L60,78 Z" fill="url(#ss-wing)" />
    <Path d="M60,50 L20,85 L46,82" fill="none" stroke={NEON.cyan} strokeOpacity={0.7} strokeWidth={1.4} />
    <Path d="M60,50 L100,85 L74,82" fill="none" stroke={NEON.cyan} strokeOpacity={0.7} strokeWidth={1.4} />
    {/* Nòng ở đầu cánh */}
    <Polygon points="17,64 21,64 22,88 16,88" fill="#CBD5E1" />
    <Polygon points="99,64 103,64 104,88 98,88" fill="#CBD5E1" />
    <Circle cx={19} cy={63} r={2.4} fill={NEON.cyan} />
    <Circle cx={101} cy={63} r={2.4} fill={NEON.cyan} />
    {/* Thân */}
    <Path d="M60,6 L70,34 L74,78 L68,100 L52,100 L46,78 L50,34 Z" fill="url(#ss-hull)" />
    <Path d="M60,6 L70,34 L74,78" fill="none" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={1} />
    <Path d="M53,60 L67,60 M52,72 L68,72" stroke="#1E2442" strokeWidth={1.2} />
    {/* Buồng lái */}
    <Path d="M60,22 L66,40 L60,50 L54,40 Z" fill="url(#ss-glass)" />
    <Path d="M60,24 L63,36 L58,34 Z" fill="#FFFFFF" opacity={0.6} />
    {/* Lõi năng lượng */}
    <Circle cx={60} cy={82} r={6.5} fill="url(#ss-core)" />
    <Circle cx={60} cy={82} r={9} fill="none" stroke={NEON.purple} strokeOpacity={0.6} strokeWidth={1.2} />
    {/* Ống xả */}
    <Ellipse cx={54} cy={101} rx={4} ry={2} fill="#0F1430" />
    <Ellipse cx={66} cy={101} rx={4} ry={2} fill="#0F1430" />
  </Svg>
));
SpaceshipArt.displayName = 'SpaceshipArt';

/** Lửa động cơ: hai luồng sáng cyan, co giãn theo nhịp. */
const EngineFlame = memo(({ size }: { size: number }) => (
  <Svg width={size} height={size * 0.5} viewBox="0 0 120 60">
    <Defs>
      <LinearGradient id="ef" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset="0.3" stopColor={NEON.cyan} />
        <Stop offset="1" stopColor={NEON.blue} stopOpacity="0" />
      </LinearGradient>
    </Defs>
    <Path d="M50,0 Q54,30 54,46 Q54,30 58,0 Z" fill="url(#ef)" />
    <Path d="M62,0 Q66,30 66,46 Q66,30 70,0 Z" fill="url(#ef)" />
  </Svg>
));
EngineFlame.displayName = 'EngineFlame';

interface SpaceshipProps {
  size: number;
  /** Góc xoay về mục tiêu (độ, 0 = hướng lên). */
  angle: SharedValue<number>;
  recoil: SharedValue<number>;
  /** 0→1 khi phi thuyền bay vào lúc bắt đầu. */
  entry: SharedValue<number>;
  active: boolean;
  reduced: boolean;
}

/** Phi thuyền: lơ lửng lên xuống, nghiêng nhẹ, động cơ phập phồng, hạt năng lượng thoát ra phía sau. */
export const Spaceship = memo(({ size, angle, recoil, entry, active, reduced }: SpaceshipProps) => {
  const hover = useSharedValue(0);
  const flame = useSharedValue(0);

  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(hover);
      cancelAnimation(flame);
      return;
    }
    hover.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
    flame.value = withRepeat(withTiming(1, { duration: 180, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [active, reduced, hover, flame]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (hover.value - 0.5) * 6 + recoil.value * 7 + (1 - entry.value) * 220 },
      { rotate: `${angle.value + (hover.value - 0.5) * 2}deg` },
    ],
    opacity: interpolate(entry.value, [0, 0.3, 1], [0, 1, 1]),
  }));
  const flameStyle = useAnimatedStyle(() => ({
    opacity: 0.7 + flame.value * 0.3,
    transform: [{ scaleY: 0.82 + flame.value * 0.3 }],
  }));

  return (
    <Animated.View style={[{ width: size, height: size }, bodyStyle]} pointerEvents="none">
      <Animated.View style={[styles.flame, { top: size * 0.8, width: size, height: size * 0.5 }, flameStyle]}>
        <EngineFlame size={size} />
      </Animated.View>
      {!reduced ? [0, 1, 2].map((i) => <EngineParticle key={i} size={size} index={i} active={active} />) : null}
      <SpaceshipArt size={size} />
    </Animated.View>
  );
});
Spaceship.displayName = 'Spaceship';

const EngineParticle = ({ size, index, active }: { size: number; index: number; active: boolean }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(t);
      return;
    }
    t.value = withDelay(index * 240, withRepeat(withTiming(1, { duration: 720, easing: Easing.out(Easing.quad) }), -1, false));
  }, [active, index, t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.2, 1], [0, 0.9, 0]),
    transform: [{ translateY: t.value * size * 0.45 }, { translateX: (index - 1) * 6 * t.value }],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: size / 2 - 2, top: size * 0.86, width: 4, height: 4, borderRadius: 2, backgroundColor: NEON.cyan },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  flame: { position: 'absolute', left: 0 },
});
