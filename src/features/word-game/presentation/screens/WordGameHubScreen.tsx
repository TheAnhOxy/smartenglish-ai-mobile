import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Clock3, Layers } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { haptic } from '@/src/components/ds/feedback';
import { dsFont } from '@/src/theme/ds';
import { LEVEL_GROUPS, WORD_COUNTS, levelGroupOf, type LevelGroup } from '../../application/wordShooter';
import { fetchGameWordPool, readBestScores } from '../../data/wordGameApi';
import { SETUP } from '../gameTheme';
import { DifficultyCard, GameHeroBanner, StartGameButton, WordCountTile } from '../components/SetupParts';

/**
 * Màn thiết lập trò chơi (mục "Trò chơi" trong tab Học): giao diện sáng kiểu ứng dụng học tập.
 * Chọn cụm trình độ + số từ, tải sẵn kho từ rồi mới vào màn chơi (màn chơi dùng lại dữ liệu đã tải).
 */
export const WordGameHubScreen = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [groupKey, setGroupKey] = useState<LevelGroup['key']>('intermediate');
  const [count, setCount] = useState(50);
  const [best, setBest] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const group = levelGroupOf(groupKey);

  useFocusEffect(
    useCallback(() => {
      setBest(readBestScores());
      setLoading(false);
    }, []),
  );

  const pickGroup = (key: LevelGroup['key']) => {
    if (key === groupKey) return;
    haptic('select');
    setGroupKey(key);
  };
  const pickCount = (n: number) => {
    if (n === count) return;
    haptic('select');
    setCount(n);
  };

  const start = async () => {
    if (loading) return;
    haptic('medium');
    setLoading(true);
    try {
      // Cùng khóa với màn chơi (session 0) → vào game có dữ liệu ngay, đếm ngược không phải chờ
      await queryClient.fetchQuery({
        queryKey: ['word-shooter-pool', group.key, count, 0],
        queryFn: () => fetchGameWordPool(group, count),
        staleTime: 0,
      });
      router.push({ pathname: '/(student)/practice/game/shooter', params: { group: group.key, count: String(count) } } as never);
    } catch {
      setLoading(false);
      Alert.alert('Không tải được từ vựng', 'Kiểm tra kết nối mạng rồi thử lại.');
    }
  };

  // Thời gian tối đa của một ván nếu dùng hết giờ mỗi từ (tính từ cấu hình thật)
  const maxMinutes = Math.ceil((count * group.seconds) / 60);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(320)}>
        <GameHeroBanner />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(60).duration(300)} style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Chọn cấp độ</Text>
        <Text style={styles.sectionHint}>Cấp càng cao càng nhiều mục tiêu và ít thời gian hơn.</Text>
      </Animated.View>
      <View style={{ gap: 10 }}>
        {LEVEL_GROUPS.map((g, i) => (
          <Animated.View key={g.key} entering={FadeInDown.delay(100 + i * 70).duration(320)}>
            <DifficultyCard group={g} selected={g.key === groupKey} best={best[g.key]} onSelect={() => pickGroup(g.key)} />
          </Animated.View>
        ))}
      </View>

      <Animated.View entering={FadeInDown.delay(320).duration(300)} style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Số từ mỗi ván</Text>
        <Text style={styles.sectionHint}>Từ được chọn ngẫu nhiên theo cấp độ, mỗi ván một bộ khác nhau.</Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(360).duration(300)} style={styles.tiles}>
        {WORD_COUNTS.map((n) => (
          <WordCountTile key={n} value={n} selected={n === count} onSelect={() => pickCount(n)} />
        ))}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(400).duration(300)} style={styles.summary}>
        <View style={styles.summaryItem}>
          <Layers size={15} color={SETUP.primary} />
          <Text style={styles.summaryText}>
            {count} từ · {group.levels.join('–')}
          </Text>
        </View>
        <View style={styles.summaryItem}>
          <Clock3 size={15} color={SETUP.primary} />
          <Text style={styles.summaryText}>Tối đa {maxMinutes} phút</Text>
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(440).duration(300)} style={{ marginTop: 16 }}>
        <StartGameButton count={count} loading={loading} disabled={false} onPress={start} />
      </Animated.View>
    </ScrollView>
  );
};

/** Tên theo kiến trúc mới (màn thiết lập trò chơi). */
export const GameSetupScreen = WordGameHubScreen;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: SETUP.bg },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 130 },
  sectionHead: { marginTop: 24, marginBottom: 12 },
  sectionTitle: { fontFamily: dsFont.bold, fontSize: 18, color: SETUP.text },
  sectionHint: { fontFamily: dsFont.medium, fontSize: 13, color: SETUP.textSoft, marginTop: 3 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  summary: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: SETUP.bgSoft,
  },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryText: { fontFamily: dsFont.semibold, fontSize: 13, color: SETUP.primaryDark },
});
