import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Easing,
  cancelAnimation,
  runOnJS,
  runOnUI,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Pressable } from '@/src/core/components/PressableCompat';
import { speakText, stopSpeech } from '@/src/core/services/speechService';
import { haptic, playSound } from '@/src/components/ds/feedback';
import { useAuthStore } from '@/src/core/flows/authStore';
import { dsFont } from '@/src/theme/ds';
import {
  hitScore,
  levelGroupOf,
  makeRound,
  MAX_WORDS,
  MIN_WORDS,
  pickGameWords,
  shuffle,
  type GameRound,
} from '../../application/wordShooter';
import { awardGameXp, fetchGameWordPool, saveBestScore } from '../../data/wordGameApi';
import { MOTION, NEON, ORB_COLORS } from '../gameTheme';
import { useTargetMotion, type Arena } from '../hooks/useTargetMotion';
import { AnswerTarget, type TargetState } from '../components/AnswerTarget';
import { Spaceship } from '../components/Spaceship';
import { ExplosionEffect, LaserProjectile, SpaceBackground } from '../components/SpaceFx';
import {
  Countdown,
  ExitGameModal,
  GameFeedback,
  GameHUD,
  PauseModal,
  ScorePopup,
  VocabularyCard,
  WarpIntro,
  type FeedbackKind,
} from '../components/GameUI';
import { GameResult, type RoundResult, type XpStatus } from '../components/GameResult';

type Phase = 'intro' | 'countdown' | 'spawning' | 'playing' | 'firing' | 'feedback' | 'paused' | 'done';

const SHIP_ZONE = 124; // vùng phi thuyền ở đáy (không có mục tiêu)
const FEEDBACK_LANE = 50; // dải thông báo ngay trên phi thuyền
const SHIP_SIZE = 92;
const NOSE = SHIP_SIZE * 0.44; // từ tâm phi thuyền tới mũi (điểm phát laser)

/** Kích thước mục tiêu theo vùng chơi thực tế và số mục tiêu (đủ chỗ cho 5 mục tiêu không chồng nhau). */
const orbSizeFor = (n: number, arena: Arena) => {
  const cfg = n <= 3 ? { max: 134, frac: 0.36 } : n === 4 ? { max: 124, frac: 0.33 } : { max: 114, frac: 0.3 };
  const fit = Math.sqrt((Math.max(1, arena.w) * Math.max(1, arena.h)) / (n * 2.7));
  return Math.max(84, Math.floor(Math.min(cfg.max, arena.w * cfg.frac || cfg.max, fit)));
};

const praise = (combo: number, fast: boolean): { title: string; kind: FeedbackKind } => {
  if (combo >= 10) return { title: 'UNSTOPPABLE', kind: 'combo' };
  if (combo >= 5) return { title: 'AMAZING', kind: 'combo' };
  if (combo >= 3) return { title: `COMBO x${combo}`, kind: 'combo' };
  if (fast) return { title: 'PERFECT', kind: 'correct' };
  return { title: 'NICE SHOT', kind: 'correct' };
};

export const WordShooterScreen = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const reduced = useReducedMotion();
  const currentUser = useAuthStore((s) => s.currentUser);
  const params = useLocalSearchParams<{ group?: string; count?: string }>();
  const group = levelGroupOf(params.group);
  const motion = MOTION[group.key];
  const count = Math.min(MAX_WORDS, Math.max(MIN_WORDS, Number(params.count) || MIN_WORDS));
  const [session, setSession] = useState(0);

  // Cùng khóa với màn thiết lập (đã tải trước khi bấm Bắt đầu)
  const poolQuery = useQuery({
    queryKey: ['word-shooter-pool', group.key, count, session],
    queryFn: () => fetchGameWordPool(group, count),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const pool = useMemo(() => poolQuery.data ?? [], [poolQuery.data]);
  const words = useMemo(() => pickGameWords(pool, count), [pool, count]);
  const ready = !poolQuery.isLoading && !poolQuery.isError && words.length >= 10;

  // ---------- Trạng thái ván (business state) ----------
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [round, setRound] = useState<GameRound | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [targetStates, setTargetStates] = useState<TargetState[]>([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(group.seconds);
  const [timedOut, setTimedOut] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [modal, setModal] = useState<'none' | 'pause' | 'exit'>('none');
  const [feedback, setFeedback] = useState<{ kind: FeedbackKind; title: string; subtitle?: string; key: number } | null>(null);
  const [popup, setPopup] = useState<{ x: number; y: number; text: string; color: string; key: number } | null>(null);
  const [boom, setBoom] = useState<{ x: number; y: number; color: string; key: number } | null>(null);
  const [newRecord, setNewRecord] = useState(false);
  const [xp, setXp] = useState<XpStatus>({ kind: 'idle' });
  const [durationSec, setDurationSec] = useState(0);
  const [field, setField] = useState({ w: 0, h: 0 });
  const [introShown, setIntroShown] = useState(true);

  // ---------- Animation state (UI thread) ----------
  const running = useSharedValue(0);
  const radius = useSharedValue(50);
  const arenaSv = useSharedValue<Arena>({ w: 0, h: 0 });
  const timer = useSharedValue(1);
  const shipAngle = useSharedValue(0);
  const recoil = useSharedValue(0);
  const entry = useSharedValue(0);
  const laserFromX = useSharedValue(0);
  const laserFromY = useSharedValue(0);
  const laserToX = useSharedValue(0);
  const laserToY = useSharedValue(0);
  const laserProgress = useSharedValue(0);
  const laserOpacity = useSharedValue(0);
  const { bodies, spawn } = useTargetMotion({
    radius,
    arena: arenaSv,
    speed: motion.speed * (reduced ? 0.35 : 1),
    wobble: reduced ? 3 : motion.wobble,
    cycle: motion.cycle,
    running,
  });

  // ---------- Refs cho luồng logic (mỗi câu chỉ có một kết quả) ----------
  const token = useRef(0);
  const answered = useRef(false);
  const deadline = useRef(0);
  const remaining = useRef(group.seconds * 1000);
  const clock = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const modalRef = useRef<'none' | 'pause' | 'exit'>('none');
  const phaseRef = useRef<Phase>('intro');
  const playStart = useRef(0);
  const pausedAt = useRef(0);
  const pausedTotal = useRef(0);
  const soundRef = useRef(true);
  phaseRef.current = phase;
  modalRef.current = modal;
  soundRef.current = soundOn;

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const clearClock = useCallback(() => {
    if (clock.current) clearTimeout(clock.current);
    clock.current = null;
    cancelAnimation(timer);
  }, [timer]);

  // ---------- Bố trí vùng chơi (theo kích thước thật của thiết bị) ----------
  const arenaH = Math.max(0, field.h - SHIP_ZONE - FEEDBACK_LANE);
  const arena: Arena = useMemo(() => ({ w: field.w, h: arenaH }), [field.w, arenaH]);
  const orbSize = orbSizeFor(group.gems, arena);
  const ship = { x: field.w / 2, y: field.h - SHIP_ZONE / 2 - 4 };
  useEffect(() => {
    arenaSv.value = arena;
    radius.value = orbSize / 2;
  }, [arena, orbSize, arenaSv, radius]);

  const onFieldLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - field.w) > 1 || Math.abs(height - field.h) > 1) setField({ w: width, h: height });
  };

  // ---------- Âm thanh / phát âm ----------
  const speak = useCallback((text: string) => {
    setSpeaking(true);
    void speakText(text, { language: 'en-US', rate: 0.9, onDone: () => setSpeaking(false), onError: () => setSpeaking(false) });
  }, []);
  const sfx = (name: 'correct' | 'wrong' | 'select' | 'fanfare') => {
    if (soundRef.current) playSound(name, name === 'select' ? 0.35 : 0.55);
  };

  // ---------- Đồng hồ (thanh thời gian và hết giờ cùng một mốc deadline) ----------
  const onTimeout = useRef<(t: number) => void>(() => undefined);
  const startClock = useCallback(
    (ms: number) => {
      clearClock();
      const t = token.current;
      deadline.current = Date.now() + ms;
      timer.value = withTiming(0, { duration: ms, easing: Easing.linear });
      clock.current = setTimeout(() => onTimeout.current(t), ms);
    },
    [clearClock, timer],
  );

  useEffect(() => {
    if (phase !== 'playing') return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [phase, index]);

  // ---------- Vòng chơi ----------
  const startRound = useCallback(
    (i: number) => {
      const target = words[i];
      if (!target) return;
      token.current += 1;
      answered.current = false;
      const r = makeRound(target, pool, group.gems);
      setRound(r);
      setIndex(i);
      // Màu chỉ để trang trí: xáo độc lập với vị trí và đáp án đúng
      setColors(shuffle([...ORB_COLORS]).slice(0, r.options.length));
      setTargetStates(r.options.map(() => 'idle'));
      setTimedOut(false);
      setFeedback(null);
      setBoom(null);
      setSecondsLeft(group.seconds);
      timer.value = 1;
      shipAngle.value = withTiming(0, { duration: 220 });
      laserOpacity.value = 0;
      spawn(r.options.length);
      running.value = 1;
      setPhase('spawning');
      if (soundRef.current) speak(target.word);
      // Đồng hồ chỉ chạy khi mục tiêu đã xuất hiện xong và có thể bắn
      later(() => {
        if (modalRef.current !== 'none') {
          remaining.current = group.seconds * 1000;
          running.value = 0;
          setPhase('paused');
          return;
        }
        setPhase('playing');
        startClock(group.seconds * 1000);
      }, 460);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, pool, group.gems, group.seconds, spawn, startClock, speak],
  );

  const awardXp = useCallback(
    (finalResults: RoundResult[]) => {
      const correctWords = finalResults.filter((x) => x.correct).map((x) => x.word);
      if (!currentUser) return setXp({ kind: 'guest' });
      if (correctWords.length === 0) return setXp({ kind: 'none' });
      setXp({ kind: 'saving' });
      awardGameXp(correctWords)
        .then((res) => {
          setXp(res.reviewed === 0 ? { kind: 'error' } : { kind: 'done', xp: res.xp });
          void queryClient.invalidateQueries();
        })
        .catch(() => setXp({ kind: 'error' }));
    },
    [currentUser, queryClient],
  );

  const finish = useCallback(
    (finalScore: number, finalResults: RoundResult[]) => {
      clearClock();
      running.value = 0;
      void stopSpeech();
      const playMs = Date.now() - playStart.current - pausedTotal.current;
      setDurationSec(Math.max(0, Math.round(playMs / 1000)));
      setNewRecord(saveBestScore(group.key, finalScore));
      setPhase('done');
      if (soundRef.current) playSound('fanfare', 0.6);
      awardXp(finalResults);
    },
    [clearClock, running, group.key, awardXp],
  );

  const goNext = useCallback(
    (finalScore: number, finalResults: RoundResult[], from: number) => {
      if (from + 1 >= words.length) finish(finalScore, finalResults);
      else startRound(from + 1);
    },
    [words.length, finish, startRound],
  );

  // Hết giờ: chỉ xử lý nếu câu chưa có kết quả (không chồng với bắn đúng/sai)
  onTimeout.current = (t: number) => {
    if (t !== token.current || answered.current || !round) return;
    answered.current = true;
    clearClock();
    running.value = 0;
    setTimedOut(true);
    setCombo(0);
    setTargetStates(round.options.map((_, k) => (k === round.answerIndex ? 'answer' : 'dim')));
    setFeedback({ kind: 'timeout', title: "TIME'S UP", subtitle: 'Đáp án đúng đang sáng xanh', key: Date.now() });
    haptic('warning');
    sfx('wrong');
    const nextResults = [...results, { word: round.target, correct: false, timedOut: true }];
    setResults(nextResults);
    setPhase('feedback');
    const from = index;
    later(() => goNext(score, nextResults, from), 1700);
  };

  const onImpact = (i: number, x: number, y: number, secLeft: number) => {
    if (!round) return;
    laserOpacity.value = withTiming(0, { duration: 120 });
    running.value = 0;
    const correct = i === round.answerIndex;
    let nextScore = score;
    if (correct) {
      const gained = hitScore(combo, secLeft, group.seconds);
      const nextCombo = combo + 1;
      nextScore = score + gained;
      setScore(nextScore);
      setCombo(nextCombo);
      setBestCombo((b) => Math.max(b, nextCombo));
      setTargetStates(round.options.map((_, k) => (k === i ? 'hit' : 'dim')));
      setBoom({ x, y, color: NEON.success, key: Date.now() });
      setPopup({ x, y, text: `+${gained}`, color: NEON.gold, key: Date.now() });
      const p = praise(nextCombo, secLeft >= group.seconds * 0.75);
      setFeedback({ kind: p.kind, title: p.title, subtitle: `+${gained} điểm`, key: Date.now() });
      haptic('success');
      sfx('correct');
    } else {
      setCombo(0);
      setTargetStates(round.options.map((_, k) => (k === i ? 'wrong' : k === round.answerIndex ? 'answer' : 'dim')));
      setBoom({ x, y, color: NEON.error, key: Date.now() });
      setFeedback({ kind: 'wrong', title: 'WRONG TARGET', subtitle: 'Đáp án đúng đang sáng xanh', key: Date.now() });
      haptic('error');
      sfx('wrong');
    }
    const nextResults = [...results, { word: round.target, correct, timedOut: false, chosen: round.options[i] }];
    setResults(nextResults);
    setPhase('feedback');
    const from = index;
    later(() => goNext(nextScore, nextResults, from), correct ? 950 : 1700);
  };

  /** Bắn: khóa mục tiêu, xoay phi thuyền theo vị trí thật của mục tiêu, laser bay tới đúng điểm đó. */
  const shoot = (i: number) => {
    if (phaseRef.current !== 'playing' || answered.current || modalRef.current !== 'none') return;
    answered.current = true;
    const secLeft = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
    clearClock();
    setPhase('firing');
    setTargetStates((s) => s.map((v, k) => (k === i ? 'locked' : v)));
    sfx('select');
    haptic('light');
    const sx = ship.x;
    const sy = ship.y;
    const turn = reduced ? 60 : 130;
    runOnUI((idx: number) => {
      'worklet';
      // Khóa mục tiêu tại đúng vị trí đang hiển thị
      bodies.modify((b) => {
        'worklet';
        b.frozen[idx] = 1;
        return b;
      });
      const tx = bodies.value.rx[idx];
      const ty = bodies.value.ry[idx];
      const ang = Math.atan2(tx - sx, -(ty - sy));
      const mx = sx + Math.sin(ang) * NOSE;
      const my = sy - Math.cos(ang) * NOSE;
      shipAngle.value = withTiming((ang * 180) / Math.PI, { duration: turn, easing: Easing.out(Easing.quad) });
      recoil.value = withDelay(turn, withSequence(withTiming(1, { duration: 60 }), withSpring(0, { damping: 9 })));
      laserFromX.value = mx;
      laserFromY.value = my;
      laserToX.value = tx;
      laserToY.value = ty;
      laserProgress.value = 0;
      laserOpacity.value = withDelay(turn - 10, withTiming(1, { duration: 20 }));
      const dist = Math.sqrt((tx - mx) * (tx - mx) + (ty - my) * (ty - my));
      laserProgress.value = withDelay(
        turn,
        withTiming(1, { duration: Math.min(260, 120 + dist * 0.35), easing: Easing.in(Easing.quad) }, (done) => {
          if (done) runOnJS(onImpact)(idx, tx, ty, secLeft);
        }),
      );
    })(i);
  };

  // ---------- Tạm dừng / tiếp tục / thoát ----------
  const pauseGame = useCallback(
    (kind: 'pause' | 'exit') => {
      setModal(kind);
      modalRef.current = kind;
      if (!pausedAt.current) pausedAt.current = Date.now();
      if (phaseRef.current === 'playing') {
        remaining.current = Math.max(400, deadline.current - Date.now());
        clearClock();
        running.value = 0;
        setPhase('paused');
      }
    },
    [clearClock, running],
  );

  const resumeGame = () => {
    setModal('none');
    modalRef.current = 'none';
    if (pausedAt.current) pausedTotal.current += Date.now() - pausedAt.current;
    pausedAt.current = 0;
    if (phaseRef.current === 'paused') {
      running.value = 1;
      setPhase('playing');
      startClock(remaining.current);
    }
  };

  const leave = useCallback(() => {
    clearClock();
    running.value = 0;
    timers.current.forEach(clearTimeout);
    void stopSpeech();
    if (router.canGoBack()) router.back();
    else router.replace('/(student)/learn?tab=game' as never);
  }, [clearClock, router, running]);

  const onExitPress = () => {
    if (phase === 'intro' || !ready) return leave();
    pauseGame('exit');
  };

  // Ứng dụng chuyển xuống nền → tự tạm dừng
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && phaseRef.current === 'playing' && modalRef.current === 'none') pauseGame('pause');
    });
    return () => sub.remove();
  }, [pauseGame]);

  // Dọn dẹp khi rời màn
  useEffect(
    () => () => {
      if (clock.current) clearTimeout(clock.current);
      timers.current.forEach(clearTimeout);
      void stopSpeech();
    },
    [],
  );

  // ---------- Vào game: sáng → tối + vệt sao, rồi đếm ngược khi dữ liệu đã sẵn sàng ----------
  const onIntroDone = useCallback(() => setIntroShown(false), []);
  useEffect(() => {
    if (ready && !introShown && phase === 'intro') setPhase('countdown');
  }, [ready, introShown, phase]);
  useEffect(() => {
    if (phase === 'countdown') entry.value = withTiming(1, { duration: reduced ? 200 : 900, easing: Easing.out(Easing.back(1.2)) });
  }, [phase, entry, reduced]);

  const onGo = useCallback(() => {
    playStart.current = Date.now();
    pausedTotal.current = 0;
    startRound(0);
  }, [startRound]);

  const replay = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setResults([]);
    setRound(null);
    setIndex(0);
    setNewRecord(false);
    setXp({ kind: 'idle' });
    entry.value = 0;
    setPhase('intro');
    setSession((x) => x + 1);
  };

  const toggleSound = () => {
    if (soundOn) void stopSpeech();
    setSoundOn(!soundOn);
  };

  // ---------- Kết quả ----------
  if (phase === 'done') {
    return (
      <GameResult
        levelLabel={`${group.label} · ${group.levels.join('–')}`}
        score={score}
        results={results}
        bestCombo={bestCombo}
        durationSec={durationSec}
        newRecord={newRecord}
        xp={xp}
        reduced={reduced}
        onRetryXp={() => awardXp(results)}
        onReplay={replay}
        onSetup={leave}
      />
    );
  }

  const active = modal === 'none' && phase !== 'paused';
  const interactive = phase === 'playing' && modal === 'none';

  return (
    <View style={[styles.root, { backgroundColor: NEON.bg }]}>
      <SpaceBackground width={field.w || 400} height={(field.h || 600) + 320} active={active} reduced={reduced} />

      <View style={{ paddingTop: insets.top + 6, gap: 10 }}>
        <GameHUD
          index={index + (phase === 'feedback' ? 1 : 0)}
          total={words.length || count}
          score={score}
          combo={combo}
          levelLabel={`${group.label} · ${group.levels.join('–')}`}
          soundOn={soundOn}
          canPause={phase === 'playing'}
          onExit={onExitPress}
          onPause={() => pauseGame('pause')}
          onToggleSound={toggleSound}
        />
        {round ? (
          <VocabularyCard
            roundKey={index}
            word={round.target.word}
            ipa={round.target.ipa}
            partOfSpeech={round.target.partOfSpeech}
            level={round.target.level}
            speaking={speaking}
            onSpeak={() => speak(round.target.word)}
            timer={timer}
            secondsLeft={secondsLeft}
            timedOut={timedOut}
          />
        ) : (
          <View style={[styles.cardPlaceholder, { borderColor: 'rgba(34,211,238,0.25)', backgroundColor: 'rgba(22,27,53,0.6)' }]}>
            <Text style={[styles.placeholderText, { color: NEON.textSoft }]}>Chuẩn bị nhiệm vụ...</Text>
          </View>
        )}
      </View>

      {/* Vùng chơi: mục tiêu (trên) · dải thông báo · phi thuyền (đáy) — cùng một hệ tọa độ */}
      <View style={[styles.field, { marginBottom: insets.bottom }]} onLayout={onFieldLayout}>
        {round && field.w > 0
          ? round.options.map((label, i) => (
              <AnswerTarget
                key={`${index}-${i}`}
                index={i}
                roundKey={index}
                bodies={bodies}
                size={orbSize}
                color={colors[i] ?? NEON.cyan}
                label={label}
                state={targetStates[i] ?? 'idle'}
                interactive={interactive}
                reduced={reduced}
                active={active}
                onPress={shoot}
              />
            ))
          : null}

        <LaserProjectile
          fromX={laserFromX}
          fromY={laserFromY}
          toX={laserToX}
          toY={laserToY}
          progress={laserProgress}
          opacity={laserOpacity}
          color={NEON.cyan}
        />
        {boom ? <ExplosionEffect key={boom.key} x={boom.x} y={boom.y} size={orbSize * 1.1} color={boom.color} reduced={reduced} /> : null}
        {popup ? <ScorePopup key={popup.key} x={popup.x} y={popup.y} text={popup.text} color={popup.color} /> : null}

        {field.w > 0 ? (
          <>
            <View pointerEvents="none" style={[styles.feedbackLane, { top: arenaH + 2 }]}>
              {feedback ? <GameFeedback key={feedback.key} kind={feedback.kind} title={feedback.title} subtitle={feedback.subtitle} /> : null}
            </View>
            <View pointerEvents="none" style={{ position: 'absolute', left: ship.x - SHIP_SIZE / 2, top: ship.y - SHIP_SIZE / 2 }}>
              <Spaceship size={SHIP_SIZE} angle={shipAngle} recoil={recoil} entry={entry} active={active} reduced={reduced} />
            </View>
          </>
        ) : null}
      </View>

      {/* Đang tải / lỗi */}
      {poolQuery.isLoading && !introShown ? (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <ActivityIndicator color={NEON.cyan} />
          <Text style={[styles.loadingText, { color: NEON.textSoft }]}>Đang chuẩn bị kho từ vựng...</Text>
        </View>
      ) : null}
      {!poolQuery.isLoading && !ready ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: 'rgba(5,8,22,0.86)', paddingHorizontal: 32 }]}>
          <Text style={[styles.errorTitle, { color: NEON.text }]}>
            {poolQuery.isError ? 'Không tải được từ vựng' : 'Chưa đủ từ vựng cho trình độ này'}
          </Text>
          <Text style={[styles.loadingText, { color: NEON.textSoft }]}>
            {poolQuery.isError ? 'Kiểm tra kết nối mạng rồi thử lại.' : 'Hãy chọn cụm trình độ khác.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 18 }}>
            <Pressable onPress={leave} accessibilityRole="button">
              <View style={[styles.errBtn, { borderWidth: 1, borderColor: NEON.border }]}>
                <Text style={[styles.errBtnText, { color: NEON.text }]}>Quay lại</Text>
              </View>
            </Pressable>
            {poolQuery.isError ? (
              <Pressable onPress={() => poolQuery.refetch()} accessibilityRole="button">
                <LinearGradient colors={[NEON.cyan, NEON.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.errBtn}>
                  <Text style={[styles.errBtnText, { color: '#FFFFFF' }]}>Thử lại</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {phase === 'countdown' && modal === 'none' ? <Countdown onDone={onGo} /> : null}
      {introShown ? <WarpIntro onDone={onIntroDone} reduced={reduced} /> : null}

      {modal === 'pause' ? <PauseModal soundOn={soundOn} onResume={resumeGame} onToggleSound={toggleSound} onExit={() => setModal('exit')} /> : null}
      {modal === 'exit' ? <ExitGameModal onStay={resumeGame} onExit={leave} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  field: { flex: 1, marginTop: 6 },
  feedbackLane: { position: 'absolute', left: 0, right: 0, height: FEEDBACK_LANE, alignItems: 'center', justifyContent: 'center' },
  cardPlaceholder: { marginHorizontal: 16, height: 112, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  placeholderText: { fontFamily: dsFont.medium, fontSize: 13 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontFamily: dsFont.medium, fontSize: 13, textAlign: 'center' },
  errorTitle: { fontFamily: dsFont.bold, fontSize: 18, textAlign: 'center' },
  errBtn: { height: 48, paddingHorizontal: 22, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  errBtnText: { fontFamily: dsFont.bold, fontSize: 15 },
});
