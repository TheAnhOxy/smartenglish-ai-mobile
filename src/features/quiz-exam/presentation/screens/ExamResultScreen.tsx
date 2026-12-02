import React, { useState, useMemo } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Trophy,
  CheckCircle2,
  XCircle,
  Clock,
  Target,
  Sparkles,
  Headphones,
  BookOpen,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Check,
  Award,
} from '@/src/components/ds/icons';
import { useExamResultQuery } from '../../application/useExamAttempt';
import { AssignmentSubmitBanner } from '@/src/features/class-membership/presentation/components/AssignmentSubmitBanner';

import { colors } from '@/src/theme/colors';
import { font } from '@/src/theme/typography';
import { ds, dsFont } from '@/src/theme/ds';
import { ResultCelebrationHero } from '../components/ResultCelebrationHero';
import { BackButton } from '@/src/core/components/BackButton';
import { PracticeFeedbackCard } from '@/src/features/practice-feedback/presentation/components/PracticeFeedbackCard';
import type { PracticeSkill, SessionFeedbackInput } from '@/src/features/practice-feedback/data/practiceFeedbackApi';
import { dk } from '@/src/theme/themeMode';

export function ExamResultScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ attemptId?: string; answers?: string; timeSpent?: string }>();
  const parsedAttemptId = Number(params.attemptId);
  const attemptId = Number.isInteger(parsedAttemptId) && parsedAttemptId > 0 ? parsedAttemptId : null;
  const resultQuery = useExamResultQuery(attemptId);

  const result = resultQuery.data ?? null;
  const questions = result?.questions ?? [];
  const isToeicResult = result?.scoringType === 'TOEIC_ESTIMATED' || (result?.category ? String(result.category).toUpperCase().startsWith('TOEIC') : false);
  const userAnswers = useMemo(() => Object.fromEntries(
    questions.filter((q) => q.selectedAnswer).map((q) => [q.id, q.selectedAnswer])
  ), [questions]);

  const NL = '\n';
  // Dữ liệu buổi làm đề gửi cho AI nhận xét: điểm, các câu sai (đề, đáp án chọn, đáp án đúng)
  const feedbackInput = useMemo<SessionFeedbackInput | null>(() => {
    if (!result || !attemptId || questions.length === 0) return null;
    const cat = String(result.category || '').toUpperCase();
    const listeningCount = questions.filter((q) => ['PART_1', 'PART_2', 'PART_3', 'PART_4'].includes(q.part)).length;
    const skill: PracticeSkill = cat.includes('LISTEN')
      ? 'LISTENING'
      : cat.includes('READ')
        ? 'READING'
        : cat.includes('VOCAB')
          ? 'VOCABULARY'
          : cat.startsWith('TOEIC')
            ? listeningCount * 2 >= questions.length ? 'LISTENING' : 'READING'
            : 'GRAMMAR';
    const wrong = questions.filter((q) => q.selectedAnswer && q.selectedAnswer !== q.correctAnswer);
    const skipped = questions.filter((q) => !q.selectedAnswer).length;
    const lines = wrong.slice(0, 15).map(
      (q, i) => `${i + 1}. [${q.partLabel || q.part}] ${String(q.questionText || '').slice(0, 220)} | chọn: ${q.selectedAnswer} | đúng: ${q.correctAnswer}`,
    );
    // Kết quả từng câu: backend phân loại kỹ năng con và cập nhật năng lực (Elo/Rasch) cho Nghe/Đọc
    const items =
      skill === 'LISTENING' || skill === 'READING'
        ? questions.slice(0, 250).map((q) => ({
            itemId: String(q.id),
            part: q.part || null,
            question: String(q.questionText || '').slice(0, 500),
            correct: q.selectedAnswer ? q.selectedAnswer === q.correctAnswer : null,
            cefrLevel: result.cefrLevel || null,
          }))
        : undefined;
    return {
      skill,
      items,
      title: result.title || 'Bài luyện đề',
      score: result.scorePercentage ?? null,
      cefrLevel: result.cefrLevel || null,
      sourceId: `exam-${attemptId}`,
      details: [
        `Loại đề: ${cat || 'không rõ'}. Tổng ${questions.length} câu, đúng ${result.correctAnswers ?? 0}, sai ${wrong.length}, bỏ trống ${skipped}.`,
        wrong.length ? ['Các câu sai:', ...lines].join(NL) : 'Không có câu sai.',
      ].join(NL),
    };
  }, [result, attemptId, questions]);

  const [expandedQId, setExpandedQId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'ALL' | 'CORRECT' | 'WRONG'>('ALL');

  // Compute stats
  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    let listeningCorrect = 0;
    let listeningTotal = 0;
    let readingCorrect = 0;
    let readingTotal = 0;

    const partStats: { [key: string]: { correct: number; total: number; name: string } } = {};

    questions.forEach((q) => {
      const isListening = isToeicResult && ['PART_1', 'PART_2', 'PART_3', 'PART_4'].includes(q.part);
      if (isToeicResult) {
        if (isListening) listeningTotal++;
        else readingTotal++;
      }

      if (!partStats[q.part]) partStats[q.part] = { correct: 0, total: 0, name: q.partSubTitle || q.partLabel };
      partStats[q.part].total++;

      const ans = userAnswers[q.id];
      if (!ans) {
        unanswered++;
      } else if (ans === q.correctAnswer) {
        correct++;
        if (isToeicResult) {
          if (isListening) listeningCorrect++;
          else readingCorrect++;
        }
        partStats[q.part].correct++;
      } else {
        wrong++;
      }
    });

    // Điểm Listening và Reading ưu tiên lấy từ kết quả chấm chuẩn ETS của backend
    const rawL = Math.max(0, Math.min(100, Math.round((listeningCorrect / Math.max(1, listeningTotal)) * 100)));
    const rawR = Math.max(0, Math.min(100, Math.round((readingCorrect / Math.max(1, readingTotal)) * 100)));
    // Không làm đúng câu nào ở phần nào thì phần đó 0 điểm (kể cả bài cũ backend đã chấm theo mức sàn 5 của ETS)
    const listeningScore = listeningCorrect === 0 ? 0
      : result?.listeningScore ?? (rawL <= 6 ? 5 : Math.min(495, Math.round((rawL * 4.95) / 5) * 5));
    const readingScore = readingCorrect === 0 ? 0
      : result?.readingScore ?? (rawR <= 9 ? 5 : Math.min(495, Math.round((rawR * 4.95) / 5) * 5));
    const totalScore = isToeicResult ? listeningScore + readingScore : (result?.displayScore ?? listeningScore + readingScore);

    return {
      correct,
      wrong,
      unanswered,
      listeningScore,
      readingScore,
      totalScore,
      listeningCorrect,
      listeningTotal,
      readingCorrect,
      readingTotal,
      partStats,
    };
  }, [questions, userAnswers, isToeicResult]);

  const formatDuration = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  // Filtered questions for review
  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const userAns = userAnswers[q.id];
      const isCorrect = userAns === q.correctAnswer;
      if (filterMode === 'CORRECT') return isCorrect;
      if (filterMode === 'WRONG') return userAns && !isCorrect;
      return true;
    });
  }, [questions, userAnswers, filterMode]);

  if (resultQuery.isLoading) {
    return <View style={styles.loadingState}><ActivityIndicator color={ds.btn} size="small" /><Text style={styles.loadingText}>Đang tải...</Text></View>;
  }

  if (!result) {
    return (
      <View style={styles.loadingState}>
        <XCircle color={ds.btn} size={34} />
        <Text style={styles.loadingTitle}>Không tải được kết quả</Text>
        <Text style={styles.loadingText}>{(resultQuery.error as any)?.response?.data?.message || 'Kết quả không tồn tại hoặc bài chưa được nộp.'}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <Pressable style={styles.loadingButton} onPress={() => resultQuery.refetch()}>
            <Text style={styles.loadingButtonText}>Thử lại</Text>
          </Pressable>
          <Pressable style={[styles.loadingButton, { backgroundColor: '#5B6B7F' }]} onPress={() => router.replace('/(student)/learn')}>
            <Text style={styles.loadingButtonText}>Danh sách đề</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const handleBackToCatalog = () => {
    router.replace({
      pathname: '/(student)/learn',
      params: {
        tab: 'quiz',
        ...(result?.xpEarned ? { xpAwarded: String(result.xpEarned) } : {}),
      },
    });
  };

  return (
    <View style={styles.root}>
      {/* ─── HEADER ─── */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 14) + 6 }]}>
        <BackButton onPress={handleBackToCatalog} />

        <Text style={styles.headerTitle}>Kết quả bài kiểm tra</Text>

        <View style={styles.headerBtn} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
      >
        <AssignmentSubmitBanner
          referenceId={result.examId}
          score={result.scorePercentage != null ? result.scorePercentage / 10 : null}
          referenceResultId={result.attemptId}
        />

        {/* ─── 1. HERO SCORE CARD ─── */}
        <ResultCelebrationHero
          label={isToeicResult ? 'Điểm TOEIC ước tính' : 'Kết quả bài kiểm tra'}
          score={isToeicResult ? stats.totalScore : Number(result.displayScore) || 0}
          maxLabel={`/ ${isToeicResult ? 990 : 100}${!isToeicResult ? '%' : ''}`}
          badgeText={`${result.cefrLevel ? `${result.cefrLevel} · ` : ''}${result.passed ? 'Đạt mục tiêu' : 'Chưa đạt mục tiêu'}`}
          xpEarned={result.xpEarned ?? 0}
          passed={Boolean(result.passed)}
        />

        {/* ─── 2. SECTION BREAKDOWN (Listening vs Reading - chỉ cho TOEIC) ─── */}
        {isToeicResult && (stats.listeningTotal > 0 || stats.readingTotal > 0) ? <View style={styles.sectionRow}>
          {/* Listening */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionCardHeader}>
              <View style={[styles.sectionIconWrap, { backgroundColor: dk('#E0F2FE', 'bg') }]}>
                <Headphones color={dk('#0284C7', 'text')} size={18} />
              </View>
              <Text style={styles.sectionTitle}>Listening</Text>
            </View>
            <Text style={styles.sectionScore}>
              {stats.listeningCorrect}
              <Text style={styles.sectionScoreMax}> / {stats.listeningTotal} câu</Text>
            </Text>
            <Text style={styles.sectionSub}>Part 1, 2, 3, 4</Text>
            <View style={styles.miniBarTrack}>
              <View
                style={[
                  styles.miniBarFill,
                  { width: `${Math.round((stats.listeningCorrect / Math.max(1, stats.listeningTotal)) * 100)}%`, backgroundColor: '#0EA5E9' },
                ]}
              />
            </View>
          </View>

          {/* Reading */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionCardHeader}>
              <View style={[styles.sectionIconWrap, { backgroundColor: dk('#E0F2FE', 'bg') }]}>
                <BookOpen color={dk('#0369A1', 'text')} size={18} />
              </View>
              <Text style={styles.sectionTitle}>Reading</Text>
            </View>
            <Text style={styles.sectionScore}>
              {stats.readingCorrect}
              <Text style={styles.sectionScoreMax}> / {stats.readingTotal} câu</Text>
            </Text>
            <Text style={styles.sectionSub}>Part 5, 6, 7</Text>
            <View style={styles.miniBarTrack}>
              <View
                style={[
                  styles.miniBarFill,
                  { width: `${Math.round((stats.readingCorrect / Math.max(1, stats.readingTotal)) * 100)}%`, backgroundColor: '#0369A1' },
                ]}
              />
            </View>
          </View>
        </View> : null}

        {/* ─── 3. OVERVIEW METRICS ─── */}
        {(() => {
          const answeredCount = (result.correctAnswers ?? 0) + (result.wrongAnswers ?? 0);
          const accuracyPct = answeredCount > 0
            ? Math.round(((result.correctAnswers ?? 0) / answeredCount) * 100)
            : Math.round(result.scorePercentage ?? 0);

          return (
            <View style={styles.metricsBox}>
              <View style={styles.metricItem}>
                <CheckCircle2 color={dk('#16A34A', 'text')} size={18} />
                <Text style={styles.metricVal}>{result.correctAnswers}</Text>
                <Text style={styles.metricLbl}>Đúng</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <XCircle color="#DC2626" size={18} />
                <Text style={styles.metricVal}>{result.wrongAnswers}</Text>
                <Text style={styles.metricLbl}>Sai</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Clock color={ds.muted} size={18} />
                <Text style={styles.metricVal}>{formatDuration(result.timeSpentSeconds)}</Text>
                <Text style={styles.metricLbl}>Thời gian</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Target color={dk('#0369A1', 'text')} size={18} />
                <Text style={styles.metricVal}>
                  {accuracyPct}%
                </Text>
                <Text style={styles.metricLbl}>Độ chính xác</Text>
              </View>
            </View>
          );
        })()}

        {/* ─── 4. FULL 7 PARTS PROGRESS BREAKDOWN ─── */}
        {Object.keys(stats.partStats).length > 0 ? (
          <View style={styles.cardWrapper}>
            <Text style={styles.blockTitle}>
              {isToeicResult ? 'Chi tiết theo từng phần thi' : 'Chi tiết các phần'}
            </Text>
            <View style={styles.partsList}>
              {Object.entries(stats.partStats).map(([key, partData]) => {
                const pct = partData.total > 0 ? Math.round((partData.correct / partData.total) * 100) : 0;
                const isHigh = pct >= 80;

                return (
                  <View key={key} style={styles.partRow}>
                    <View style={styles.partRowLeft}>
                      <Text style={styles.partRowName}>{partData.name}</Text>
                      <Text style={styles.partRowRatio}>
                        {partData.correct}/{partData.total} câu ({pct}%)
                      </Text>
                    </View>
                    <View style={styles.partRowRight}>
                      <View style={styles.partBarTrack}>
                        <View
                          style={[
                            styles.partBarFill,
                            {
                              width: `${pct}%`,
                              backgroundColor: isHigh ? '#16A34A' : pct >= 50 ? '#F59E0B' : '#DC2626',
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* ─── 5. QUESTION REVIEW & EXPLANATIONS ─── */}
        <View style={styles.cardWrapper}>
          <View style={styles.reviewHeader}>
            <Text style={styles.blockTitle}>Xem lại đáp án & giải thích chi tiết</Text>
          </View>

          {/* Filter Chips */}
          {(() => {
            const answeredCount = (result.correctAnswers ?? 0) + (result.wrongAnswers ?? 0);
            const totalCount = questions.length > 0 ? questions.length : answeredCount;
            const correctCount = questions.length > 0 ? stats.correct : (result.correctAnswers ?? 0);
            const wrongCount = questions.length > 0 ? stats.wrong : (result.wrongAnswers ?? 0);

            return (
              <View style={styles.filterChipRow}>
                <Pressable
                  onPress={() => setFilterMode('ALL')}
                  style={[styles.filterChip, filterMode === 'ALL' && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, filterMode === 'ALL' && styles.filterChipTextActive]}>
                    Tất cả ({totalCount})
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setFilterMode('CORRECT')}
                  style={[styles.filterChip, filterMode === 'CORRECT' && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, filterMode === 'CORRECT' && styles.filterChipTextActive]}>
                    Đúng ({correctCount})
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setFilterMode('WRONG')}
                  style={[styles.filterChip, filterMode === 'WRONG' && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, filterMode === 'WRONG' && styles.filterChipTextActive]}>
                    Sai ({wrongCount})
                  </Text>
                </Pressable>
              </View>
            );
          })()}

          {/* Question Review List */}
          <View style={styles.questionList}>
            {filteredQuestions.length === 0 ? (
              <Text style={styles.emptyReviewText}>Không có câu hỏi trong bộ lọc này.</Text>
            ) : null}
            {filteredQuestions.map((q) => {
              const userAns = userAnswers[q.id];
              const isCorrect = userAns === q.correctAnswer;
              const isExpanded = expandedQId === q.id;

              return (
                <View key={q.id} style={styles.reviewItemCard}>
                  <Pressable
                    onPress={() => setExpandedQId(isExpanded ? null : q.id)}
                    style={styles.reviewItemHeader}
                  >
                    <View style={styles.reviewItemHeaderLeft}>
                      <View
                        style={[
                          styles.resultStatusBadge,
                          isCorrect ? styles.resultBadgeCorrect : styles.resultBadgeWrong,
                        ]}
                      >
                        {isCorrect ? (
                          <CheckCircle2 color={dk('#16A34A', 'text')} size={15} />
                        ) : (
                          <XCircle color="#DC2626" size={15} />
                        )}
                        <Text
                          style={[
                            styles.resultStatusText,
                            isCorrect ? styles.resultTextCorrect : styles.resultTextWrong,
                          ]}
                        >
                          Câu {q.questionNumber}
                        </Text>
                      </View>

                      <Text numberOfLines={1} style={styles.reviewQuestionShortText}>
                        {q.questionText}
                      </Text>
                    </View>

                    <View style={styles.reviewItemHeaderRight}>
                      <Text style={styles.userChoiceText}>
                        {userAns || 'Chưa chọn'} / {q.correctAnswer}
                      </Text>
                      {isExpanded ? (
                        <ChevronUp color={ds.muted} size={18} />
                      ) : (
                        <ChevronDown color={ds.muted} size={18} />
                      )}
                    </View>
                  </Pressable>

                  {/* Expanded Explanation */}
                  {isExpanded && (
                    <View style={styles.explanationBody}>
                      <Text style={styles.expSectionTitle}>Các lựa chọn:</Text>
                      <View style={styles.expOptionsList}>
                        {q.options.map((opt) => {
                          const isUserPicked = userAns === opt.key;
                          const isRight = q.correctAnswer === opt.key;

                          return (
                            <View
                              key={opt.key}
                              style={[
                                styles.expOptionRow,
                                isRight && styles.expOptionRowCorrect,
                                isUserPicked && !isRight && styles.expOptionRowWrong,
                              ]}
                            >
                              <View
                                style={[
                                  styles.expOptionKeyBadge,
                                  isRight && { backgroundColor: '#16A34A' },
                                  isUserPicked && !isRight && { backgroundColor: '#DC2626' },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.expOptionKeyText,
                                    (isRight || (isUserPicked && !isRight)) && { color: '#FFFFFF' },
                                  ]}
                                >
                                  {opt.key}
                                </Text>
                              </View>
                              <View style={styles.expOptionContent}>
                                <Text
                                  style={[
                                    styles.expOptionLabel,
                                    isRight && styles.expOptionLabelCorrect,
                                  ]}
                                >
                                  {opt.label}
                                </Text>
                                {opt.subLabel ? (
                                  <Text style={styles.expOptionSubLabel}>{opt.subLabel}</Text>
                                ) : null}
                              </View>
                              {isRight && <Check color={dk('#16A34A', 'text')} size={16} />}
                            </View>
                          );
                        })}
                      </View>

                      {/* Detailed Vietnamese explanation */}
                      <View style={styles.explanationBox}>
                        <View style={styles.explanationHeaderLine}>
                          <Sparkles color={ds.btn} size={15} />
                          <Text style={styles.explanationHeading}>Giải thích đáp án:</Text>
                        </View>
                        <Text style={styles.explanationViText}>{q.explanationVi}</Text>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        <PracticeFeedbackCard input={feedbackInput} style={{ marginHorizontal: 20, marginTop: 8 }} />
      </ScrollView>

      {/* ─── BOTTOM CTA ACTIONS ─── */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        <Pressable
          onPress={() => router.replace({ pathname: '/(student)/practice/exam/[examId]', params: { examId: String(result.examId) } } as any)}
          style={styles.retryBtn}
        >
          <RotateCcw color={ds.btn} size={17} />
          <Text style={styles.retryBtnText}>Làm lại</Text>
        </Pressable>

        <Pressable
          onPress={handleBackToCatalog}
          style={styles.catalogBtn}
        >
          <Text style={styles.catalogBtnText}>Danh sách đề</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12, backgroundColor: '#F4F7FB' },
  loadingTitle: { color: ds.ink, fontSize: 20, fontFamily: dsFont.display, textAlign: 'center' },
  loadingText: { fontFamily: dsFont.body, color: ds.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  loadingButton: { marginTop: 8, borderRadius: 12, backgroundColor: ds.btn, paddingHorizontal: 18, paddingVertical: 12 },
  loadingButtonText: { color: '#FFFFFF', fontFamily: dsFont.display },
  root: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E3EAF2',
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F7FB',
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: dsFont.semibold,
    color: '#0F2A44',
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },

  // Hero Score Card
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3EAF2',
    shadowColor: '#0F2A44',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  trophyIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroSubText: {
    fontSize: 11,
    fontFamily: dsFont.bold,
    color: '#5B6B7F',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 14,
  },
  scoreNumber: {
    fontSize: 48,
    fontFamily: dsFont.bold,
    color: ds.btn,
  },
  scoreMax: {
    fontSize: 20,
    fontFamily: dsFont.semibold,
    color: '#8597AB',
    marginLeft: 6,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cefrBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  cefrBadgeText: {
    fontSize: 12,
    fontFamily: dsFont.semibold,
    color: ds.btn,
  },
  diffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  diffBadgeText: {
    fontSize: 12,
    fontFamily: dsFont.semibold,
    color: '#16A34A',
  },

  // Sections
  sectionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  sectionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E3EAF2',
  },
  sectionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: dsFont.semibold,
    color: '#0F2A44',
  },
  sectionScore: {
    fontSize: 22,
    fontFamily: dsFont.bold,
    color: '#0F2A44',
  },
  sectionScoreMax: {
    fontSize: 14,
    fontFamily: dsFont.medium,
    color: '#8597AB',
  },
  sectionSub: {
    fontSize: 12,
    fontFamily: dsFont.body,
    color: '#5B6B7F',
    marginTop: 2,
    marginBottom: 10,
  },
  miniBarTrack: {
    height: 5,
    backgroundColor: '#F4F7FB',
    borderRadius: 3,
    overflow: 'hidden',
  },
  miniBarFill: {
    height: '100%',
    borderRadius: 3,
  },

  // Overview metrics
  metricsBox: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E3EAF2',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  metricItem: {
    alignItems: 'center',
    gap: 4,
  },
  metricVal: {
    fontSize: 15,
    fontFamily: dsFont.bold,
    color: '#0F2A44',
  },
  metricLbl: {
    fontSize: 11,
    fontFamily: dsFont.body,
    color: '#5B6B7F',
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E3EAF2',
  },

  // Card Wrapper
  cardWrapper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E3EAF2',
  },
  blockTitle: {
    fontSize: 15,
    fontFamily: dsFont.bold,
    color: '#0F2A44',
    marginBottom: 12,
  },

  // Parts List
  partsList: {
    gap: 12,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  partRowLeft: {
    flex: 1,
  },
  partRowName: {
    fontSize: 13,
    fontFamily: dsFont.semibold,
    color: '#0F2A44',
  },
  partRowRatio: {
    fontSize: 11,
    fontFamily: dsFont.body,
    color: '#5B6B7F',
    marginTop: 2,
  },
  partRowRight: {
    width: 100,
  },
  partBarTrack: {
    height: 6,
    backgroundColor: '#F4F7FB',
    borderRadius: 3,
    overflow: 'hidden',
  },
  partBarFill: {
    height: '100%',
    borderRadius: 3,
  },

  // Review & Explanations
  reviewHeader: {
    marginBottom: 10,
  },
  filterChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F4F7FB',
  },
  filterChipActive: {
    backgroundColor: ds.btn,
  },
  filterChipText: {
    fontSize: 12,
    fontFamily: dsFont.medium,
    color: '#5B6B7F',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontFamily: dsFont.semibold,
  },
  questionList: {
    gap: 10,
  },
  emptyReviewText: { fontFamily: dsFont.body, fontSize: 13, color: '#5B6B7F', textAlign: 'center', paddingVertical: 12 },
  reviewItemCard: {
    borderWidth: 1,
    borderColor: '#E3EAF2',
    borderRadius: 12,
    backgroundColor: '#FAFCFF',
    overflow: 'hidden',
  },
  reviewItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  reviewItemHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  resultStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  resultBadgeCorrect: {
    backgroundColor: '#DCFCE7',
  },
  resultBadgeWrong: {
    backgroundColor: '#FEE2E2',
  },
  resultStatusText: {
    fontSize: 12,
    fontFamily: dsFont.bold,
  },
  resultTextCorrect: {
    color: '#16A34A',
  },
  resultTextWrong: {
    color: '#DC2626',
  },
  reviewQuestionShortText: {
    fontSize: 13,
    fontFamily: dsFont.medium,
    color: '#0F2A44',
    flex: 1,
  },
  reviewItemHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userChoiceText: {
    fontSize: 12,
    fontFamily: dsFont.bold,
    color: '#5B6B7F',
  },

  // Explanation body
  explanationBody: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E3EAF2',
    padding: 14,
    gap: 10,
  },
  expSectionTitle: {
    fontSize: 12,
    fontFamily: dsFont.semibold,
    color: '#5B6B7F',
  },
  expOptionsList: {
    gap: 6,
  },
  expOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#F4F7FB',
    borderWidth: 1,
    borderColor: '#E3EAF2',
  },
  expOptionRowCorrect: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  expOptionRowWrong: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  expOptionKeyBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E3EAF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expOptionKeyText: {
    fontSize: 11,
    fontFamily: dsFont.bold,
    color: '#0F2A44',
  },
  expOptionContent: {
    flex: 1,
  },
  expOptionLabel: {
    fontSize: 13,
    fontFamily: dsFont.body,
    color: '#0F2A44',
  },
  expOptionLabelCorrect: {
    fontFamily: dsFont.semibold,
    color: '#16A34A',
  },
  expOptionSubLabel: {
    fontSize: 11,
    fontFamily: dsFont.body,
    color: '#5B6B7F',
  },
  explanationBox: {
    backgroundColor: '#E0F2FE',
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: ds.btn,
    marginTop: 4,
  },
  explanationHeaderLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  explanationHeading: {
    fontSize: 12,
    fontFamily: dsFont.bold,
    color: ds.btn,
  },
  explanationViText: {
    fontSize: 13,
    fontFamily: dsFont.body,
    color: '#0F2A44',
    lineHeight: 19,
  },

  // Bottom CTA Bar
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E3EAF2',
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    gap: 12,
  },
  retryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: ds.btn,
    backgroundColor: '#FFFFFF',
  },
  retryBtnText: {
    fontSize: 14,
    fontFamily: dsFont.bold,
    color: ds.btn,
  },
  catalogBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: ds.btn,
    backgroundColor: ds.btn,
  },
  catalogBtnText: {
    fontSize: 14,
    fontFamily: dsFont.bold,
    color: '#FFFFFF',
  },
});
