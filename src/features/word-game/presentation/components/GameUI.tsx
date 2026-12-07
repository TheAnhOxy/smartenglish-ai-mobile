import React, { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
// Pressable hỗ trợ style dạng hàm ({ pressed }) — xem PressableCompat
import { Pressable } from '@/src/core/components/PressableCompat';
import { LinearGradient } from 'expo-linear-gradient';
import { Flame, LogOut, Pause, Play, Trophy, Volume2, VolumeX, X } from 'lucide-react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  ZoomIn,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { dsFont } from '@/src/theme/ds';
import { noTranslate } from '@/src/i18n/i18n';
import { dk } from '@/src/theme/themeMode';
import { NEON } from '../gameTheme';

// Lưu ý: mọi màu của màn chơi viết inline (không nằm trong StyleSheet) để không bị đổi theo theme sáng/tối.

/** Số đếm tăng dần khi điểm thay đổi (chỉ component nhỏ này vẽ lại). */
export const CountUp = memo(({ value, style }: { value: number; style: object }) => {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - t0) / 420);
      const eased = 1 - (1 - p) * (1 - p);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <Text style={style}>{shown}</Text>;
});
CountUp.displayName = 'CountUp';

const HudButton = ({ onPress, label, children, disabled }: { onPress: () => void; label: string; children: React.ReactNode; disabled?: boolean }) => {
  const s = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (s.value = withTiming(0.9, { duration: 80 }))}
      onPressOut={() => (s.value = withSpring(1))}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Animated.View style={[styles.hudBtn, { backgroundColor: 'rgba(22,27,53,0.72)', borderColor: NEON.border, opacity: disabled ? 0.45 : 1 }, style]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

interface HudProps {
  index: number;
  total: number;
  score: number;
  combo: number;
  levelLabel: string;
  soundOn: boolean;
  canPause: boolean;
  onExit: () => void;
  onPause: () => void;
  onToggleSound: () => void;
}

/** HUD trên cùng: điều khiển · tiến độ · điểm · combo · cấp độ. */
export const GameHUD = memo(({ index, total, score, combo, levelLabel, soundOn, canPause, onExit, onPause, onToggleSound }: HudProps) => {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(total ? index / total : 0, { duration: 420, easing: Easing.out(Easing.cubic) });
  }, [index, total, progress]);
  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const comboPulse = useSharedValue(1);
  useEffect(() => {
    if (combo > 1) comboPulse.value = withSequence(withTiming(1.18, { duration: 110 }), withSpring(1, { damping: 7 }));
  }, [combo, comboPulse]);
  const comboStyle = useAnimatedStyle(() => ({ transform: [{ scale: comboPulse.value }] }));
  const hot = combo >= 3;

  return (
    <View style={styles.hud}>
      <View style={styles.hudRow}>
        <HudButton onPress={onExit} label="Thoát trò chơi">
          <X size={20} color={NEON.text} strokeWidth={2.2} />
        </HudButton>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.progressLabelRow}>
            <Text style={[styles.progressLabel, { color: NEON.textSoft }]}>Tiến độ</Text>
            <Text style={[styles.progressCount, { color: NEON.text }]}>
              {Math.min(index + 1, total)}/{total}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: 'rgba(148,163,184,0.16)' }]}>
            <Animated.View style={[styles.progressFill, barStyle]}>
              <LinearGradient colors={[NEON.cyan, NEON.purple]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
              <View style={[styles.progressHead, { backgroundColor: '#FFFFFF', shadowColor: NEON.cyan }]} />
            </Animated.View>
          </View>
        </View>
        <HudButton onPress={onToggleSound} label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}>
          {soundOn ? <Volume2 size={19} color={NEON.text} strokeWidth={2.2} /> : <VolumeX size={19} color={NEON.textSoft} strokeWidth={2.2} />}
        </HudButton>
        <HudButton onPress={onPause} label="Tạm dừng" disabled={!canPause}>
          <Pause size={19} color={NEON.text} strokeWidth={2.2} />
        </HudButton>
      </View>

      <View style={styles.statRow}>
        <View style={[styles.statPill, { backgroundColor: 'rgba(251,191,36,0.1)', borderColor: 'rgba(251,191,36,0.4)' }]}>
          <Trophy size={14} color={NEON.gold} />
          <CountUp value={score} style={[styles.statValue, { color: NEON.gold }]} />
        </View>
        <Animated.View
          style={[
            styles.statPill,
            { backgroundColor: hot ? 'rgba(251,146,60,0.14)' : 'rgba(22,27,53,0.72)', borderColor: hot ? 'rgba(251,146,60,0.6)' : NEON.border },
            comboStyle,
          ]}
        >
          <Flame size={14} color={hot ? '#FB923C' : NEON.textSoft} />
          <Text style={[styles.statValue, { color: hot ? '#FDBA74' : NEON.textSoft }]}>x{combo}</Text>
        </Animated.View>
        <View style={{ flex: 1 }} />
        <View style={[styles.statPill, { backgroundColor: 'rgba(139,92,246,0.14)', borderColor: 'rgba(168,85,247,0.45)' }]}>
          <Text style={[styles.levelText, { color: '#D8B4FE' }]}>{levelLabel}</Text>
        </View>
      </View>
    </View>
  );
});
GameHUD.displayName = 'GameHUD';

// ---------------------------------------------------------------------------

/** Nút phát âm: có sóng âm lan ra khi đang đọc. */
const PronounceButton = ({ speaking, onPress }: { speaking: boolean; onPress: () => void }) => {
  const wave = useSharedValue(0);
  useEffect(() => {
    if (speaking) wave.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), -1, false);
    else {
      cancelAnimation(wave);
      wave.value = 0;
    }
  }, [speaking, wave]);
  const ring = useAnimatedStyle(() => ({ opacity: speaking ? 1 - wave.value : 0, transform: [{ scale: 1 + wave.value * 0.7 }] }));
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel="Nghe phát âm">
      <View style={styles.speakWrap}>
        <Animated.View style={[styles.speakRing, { borderColor: NEON.cyan }, ring]} />
        <View style={[styles.speakBtn, { backgroundColor: 'rgba(34,211,238,0.14)', borderColor: 'rgba(34,211,238,0.55)' }]}>
          <Volume2 size={21} color={NEON.cyan} strokeWidth={2.2} />
        </View>
      </View>
    </Pressable>
  );
};

/** Góc trang trí kiểu Sci-Fi. */
const Corner = ({ pos }: { pos: 'tl' | 'tr' | 'bl' | 'br' }) => (
  <View
    pointerEvents="none"
    style={[
      styles.corner,
      { borderColor: NEON.cyan },
      pos === 'tl' && { top: -1, left: -1, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 16 },
      pos === 'tr' && { top: -1, right: -1, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 16 },
      pos === 'bl' && { bottom: -1, left: -1, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 16 },
      pos === 'br' && { bottom: -1, right: -1, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 16 },
    ]}
  />
);

interface VocabularyCardProps {
  roundKey: number;
  word: string;
  ipa?: string;
  partOfSpeech?: string;
  level?: string;
  speaking: boolean;
  onSpeak: () => void;
  /** 1 → 0 theo thời gian còn lại (đồng bộ với đồng hồ thật). */
  timer: SharedValue<number>;
  secondsLeft: number;
  timedOut: boolean;
}

/** Bảng nhiệm vụ: từ tiếng Anh nổi bật nhất, phiên âm · loại từ · cấp độ, nút phát âm, đồng hồ. */
export const VocabularyCard = memo(({ roundKey, word, ipa, partOfSpeech, level, speaking, onSpeak, timer, secondsLeft, timedOut }: VocabularyCardProps) => {
  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, timer.value) * 100}%`,
    backgroundColor: timer.value < 0.3 ? NEON.error : timer.value < 0.6 ? NEON.gold : NEON.cyan,
  }));
  const warn = secondsLeft <= 3 && !timedOut;
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (warn) pulse.value = withSequence(withTiming(1.25, { duration: 140 }), withTiming(1, { duration: 260 }));
  }, [secondsLeft, warn, pulse]);
  const secStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const ipaText = ipa ? `/${ipa.replace(/^\/|\/$/g, '')}/` : '';

  return (
    <View style={[styles.card, { borderColor: 'rgba(34,211,238,0.32)' }]}>
      <LinearGradient colors={['rgba(30,36,74,0.92)', 'rgba(17,21,46,0.9)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} />
      <Corner pos="tl" />
      <Corner pos="tr" />
      <Corner pos="bl" />
      <Corner pos="br" />
      <View style={styles.cardTop}>
        <Text style={[styles.mission, { color: NEON.cyan }]}>MỤC TIÊU</Text>
        <Animated.Text style={[styles.seconds, { color: timedOut || warn ? NEON.error : NEON.text }, secStyle]}>
          {timedOut ? 0 : secondsLeft}s
        </Animated.Text>
      </View>
      <Animated.View key={roundKey} entering={FadeInDown.duration(240)} style={styles.wordRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.word, { color: NEON.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
            {noTranslate(word)}
          </Text>
          <View style={styles.metaRow}>
            {ipaText ? <Text style={[styles.ipa, { color: NEON.textSoft }]}>{noTranslate(ipaText)}</Text> : null}
            {partOfSpeech ? (
              <View style={[styles.chip, { borderColor: NEON.border, backgroundColor: 'rgba(148,163,184,0.1)' }]}>
                <Text style={[styles.chipText, { color: NEON.textSoft }]}>{noTranslate(partOfSpeech)}</Text>
              </View>
            ) : null}
            {level ? (
              <View style={[styles.chip, { borderColor: 'rgba(168,85,247,0.5)', backgroundColor: 'rgba(168,85,247,0.14)' }]}>
                <Text style={[styles.chipText, { color: '#D8B4FE' }]}>{level}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <PronounceButton speaking={speaking} onPress={onSpeak} />
      </Animated.View>
      <View style={[styles.timerTrack, { backgroundColor: 'rgba(148,163,184,0.14)' }]}>
        <Animated.View style={[styles.timerFill, barStyle]} />
      </View>
    </View>
  );
});
VocabularyCard.displayName = 'VocabularyCard';

// ---------------------------------------------------------------------------

export type FeedbackKind = 'correct' | 'wrong' | 'timeout' | 'combo';

/** Thông báo ngắn kiểu arcade (NICE SHOT / WRONG TARGET / TIME'S UP / COMBO x5), một cái mỗi lúc. */
export const GameFeedback = memo(({ kind, title, subtitle }: { kind: FeedbackKind; title: string; subtitle?: string }) => {
  const color = kind === 'wrong' || kind === 'timeout' ? NEON.error : kind === 'combo' ? NEON.gold : NEON.success;
  const grad: [string, string] = kind === 'combo' ? ['#FDE68A', '#F59E0B'] : kind === 'correct' ? ['#A7F3D0', '#34D399'] : ['#FECDD3', '#FF5470'];
  return (
    <Animated.View entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(160)} pointerEvents="none" style={styles.feedback}>
      <View style={[styles.feedbackPill, { borderColor: color, backgroundColor: 'rgba(8,11,26,0.82)', shadowColor: color }]}>
        <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.feedbackStripe} />
        <Text style={[styles.feedbackTitle, { color }]}>{noTranslate(title)}</Text>
        {subtitle ? <Text style={[styles.feedbackSub, { color: NEON.text }]}>{subtitle}</Text> : null}
      </View>
    </Animated.View>
  );
});
GameFeedback.displayName = 'GameFeedback';

/** Điểm cộng bay lên từ mục tiêu (không ảnh hưởng bố cục HUD). */
export const ScorePopup = memo(({ x, y, text, color }: { x: number; y: number; text: string; color: string }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.15, 0.75, 1], [0, 1, 1, 0]),
    transform: [{ translateY: -56 * t.value }, { scale: interpolate(t.value, [0, 0.2, 1], [0.6, 1.15, 1]) }],
  }));
  return (
    <Animated.Text pointerEvents="none" style={[styles.popup, { left: x - 60, top: y - 18, color, textShadowColor: color }, style]}>
      {text}
    </Animated.Text>
  );
});
ScorePopup.displayName = 'ScorePopup';

// ---------------------------------------------------------------------------

/** Vào game: lớp sáng tan dần sang không gian tối + vệt sao siêu tốc. */
export const WarpIntro = memo(({ onDone, reduced }: { onDone: () => void; reduced: boolean }) => {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: reduced ? 250 : 900, easing: Easing.inOut(Easing.cubic) });
    const id = setTimeout(onDone, reduced ? 260 : 920);
    return () => clearTimeout(id);
  }, [t, onDone, reduced]);
  const light = useAnimatedStyle(() => ({ opacity: interpolate(t.value, [0, 0.6, 1], [1, 0.25, 0]) }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {!reduced ? Array.from({ length: 18 }, (_, i) => <WarpStreak key={i} index={i} t={t} />) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: dk('#F6F8FC', 'bg') }, light]} />
    </View>
  );
});
WarpIntro.displayName = 'WarpIntro';

const WarpStreak = ({ index, t }: { index: number; t: SharedValue<number> }) => {
  const a = (index / 18) * Math.PI * 2;
  const style = useAnimatedStyle(() => {
    const d = 40 + t.value * 420;
    return {
      opacity: interpolate(t.value, [0, 0.3, 1], [0, 0.9, 0]),
      transform: [{ translateX: Math.cos(a) * d }, { translateY: Math.sin(a) * d }, { rotate: `${a}rad` }, { scaleX: 1 + t.value * 6 }],
    };
  });
  return <Animated.View style={[styles.streak, { backgroundColor: index % 2 ? NEON.cyan : '#C4B5FD' }, style]} />;
};

/** Đếm ngược 3 – 2 – 1 – GO (chỉ chạy khi dữ liệu đã sẵn sàng). */
export const Countdown = memo(({ onDone }: { onDone: () => void }) => {
  const [n, setN] = useState(3);
  useEffect(() => {
    const id = setTimeout(() => {
      if (n > 0) setN(n - 1);
      else onDone();
    }, n > 0 ? 720 : 520);
    return () => clearTimeout(id);
  }, [n, onDone]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      <Animated.Text
        key={n}
        entering={ZoomIn.springify().damping(10)}
        exiting={FadeOut.duration(120)}
        style={[styles.countdown, { color: n === 0 ? NEON.cyan : NEON.text, textShadowColor: n === 0 ? NEON.cyan : NEON.purple }]}
      >
        {n === 0 ? noTranslate('GO!') : n}
      </Animated.Text>
    </View>
  );
});
Countdown.displayName = 'Countdown';

// ---------------------------------------------------------------------------

const ModalShell = ({ children }: { children: React.ReactNode }) => (
  <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: 'rgba(5,8,22,0.82)' }]}>
    <Animated.View entering={ZoomIn.springify().damping(14)} style={[styles.modal, { borderColor: 'rgba(139,92,246,0.55)', shadowColor: NEON.primary }]}>
      <LinearGradient colors={['#1C2146', '#121633']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
      {children}
    </Animated.View>
  </Animated.View>
);

const NeonButton = ({ label, onPress, icon, variant = 'primary' }: { label: string; onPress: () => void; icon?: React.ReactNode; variant?: 'primary' | 'ghost' | 'danger' }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
    {variant === 'primary' ? (
      <LinearGradient colors={[NEON.cyan, NEON.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.modalBtn}>
        {icon}
        <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>{label}</Text>
      </LinearGradient>
    ) : (
      <View
        style={[
          styles.modalBtn,
          { borderWidth: 1, borderColor: variant === 'danger' ? 'rgba(255,84,112,0.6)' : NEON.border, backgroundColor: variant === 'danger' ? 'rgba(255,84,112,0.1)' : 'rgba(148,163,184,0.08)' },
        ]}
      >
        {icon}
        <Text style={[styles.modalBtnText, { color: variant === 'danger' ? '#FFB3C0' : NEON.text }]}>{label}</Text>
      </View>
    )}
  </Pressable>
);

export const PauseModal = ({ soundOn, onResume, onToggleSound, onExit }: { soundOn: boolean; onResume: () => void; onToggleSound: () => void; onExit: () => void }) => (
  <ModalShell>
    <Text style={[styles.modalTitle, { color: NEON.text }]}>Tạm dừng</Text>
    <Text style={[styles.modalText, { color: NEON.textSoft }]}>Đồng hồ và mục tiêu đã dừng lại.</Text>
    <View style={{ gap: 10, marginTop: 18 }}>
      <NeonButton label="Chơi tiếp" onPress={onResume} icon={<Play size={18} color="#FFFFFF" />} />
      <NeonButton
        label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
        onPress={onToggleSound}
        variant="ghost"
        icon={soundOn ? <VolumeX size={18} color={NEON.text} /> : <Volume2 size={18} color={NEON.text} />}
      />
      <NeonButton label="Thoát game" onPress={onExit} variant="danger" icon={<LogOut size={18} color="#FFB3C0" />} />
    </View>
  </ModalShell>
);

export const ExitGameModal = ({ onStay, onExit }: { onStay: () => void; onExit: () => void }) => (
  <ModalShell>
    <Text style={[styles.modalTitle, { color: NEON.text }]}>Thoát ván chơi?</Text>
    <Text style={[styles.modalText, { color: NEON.textSoft }]}>Kết quả ván này sẽ không được lưu và không được cộng XP.</Text>
    <View style={{ gap: 10, marginTop: 18 }}>
      <NeonButton label="Chơi tiếp" onPress={onStay} icon={<Play size={18} color="#FFFFFF" />} />
      <NeonButton label="Thoát" onPress={onExit} variant="danger" icon={<LogOut size={18} color="#FFB3C0" />} />
    </View>
  </ModalShell>
);

const styles = StyleSheet.create({
  hud: { paddingHorizontal: 16, gap: 10 },
  hudRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hudBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel: { fontFamily: dsFont.medium, fontSize: 11, letterSpacing: 0.4 },
  progressCount: { fontFamily: dsFont.bold, fontSize: 12 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, overflow: 'hidden', justifyContent: 'center' },
  progressHead: { position: 'absolute', right: 0, width: 6, height: 6, borderRadius: 3, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1 },
  statValue: { fontFamily: dsFont.displayHeavy, fontSize: 15, minWidth: 20 },
  levelText: { fontFamily: dsFont.bold, fontSize: 12 },

  card: { marginHorizontal: 16, borderRadius: 18, borderWidth: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, overflow: 'visible' },
  corner: { position: 'absolute', width: 18, height: 18 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mission: { fontFamily: dsFont.bold, fontSize: 11, letterSpacing: 1.6 },
  seconds: { fontFamily: dsFont.displayHeavy, fontSize: 18, minWidth: 40, textAlign: 'right' },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2 },
  word: { fontFamily: dsFont.displayHeavy, fontSize: 30, lineHeight: 36 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  ipa: { fontFamily: dsFont.medium, fontSize: 14 },
  chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 },
  chipText: { fontFamily: dsFont.semibold, fontSize: 11 },
  speakWrap: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  speakRing: { position: 'absolute', width: 48, height: 48, borderRadius: 16, borderWidth: 2 },
  speakBtn: { width: 48, height: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  timerTrack: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 10 },
  timerFill: { height: '100%', borderRadius: 3 },

  feedback: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  feedbackPill: {
    minWidth: 170,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  feedbackStripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 2 },
  feedbackTitle: { fontFamily: dsFont.displayHeavy, fontSize: 20, letterSpacing: 1.5 },
  feedbackSub: { fontFamily: dsFont.semibold, fontSize: 12, marginTop: 1, textAlign: 'center' },
  popup: {
    position: 'absolute',
    width: 120,
    textAlign: 'center',
    fontFamily: dsFont.displayHeavy,
    fontSize: 20,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  streak: { position: 'absolute', left: '50%', top: '45%', width: 22, height: 2, borderRadius: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  countdown: { fontFamily: dsFont.displayHeavy, fontSize: 96, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 24 },
  modal: { width: '84%', maxWidth: 360, borderRadius: 22, borderWidth: 1, padding: 22, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 0 } },
  modalTitle: { fontFamily: dsFont.displayHeavy, fontSize: 24, textAlign: 'center' },
  modalText: { fontFamily: dsFont.medium, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  modalBtn: { height: 50, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  modalBtnText: { fontFamily: dsFont.bold, fontSize: 15 },
});
