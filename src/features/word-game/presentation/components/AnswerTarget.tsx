import React, { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { Pressable } from '@/src/core/components/PressableCompat';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { dsFont } from '@/src/theme/ds';
import { noTranslate } from '@/src/i18n/i18n';
import { NEON } from '../gameTheme';
import type { Bodies } from '../hooks/useTargetMotion';
import { EnergyOrb, type OrbTone } from './EnergyOrb';

export type TargetState = 'idle' | 'locked' | 'hit' | 'wrong' | 'answer' | 'dim';

interface AnswerTargetProps {
  index: number;
  roundKey: number;
  bodies: SharedValue<Bodies>;
  size: number;
  color: string;
  label: string;
  state: TargetState;
  interactive: boolean;
  reduced: boolean;
  active: boolean;
  onPress: (index: number) => void;
}

const fontFor = (size: number, label: string) => {
  const base = size >= 124 ? 15 : size >= 108 ? 14 : 13;
  return label.length > 26 ? base - 1 : base;
};

/**
 * Mục tiêu mang nghĩa tiếng Việt: vị trí đọc từ hệ chuyển động (UI thread), nên vùng chạm luôn
 * khớp với hình đang bay. Chỉ lớp năng lượng xoay — chữ luôn nằm ngang.
 */
export const AnswerTarget = memo(({ index, roundKey, bodies, size, color, label, state, interactive, reduced, active, onPress }: AnswerTargetProps) => {
  const enter = useSharedValue(0);
  const press = useSharedValue(1);
  const shake = useSharedValue(0);
  const fx = useSharedValue(1);

  useEffect(() => {
    enter.value = 0;
    enter.value = withDelay(index * 80, withSpring(1, { damping: 12, stiffness: 150 }));
  }, [roundKey, index, enter]);

  useEffect(() => {
    if (state === 'wrong') {
      shake.value = withSequence(
        withTiming(-8, { duration: 50 }),
        withTiming(8, { duration: 60 }),
        withTiming(-5, { duration: 60 }),
        withTiming(0, { duration: 60 }),
      );
    }
    if (state === 'hit') fx.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.quad) });
    else if (state === 'answer') fx.value = withSequence(withTiming(1.1, { duration: 220 }), withSpring(1.04));
    else fx.value = withTiming(1, { duration: 160 });
  }, [state, shake, fx]);

  const style = useAnimatedStyle(() => {
    const b = bodies.value;
    const x = b.rx[index] ?? -999;
    const y = b.ry[index] ?? -999;
    const hit = state === 'hit';
    return {
      opacity: (hit ? fx.value : 1) * enter.value * (state === 'dim' ? 0.35 : 1),
      transform: [
        { translateX: x - size / 2 + shake.value },
        { translateY: y - size / 2 },
        { scale: enter.value * press.value * (hit ? 1 + (1 - fx.value) * 0.35 : fx.value) },
      ],
    };
  });

  const tone: OrbTone = state === 'hit' || state === 'answer' ? 'correct' : state === 'wrong' ? 'wrong' : state === 'dim' ? 'dim' : 'normal';
  const textWidth = size * 0.66;

  return (
    <Animated.View style={[styles.wrap, { width: size, height: size }, style]}>
      <Pressable
        onPress={() => onPress(index)}
        onPressIn={() => interactive && (press.value = withTiming(0.94, { duration: 70 }))}
        onPressOut={() => (press.value = withSpring(1, { damping: 10 }))}
        disabled={!interactive}
        accessibilityRole="button"
        accessibilityLabel={noTranslate(`Mục tiêu: ${label}`)}
        // Vùng chạm = hình vuông nội tiếp lõi tròn: hai mục tiêu đủ xa thì vùng chạm không chồng nhau
        hitSlop={0}
        style={{ position: 'absolute', left: size * 0.14, top: size * 0.14, width: size * 0.72, height: size * 0.72 }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', left: -size * 0.14, top: -size * 0.14 }}>
          <EnergyOrb size={size} color={color} uid={`orb-${roundKey}-${index}`} tone={tone} reduced={reduced} active={active} />
        </View>
        {state === 'locked' ? (
          <View
            pointerEvents="none"
            style={[styles.lock, { left: -size * 0.14 - 4, top: -size * 0.14 - 4, width: size + 8, height: size + 8, borderColor: NEON.cyan, borderRadius: size / 2 + 4 }]}
          />
        ) : null}
        <View pointerEvents="none" style={styles.labelBox}>
          <Text
            style={[styles.label, { width: textWidth, fontSize: fontFor(size, label), lineHeight: fontFor(size, label) + 4, color: '#F8FAFC' }]}
            numberOfLines={4}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {/* Nghĩa tiếng Việt là đáp án: không dịch khi đổi sang English */}
            {noTranslate(label)}
          </Text>
        </View>
        {state === 'wrong' || state === 'answer' ? (
          <View
            pointerEvents="none"
            style={[styles.badge, { backgroundColor: state === 'wrong' ? NEON.error : NEON.success, right: -size * 0.04, top: -size * 0.08 }]}
          >
            {state === 'wrong' ? <X size={14} color="#FFFFFF" strokeWidth={3} /> : <Check size={14} color="#FFFFFF" strokeWidth={3} />}
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
});
AnswerTarget.displayName = 'AnswerTarget';

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, top: 0 },
  labelBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  label: {
    fontFamily: dsFont.semibold,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  lock: { position: 'absolute', borderWidth: 2, borderStyle: 'dashed' },
  badge: { position: 'absolute', width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
