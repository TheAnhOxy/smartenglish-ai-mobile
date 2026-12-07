import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { NEON } from '../gameTheme';

export type OrbTone = 'normal' | 'correct' | 'wrong' | 'dim';

const toneColor = (base: string, tone: OrbTone) =>
  tone === 'correct' ? NEON.success : tone === 'wrong' ? NEON.error : base;

/**
 * Lõi: mặt kính tối ở giữa (đủ tối để đọc chữ), viền phát sáng, vạch Sci-Fi, vệt sáng kính.
 * Vẽ tĩnh — chỉ đổi khi đổi màu/trạng thái.
 */
const OrbCore = memo(({ size, color, uid }: { size: number; color: string; uid: string }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <Defs>
      <RadialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
        <Stop offset="0.62" stopColor={color} stopOpacity="0.34" />
        <Stop offset="1" stopColor={color} stopOpacity="0" />
      </RadialGradient>
      <RadialGradient id={`${uid}-glass`} cx="50%" cy="46%" r="52%">
        <Stop offset="0" stopColor="#070A1C" stopOpacity="0.96" />
        <Stop offset="0.72" stopColor="#0B1030" stopOpacity="0.94" />
        <Stop offset="0.9" stopColor={color} stopOpacity="0.55" />
        <Stop offset="1" stopColor={color} stopOpacity="0.95" />
      </RadialGradient>
      <LinearGradient id={`${uid}-rim`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
        <Stop offset="0.45" stopColor={color} />
        <Stop offset="1" stopColor={color} stopOpacity="0.5" />
      </LinearGradient>
    </Defs>
    <Circle cx={50} cy={50} r={50} fill={`url(#${uid}-halo)`} />
    {/* vạch chia quanh lõi */}
    <G opacity={0.75}>
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const r1 = i % 6 === 0 ? 37.5 : 38.6;
        return (
          <Path
            key={i}
            d={`M${50 + Math.cos(a) * r1},${50 + Math.sin(a) * r1} L${50 + Math.cos(a) * 40.5},${50 + Math.sin(a) * 40.5}`}
            stroke={color}
            strokeWidth={i % 6 === 0 ? 1.6 : 0.8}
            strokeOpacity={i % 6 === 0 ? 0.95 : 0.5}
          />
        );
      })}
    </G>
    <Circle cx={50} cy={50} r={35} fill={`url(#${uid}-glass)`} />
    <Circle cx={50} cy={50} r={35} fill="none" stroke={`url(#${uid}-rim)`} strokeWidth={1.8} />
    <Circle cx={50} cy={50} r={30.5} fill="none" stroke={color} strokeOpacity={0.28} strokeWidth={0.8} />
    {/* vệt sáng kính ở mép trên-trái, nằm ngoài vùng chữ */}
    <Path d="M24,36 A28,28 0 0 1 44,19" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2.2} strokeLinecap="round" fill="none" />
    <Circle cx={26.5} cy={31} r={1.4} fill="#FFFFFF" opacity={0.8} />
  </Svg>
));
OrbCore.displayName = 'OrbCore';

/** Vòng năng lượng ngoài: 3 cung + nút sáng, xoay chậm (chỉ lớp trang trí xoay). */
const OrbRing = memo(({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <G fill="none" stroke={color} strokeLinecap="round">
      <Path d="M50,4.5 A45.5,45.5 0 0 1 91.6,32" strokeWidth={2.2} strokeOpacity={0.95} />
      <Path d="M88,72 A45.5,45.5 0 0 1 40,94.4" strokeWidth={2.2} strokeOpacity={0.8} />
      <Path d="M10,72 A45.5,45.5 0 0 1 12,25" strokeWidth={1.4} strokeOpacity={0.55} />
    </G>
    <Circle cx={91.6} cy={32} r={2.6} fill="#FFFFFF" />
    <Circle cx={40} cy={94.4} r={2.2} fill={color} />
    <Circle cx={12} cy={25} r={1.8} fill={color} opacity={0.8} />
  </Svg>
));
OrbRing.displayName = 'OrbRing';

interface EnergyOrbProps {
  size: number;
  color: string;
  uid: string;
  tone: OrbTone;
  reduced: boolean;
  /** Dừng xoay/phát sáng khi game tạm dừng. */
  active: boolean;
}

/** Mục tiêu năng lượng: lõi tĩnh + vòng xoay + nhịp sáng. Chữ đáp án đặt bên ngoài (không xoay). */
export const EnergyOrb = memo(({ size, color, uid, tone, reduced, active }: EnergyOrbProps) => {
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  const c = toneColor(color, tone);

  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      return;
    }
    spin.value = withRepeat(withTiming(spin.value + 360, { duration: 9000, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(
      withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.sin) })),
      -1,
    );
  }, [active, reduced, spin, pulse]);

  const ringStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.55 + pulse.value * 0.45, transform: [{ scale: 0.98 + pulse.value * 0.05 }] }));

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
        <OrbCore size={size} color={c} uid={`${uid}-${tone}`} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, ringStyle, { opacity: tone === 'dim' ? 0.3 : 1 }]}>
        <OrbRing size={size} color={c} />
      </Animated.View>
    </View>
  );
});
EnergyOrb.displayName = 'EnergyOrb';
