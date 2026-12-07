import React, { memo, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { Check, Crosshair, Flame, Rocket, Sprout, Target, Timer, Trophy } from 'lucide-react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Pressable } from '@/src/core/components/PressableCompat';
import { dk } from '@/src/theme/themeMode';
import { dsFont } from '@/src/theme/ds';
import type { LevelGroup } from '../../application/wordShooter';
import { LEVEL_TINT, SETUP } from '../gameTheme';

// ---------------------------------------------------------------------------
// Hình minh họa banner: phi thuyền mini + tinh thể năng lượng + mục tiêu + quỹ đạo (soft 3D)
// ---------------------------------------------------------------------------

const MiniShip = memo(({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <Defs>
      <SvgGradient id="ms-body" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset="0.55" stopColor="#C7D2FE" />
        <Stop offset="1" stopColor="#818CF8" />
      </SvgGradient>
      <SvgGradient id="ms-wing" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#A5B4FC" />
        <Stop offset="1" stopColor="#6366F1" />
      </SvgGradient>
      <SvgGradient id="ms-glass" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#E0F2FE" />
        <Stop offset="1" stopColor="#38BDF8" />
      </SvgGradient>
      <SvgGradient id="ms-flame" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FDE68A" />
        <Stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
      </SvgGradient>
    </Defs>
    <Path d="M44,78 Q50,98 56,78 Z" fill="url(#ms-flame)" />
    <Path d="M50,30 L18,70 L24,76 L50,66 L76,76 L82,70 Z" fill="url(#ms-wing)" />
    <Path d="M50,8 Q62,26 60,64 L56,78 L44,78 L40,64 Q38,26 50,8 Z" fill="url(#ms-body)" />
    <Ellipse cx={50} cy={36} rx={6} ry={10} fill="url(#ms-glass)" />
    <Ellipse cx={48} cy={32} rx={2} ry={4} fill="#FFFFFF" opacity={0.8} />
    <Path d="M42,20 Q46,14 50,12" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.9} />
  </Svg>
));
MiniShip.displayName = 'MiniShip';

const Crystal = memo(({ size, a, b, uid }: { size: number; a: string; b: string; uid: string }) => (
  <Svg width={size} height={size} viewBox="0 0 40 40">
    <Defs>
      <SvgGradient id={uid} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={a} />
        <Stop offset="1" stopColor={b} />
      </SvgGradient>
    </Defs>
    <Polygon points="20,2 34,14 20,38 6,14" fill={`url(#${uid})`} />
    <Polygon points="20,2 34,14 20,16" fill="#FFFFFF" opacity={0.55} />
    <Polygon points="6,14 20,16 20,38" fill="#000000" opacity={0.08} />
  </Svg>
));
Crystal.displayName = 'Crystal';

const TargetArt = memo(({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <Defs>
      <RadialGradient id="ta" cx="50%" cy="45%" r="55%">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset="1" stopColor="#E0E7FF" />
      </RadialGradient>
    </Defs>
    <Circle cx={50} cy={50} r={46} fill="url(#ta)" stroke="#C7D2FE" strokeWidth={3} />
    <Circle cx={50} cy={50} r={32} fill="none" stroke="#A5B4FC" strokeWidth={6} />
    <Circle cx={50} cy={50} r={16} fill="#6366F1" />
    <Circle cx={50} cy={50} r={6} fill="#FFFFFF" />
  </Svg>
));
TargetArt.displayName = 'TargetArt';

const Float = ({ children, delay, distance, style }: { children: React.ReactNode; delay: number; distance: number; style: object }) => {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => {
      t.value = withRepeat(withTiming(1, { duration: 2200 + delay, easing: Easing.inOut(Easing.sin) }), -1, true);
    }, delay);
    return () => clearTimeout(id);
  }, [delay, reduced, t]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: (t.value - 0.5) * distance }] }));
  return <Animated.View style={[{ position: 'absolute' }, style, anim]}>{children}</Animated.View>;
};

export const GameIllustration = memo(() => (
  <View style={styles.illu} pointerEvents="none">
    <Svg width={170} height={150} viewBox="0 0 170 150" style={StyleSheet.absoluteFill}>
      <G fill="none" stroke="#6366F1" strokeOpacity={0.18} strokeWidth={1.5}>
        <Ellipse cx={92} cy={78} rx={72} ry={36} transform="rotate(-18 92 78)" />
        <Ellipse cx={92} cy={78} rx={52} ry={24} transform="rotate(-18 92 78)" strokeDasharray="4 6" />
      </G>
      {/* tia năng lượng từ phi thuyền tới mục tiêu */}
      <Path d="M70,92 L118,46" stroke="#38BDF8" strokeWidth={3} strokeLinecap="round" strokeOpacity={0.7} strokeDasharray="2 7" />
    </Svg>
    <Float delay={0} distance={8} style={{ right: 4, top: 6 }}>
      <TargetArt size={62} />
    </Float>
    <Float delay={400} distance={10} style={{ left: 18, top: 64 }}>
      <View style={{ transform: [{ rotate: '42deg' }] }}>
        <MiniShip size={76} />
      </View>
    </Float>
    <Float delay={200} distance={6} style={{ left: 8, top: 10 }}>
      <Crystal size={28} a="#A7F3D0" b="#10B981" uid="cr1" />
    </Float>
    <Float delay={700} distance={7} style={{ right: 62, top: 96 }}>
      <Crystal size={22} a="#DDD6FE" b="#8B5CF6" uid="cr2" />
    </Float>
    <Float delay={1000} distance={5} style={{ right: 10, top: 92 }}>
      <Crystal size={18} a="#BAE6FD" b="#38BDF8" uid="cr3" />
    </Float>
  </View>
));
GameIllustration.displayName = 'GameIllustration';

/** Banner giới thiệu: nội dung bên trái, minh họa bên phải. */
export const GameHeroBanner = memo(() => (
  <View style={styles.heroShadow}>
    <LinearGradient
      colors={[dk('#EEF2FF', 'bg'), dk('#E0E7FF', 'bg'), dk('#DBEAFE', 'bg')]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <View style={[styles.deco, { width: 160, height: 160, right: -50, top: -60, borderColor: dk('#C7D2FE', 'border') }]} />
      <View style={[styles.deco, { width: 90, height: 90, left: -30, bottom: -40, borderColor: dk('#BFDBFE', 'border') }]} />
      <View style={styles.heroContent}>
        <View style={styles.kicker}>
          <Text style={styles.kickerText}>THỬ THÁCH TỪ VỰNG</Text>
        </View>
        <Text style={styles.heroTitle}>Bắn ngọc từ vựng</Text>
        <Text style={styles.heroText}>Chọn đúng nghĩa, bắn trúng mục tiêu và chinh phục thử thách từ vựng.</Text>
      </View>
      <GameIllustration />
    </LinearGradient>
  </View>
));
GameHeroBanner.displayName = 'GameHeroBanner';

// ---------------------------------------------------------------------------
// Thẻ cấp độ
// ---------------------------------------------------------------------------

const LEVEL_ICON = { beginner: Sprout, intermediate: Rocket, advanced: Flame } as const;

interface DifficultyCardProps {
  group: LevelGroup;
  selected: boolean;
  best?: number;
  onSelect: () => void;
}

export const DifficultyCard = memo(({ group, selected, best, onSelect }: DifficultyCardProps) => {
  const tint = LEVEL_TINT[group.key];
  const Icon = LEVEL_ICON[group.key];
  const on = useSharedValue(selected ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, { duration: 220 });
  }, [selected, on]);
  // Màu viền / nền chuyển mượt khi chọn (theo màu của cấp độ)
  const border = dk(SETUP.border, 'border');
  const cardBg = dk(SETUP.card, 'bg');
  const softBg = dk(tint.soft, 'bg');
  const style = useAnimatedStyle(() => ({
    borderColor: interpolateColor(on.value, [0, 1], [border, tint.accent]),
    backgroundColor: interpolateColor(on.value, [0, 1], [cardBg, softBg]),
    transform: [{ scale: press.value * (1 + on.value * 0.015) }],
  }));
  return (
    <Pressable
      onPress={onSelect}
      onPressIn={() => (press.value = withTiming(0.98, { duration: 80 }))}
      onPressOut={() => (press.value = withSpring(1, { damping: 12 }))}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${group.label} ${group.levels.join('–')}, ${group.gems} mục tiêu, ${group.seconds} giây mỗi từ`}
    >
      <Animated.View style={[styles.levelCard, style]}>
        <View style={[styles.levelIcon, { backgroundColor: selected ? tint.accent : dk(tint.soft, 'bg') }]}>
          <Icon size={24} color={selected ? '#FFFFFF' : tint.accent} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.levelTitleRow}>
            <Text style={styles.levelTitle}>{group.label}</Text>
            <View style={[styles.cefrChip, { backgroundColor: dk(tint.soft, 'bg'), borderColor: tint.accent }]}>
              <Text style={[styles.cefrText, { color: dk(tint.strong) }]}>{group.levels.join('–')}</Text>
            </View>
          </View>
          <View style={styles.metaRow}>
            <Target size={13} color={SETUP.textSoft} />
            <Text style={styles.meta}>{group.gems} mục tiêu</Text>
            <View style={styles.dot} />
            <Timer size={13} color={SETUP.textSoft} />
            <Text style={styles.meta}>{group.seconds} giây/từ</Text>
            {best ? (
              <>
                <View style={styles.dot} />
                <Trophy size={13} color={SETUP.warning} />
                <Text style={[styles.meta, { color: dk('#B45309') }]}>{best}</Text>
              </>
            ) : null}
          </View>
        </View>
        <View style={[styles.check, selected ? { backgroundColor: tint.accent, borderColor: tint.accent } : { borderColor: dk('#CBD5E1', 'border') }]}>
          {selected ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
});
DifficultyCard.displayName = 'DifficultyCard';

// ---------------------------------------------------------------------------
// Ô chọn số từ
// ---------------------------------------------------------------------------

export const WordCountTile = memo(({ value, selected, onSelect }: { value: number; selected: boolean; onSelect: () => void }) => {
  const press = useSharedValue(1);
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, { duration: 200 });
  }, [selected, on]);
  const cardBg = dk(SETUP.card, 'bg');
  const border = dk(SETUP.border, 'border');
  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [cardBg, SETUP.primary]),
    borderColor: interpolateColor(on.value, [0, 1], [border, SETUP.primary]),
    transform: [{ scale: press.value }],
  }));
  return (
    <Pressable
      onPress={onSelect}
      onPressIn={() => (press.value = withTiming(0.94, { duration: 70 }))}
      onPressOut={() => (press.value = withSpring(1, { damping: 10 }))}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${value} từ`}
      style={styles.tileWrap}
    >
      <Animated.View style={[styles.tile, style]}>
        <Text style={[styles.tileValue, { color: selected ? '#FFFFFF' : dk(SETUP.text) }]}>{value}</Text>
        <Text style={[styles.tileUnit, { color: selected ? 'rgba(255,255,255,0.85)' : dk(SETUP.textSoft) }]}>từ</Text>
      </Animated.View>
    </Pressable>
  );
});
WordCountTile.displayName = 'WordCountTile';

// ---------------------------------------------------------------------------
// Nút bắt đầu
// ---------------------------------------------------------------------------

export const StartGameButton = ({ count, loading, disabled, onPress }: { count: number; loading: boolean; disabled: boolean; onPress: () => void }) => {
  const press = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => !off && (press.value = withTiming(0.97, { duration: 80 }))}
      onPressOut={() => (press.value = withSpring(1, { damping: 10 }))}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      accessibilityLabel={`Bắt đầu chơi, ${count} từ`}
    >
      <Animated.View style={[styles.ctaShadow, { opacity: disabled ? 0.5 : 1 }, style]}>
        <LinearGradient colors={['#6366F1', '#4F46E5', '#38BDF8']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cta}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Crosshair size={20} color="#FFFFFF" strokeWidth={2.4} />}
          <Text style={[styles.ctaText, { color: '#FFFFFF' }]}>{loading ? 'Đang chuẩn bị...' : `Bắt đầu chơi · ${count} từ`}</Text>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  heroShadow: {
    borderRadius: 24,
    shadowColor: '#6366F1',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  hero: { borderRadius: 24, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', minHeight: 176, paddingLeft: 20 },
  deco: { position: 'absolute', borderRadius: 999, borderWidth: 1.5, opacity: 0.7 },
  heroContent: { flex: 1, paddingVertical: 20, zIndex: 1 },
  kicker: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  kickerText: { fontFamily: dsFont.bold, fontSize: 11, letterSpacing: 1, color: SETUP.primaryDark },
  heroTitle: { fontFamily: dsFont.displayHeavy, fontSize: 26, lineHeight: 31, color: SETUP.text, marginTop: 10 },
  heroText: { fontFamily: dsFont.medium, fontSize: 14, lineHeight: 20, color: '#475569', marginTop: 6 },
  illu: { width: 150, height: 150, marginRight: 4 },

  levelCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, borderWidth: 1.5, padding: 14 },
  levelIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  levelTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  levelTitle: { fontFamily: dsFont.bold, fontSize: 16, color: SETUP.text },
  cefrChip: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 1 },
  cefrText: { fontFamily: dsFont.bold, fontSize: 11 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, flexWrap: 'wrap' },
  meta: { fontFamily: dsFont.medium, fontSize: 12, color: SETUP.textSoft },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#CBD5E1', marginHorizontal: 3 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },

  tileWrap: { width: '31.5%' },
  tile: { height: 64, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tileValue: { fontFamily: dsFont.displayHeavy, fontSize: 22, lineHeight: 26 },
  tileUnit: { fontFamily: dsFont.medium, fontSize: 12 },

  ctaShadow: { borderRadius: 18, shadowColor: '#4F46E5', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  cta: { height: 56, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  ctaText: { fontFamily: dsFont.bold, fontSize: 16 },
});
