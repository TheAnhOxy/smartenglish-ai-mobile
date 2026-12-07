import React, { memo, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { ChevronDown, ChevronUp, RotateCcw, Settings2, Sparkles, Star, Volume2 } from 'lucide-react-native';
import Animated, { Easing, FadeInDown, ZoomIn, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Pressable } from '@/src/core/components/PressableCompat';
import { dsFont } from '@/src/theme/ds';
import { noTranslate } from '@/src/i18n/i18n';
import { speakText } from '@/src/core/services/speechService';
import { starsFor, type GameWord } from '../../application/wordShooter';
import { NEON } from '../gameTheme';
import { CountUp } from './GameUI';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface RoundResult {
  word: GameWord;
  correct: boolean;
  timedOut: boolean;
  chosen?: string;
}

export type XpStatus = { kind: 'idle' } | { kind: 'saving' } | { kind: 'done'; xp: number } | { kind: 'guest' } | { kind: 'error' } | { kind: 'none' };

interface GameResultProps {
  levelLabel: string;
  score: number;
  results: RoundResult[];
  bestCombo: number;
  durationSec: number;
  newRecord: boolean;
  xp: XpStatus;
  reduced: boolean;
  onRetryXp: () => void;
  onReplay: () => void;
  onSetup: () => void;
}

/** Huy chương năng lượng. */
const Medal = memo(({ stars }: { stars: number }) => (
  <Svg width={120} height={120} viewBox="0 0 120 120">
    <Defs>
      <SvgGradient id="md-gold" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FEF3C7" />
        <Stop offset="0.45" stopColor="#FBBF24" />
        <Stop offset="1" stopColor="#B45309" />
      </SvgGradient>
      <SvgGradient id="md-ring" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={NEON.cyan} />
        <Stop offset="1" stopColor={NEON.purple} />
      </SvgGradient>
    </Defs>
    <Path d="M42,8 L60,40 L78,8 L92,8 L70,46 L50,46 L28,8 Z" fill="url(#md-ring)" opacity={0.85} />
    <Circle cx={60} cy={74} r={38} fill="url(#md-ring)" opacity={0.35} />
    <Circle cx={60} cy={74} r={32} fill="url(#md-gold)" />
    <Circle cx={60} cy={74} r={25} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2} />
    <Path
      d="M60,58 L64.7,68.5 L76,69.5 L67.4,77 L70,88 L60,82.2 L50,88 L52.6,77 L44,69.5 L55.3,68.5 Z"
      fill={stars >= 2 ? '#FFFFFF' : '#FEF3C7'}
      opacity={0.95}
    />
    <Path d="M40,62 A24,24 0 0 1 56,50" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={3} strokeLinecap="round" fill="none" />
  </Svg>
));
Medal.displayName = 'Medal';

/** Vòng tỉ lệ chính xác. */
const AccuracyRing = ({ value }: { value: number }) => {
  const r = 42;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(250, withTiming(value / 100, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [value, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: 104, height: 104, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={104} height={104} viewBox="0 0 104 104" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgGradient id="acc" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={NEON.cyan} />
            <Stop offset="1" stopColor={NEON.success} />
          </SvgGradient>
        </Defs>
        <Circle cx={52} cy={52} r={r} stroke="rgba(148,163,184,0.18)" strokeWidth={9} fill="none" />
        <AnimatedCircle
          cx={52}
          cy={52}
          r={r}
          stroke="url(#acc)"
          strokeWidth={9}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          animatedProps={props}
          transform="rotate(-90 52 52)"
        />
      </Svg>
      <Text style={[styles.ringValue, { color: NEON.text }]}>{value}%</Text>
      <Text style={[styles.ringLabel, { color: NEON.textSoft }]}>chính xác</Text>
    </View>
  );
};

/** Hạt mừng chiến thắng (nhẹ, 18 hạt, chạy một lần). */
const Celebration = memo(() => {
  const pieces = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        x: (i / 18) * 320 - 160 + Math.random() * 20,
        delay: Math.random() * 400,
        color: [NEON.cyan, NEON.purple, NEON.gold, NEON.pink, NEON.success][i % 5],
        rot: Math.random() * 360,
      })),
    [],
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center' }]}>
      {pieces.map((p, i) => (
        <Confetti key={i} {...p} />
      ))}
    </View>
  );
});
Celebration.displayName = 'Celebration';

const Confetti = ({ x, delay, color, rot }: { x: number; delay: number; color: string; rot: number }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.8, 1], [0, 1, 1, 0]),
    transform: [{ translateX: x * (0.4 + t.value * 0.6) }, { translateY: -20 + t.value * 260 }, { rotate: `${rot + t.value * 540}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute', top: 40, width: 7, height: 12, borderRadius: 2, backgroundColor: color }, style]} />;
};

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const GameResult = ({ levelLabel, score, results, bestCombo, durationSec, newRecord, xp, reduced, onRetryXp, onReplay, onSetup }: GameResultProps) => {
  const insets = useSafeAreaInsets();
  const [shownScore, setShownScore] = useState(0);
  const [showMissed, setShowMissed] = useState(false);
  const correct = results.filter((r) => r.correct).length;
  const timeouts = results.filter((r) => r.timedOut).length;
  const wrong = results.length - correct - timeouts;
  const stars = starsFor(correct, results.length);
  const accuracy = results.length ? Math.round((correct / results.length) * 100) : 0;
  const missed = results.filter((r) => !r.correct);

  useEffect(() => {
    const id = setTimeout(() => setShownScore(score), 200);
    return () => clearTimeout(id);
  }, [score]);

  const stats = [
    { label: 'Trả lời đúng', value: String(correct), color: NEON.success },
    { label: 'Trả lời sai', value: String(wrong), color: NEON.error },
    { label: 'Hết giờ', value: String(timeouts), color: NEON.gold },
    { label: 'Tổng số từ', value: String(results.length), color: NEON.text },
    { label: 'Combo cao nhất', value: `x${bestCombo}`, color: '#FDBA74' },
    { label: 'Thời gian', value: fmtTime(durationSec), color: NEON.cyan },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: NEON.bg }}>
      <LinearGradient colors={[NEON.deep, NEON.bg, NEON.bgSoft]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 18, paddingBottom: insets.bottom + 28, paddingHorizontal: 18 }}>
        <View style={{ alignItems: 'center' }}>
          {stars >= 2 && !reduced ? <Celebration /> : null}
          <Animated.View entering={ZoomIn.springify().damping(11)}>
            <Medal stars={stars} />
          </Animated.View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            {[0, 1, 2].map((i) => (
              <Animated.View key={i} entering={ZoomIn.delay(300 + i * 140).springify()}>
                <Star size={30} color={NEON.gold} fill={i < stars ? NEON.gold : 'transparent'} />
              </Animated.View>
            ))}
          </View>
          <Text style={[styles.title, { color: NEON.text }]}>{stars >= 2 ? 'Nhiệm vụ hoàn thành!' : 'Hoàn thành ván chơi'}</Text>
          <Text style={[styles.sub, { color: NEON.textSoft }]}>{levelLabel}</Text>
          {newRecord ? (
            <View style={[styles.record, { backgroundColor: 'rgba(251,191,36,0.14)', borderColor: 'rgba(251,191,36,0.55)' }]}>
              <Sparkles size={14} color={NEON.gold} />
              <Text style={[styles.recordText, { color: NEON.gold }]}>Kỷ lục mới</Text>
            </View>
          ) : null}
        </View>

        <Animated.View entering={FadeInDown.delay(200).duration(320)} style={[styles.hero, { borderColor: 'rgba(139,92,246,0.45)' }]}>
          <LinearGradient colors={['rgba(139,92,246,0.22)', 'rgba(34,211,238,0.12)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 20 }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.scoreLabel, { color: NEON.textSoft }]}>Tổng điểm</Text>
            <CountUp value={shownScore} style={[styles.score, { color: NEON.gold, textShadowColor: 'rgba(251,191,36,0.6)' }]} />
            <XpLine xp={xp} onRetry={onRetryXp} />
          </View>
          <AccuracyRing value={accuracy} />
        </Animated.View>

        <View style={styles.grid}>
          {stats.map((s, i) => (
            <Animated.View key={s.label} entering={FadeInDown.delay(280 + i * 50).duration(280)} style={[styles.cell, { backgroundColor: 'rgba(22,27,53,0.85)', borderColor: NEON.border }]}>
              <Text style={[styles.cellValue, { color: s.color }]}>{s.value}</Text>
              <Text style={[styles.cellLabel, { color: NEON.textSoft }]} numberOfLines={1}>
                {s.label}
              </Text>
            </Animated.View>
          ))}
        </View>

        {missed.length > 0 ? (
          <View style={[styles.missed, { backgroundColor: 'rgba(22,27,53,0.85)', borderColor: NEON.border }]}>
            <Pressable onPress={() => setShowMissed((v) => !v)} style={styles.missedHead} accessibilityRole="button">
              <Text style={[styles.missedTitle, { color: NEON.text }]}>Xem lại từ sai ({missed.length})</Text>
              {showMissed ? <ChevronUp size={18} color={NEON.textSoft} /> : <ChevronDown size={18} color={NEON.textSoft} />}
            </Pressable>
            {showMissed
              ? missed.map((r) => (
                  <Pressable
                    key={r.word.id}
                    onPress={() => speakText(r.word.word, { language: 'en-US', rate: 0.9 })}
                    style={[styles.missedRow, { borderColor: 'rgba(148,163,184,0.12)' }]}
                  >
                    <Volume2 size={16} color={NEON.cyan} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.missedWord, { color: NEON.text }]}>{noTranslate(r.word.word)}</Text>
                      <Text style={[styles.missedMeaning, { color: NEON.success }]}>{noTranslate(r.word.meaning)}</Text>
                      {r.chosen ? (
                        <Text style={[styles.missedChosen, { color: '#FFB3C0' }]}>
                          Bạn chọn: <Text>{noTranslate(r.chosen)}</Text>
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                ))
              : null}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
          <Pressable onPress={onSetup} style={({ pressed }) => [{ flex: 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
            <View style={[styles.btn, { borderWidth: 1, borderColor: NEON.border, backgroundColor: 'rgba(148,163,184,0.08)' }]}>
              <Settings2 size={18} color={NEON.text} />
              <Text style={[styles.btnText, { color: NEON.text }]}>Thiết lập</Text>
            </View>
          </Pressable>
          <Pressable onPress={onReplay} style={({ pressed }) => [{ flex: 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
            <LinearGradient colors={[NEON.cyan, NEON.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btn}>
              <RotateCcw size={18} color="#FFFFFF" />
              <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Chơi lại</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
};

const XpLine = ({ xp, onRetry }: { xp: XpStatus; onRetry: () => void }) => {
  if (xp.kind === 'saving')
    return (
      <View style={styles.xpRow}>
        <ActivityIndicator size="small" color={NEON.cyan} />
        <Text style={[styles.xpText, { color: NEON.textSoft }]}>Đang cộng XP vào tài khoản...</Text>
      </View>
    );
  if (xp.kind === 'done')
    return <Text style={[styles.xpText, { color: NEON.success }]}>+{xp.xp} XP đã cộng vào tài khoản</Text>;
  if (xp.kind === 'guest') return <Text style={[styles.xpText, { color: NEON.textSoft }]}>Đăng nhập để nhận XP</Text>;
  if (xp.kind === 'none') return <Text style={[styles.xpText, { color: NEON.textSoft }]}>Bắn đúng từ để nhận XP</Text>;
  if (xp.kind === 'error')
    return (
      <Pressable onPress={onRetry} accessibilityRole="button">
        <Text style={[styles.xpText, { color: NEON.error }]}>Chưa cộng được XP · Thử lại</Text>
      </Pressable>
    );
  return null;
};

const styles = StyleSheet.create({
  title: { fontFamily: dsFont.displayHeavy, fontSize: 26, marginTop: 10, textAlign: 'center' },
  sub: { fontFamily: dsFont.medium, fontSize: 13, marginTop: 2 },
  record: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, marginTop: 10 },
  recordText: { fontFamily: dsFont.bold, fontSize: 13 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, borderWidth: 1, padding: 16, marginTop: 20 },
  scoreLabel: { fontFamily: dsFont.medium, fontSize: 13 },
  score: { fontFamily: dsFont.displayHeavy, fontSize: 44, lineHeight: 50, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 14 },
  xpRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  xpText: { fontFamily: dsFont.semibold, fontSize: 13, marginTop: 4 },
  ringValue: { fontFamily: dsFont.displayHeavy, fontSize: 22 },
  ringLabel: { fontFamily: dsFont.medium, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  cell: { width: '31%', flexGrow: 1, borderRadius: 16, borderWidth: 1, paddingVertical: 12, alignItems: 'center' },
  cellValue: { fontFamily: dsFont.displayHeavy, fontSize: 20 },
  cellLabel: { fontFamily: dsFont.medium, fontSize: 11, marginTop: 2 },
  missed: { marginTop: 16, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  missedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, minHeight: 44 },
  missedTitle: { fontFamily: dsFont.bold, fontSize: 15 },
  missedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1 },
  missedWord: { fontFamily: dsFont.bold, fontSize: 15 },
  missedMeaning: { fontFamily: dsFont.medium, fontSize: 13, marginTop: 1 },
  missedChosen: { fontFamily: dsFont.medium, fontSize: 12, marginTop: 1 },
  btn: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { fontFamily: dsFont.bold, fontSize: 15 },
});
