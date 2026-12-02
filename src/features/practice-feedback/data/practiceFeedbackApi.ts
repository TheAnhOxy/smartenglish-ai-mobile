import { apiClient } from '@/src/core/api/client';

export type PracticeSkill = 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING' | 'ROLEPLAY' | 'GRAMMAR' | 'VOCABULARY' | 'QUIZ';

export interface FeedbackDimension {
  score: number | null;
  comment_vi: string;
  words_to_review?: string[];
}

export interface SessionFeedback {
  overall_score: number | null;
  summary_vi: string;
  vocabulary: FeedbackDimension | null;
  pronunciation: FeedbackDimension | null;
  speaking: FeedbackDimension | null;
  grammar: FeedbackDimension | null;
  strengths_vi: string[];
  improvements_vi: string[];
  advice_vi: string[];
  /** measured = điểm đo được (đúng/sai, phát âm, band); llm_rubric = AI chấm theo tiêu chí (buổi không có điểm đo). */
  score_source?: 'measured' | 'llm_rubric' | null;
  /** Nghe/Đọc: đúng/sai theo kỹ năng con. */
  subskills?: Array<{ subskill: string; label_vi: string; correct: number; total: number; accuracy: number }>;
}

export interface FeedbackItem {
  id: number;
  skill: PracticeSkill;
  skillLabel: string;
  title: string;
  overallScore: number | null;
  createdAt: string | null;
  feedback: SessionFeedback;
}

export interface SkillOverview {
  skill: PracticeSkill;
  label: string;
  sessions: number;
  average_score: number | null;
  last_practiced_at: string | null;
  latest_advice_vi: string[];
  /** Mức hiện tại (EWMA, buổi mới nặng ký hơn). */
  ewma_score?: number | null;
  /** Nửa độ rộng khoảng tin cậy 95% (± điểm). */
  ci95?: number | null;
  /** Hệ số góc hồi quy: điểm thay đổi mỗi tuần. */
  slope_per_week?: number | null;
  trend_direction?: 'up' | 'down' | 'stable' | null;
  confidence?: 'high' | 'medium' | 'low' | null;
}

export interface TopError {
  skill: string;
  code: string;
  label_vi: string;
  count: number;
  example: { original: string; suggestion: string };
}

export interface SubskillAbility {
  subskill: string;
  label_vi: string;
  /** 0–100: xác suất làm đúng một câu độ khó trung bình (mô hình Rasch). */
  ability: number;
  cefr: string;
  attempts: number;
}

export interface CoachSummary {
  summary_vi: string;
  focus_vi: string[];
  plan_vi: string[];
  evidence?: Array<{ claim_vi: string; tool: string }>;
  /** agent = LLM tự gọi công cụ lấy số liệu và đã qua kiểm chứng; rule_fallback = dựng từ thống kê. */
  method?: { kind: 'agent' | 'rule_fallback'; model: string | null; verified: boolean; tools_called: string[] } | null;
}

export interface FeedbackOverview {
  totalSessions: number;
  skills: SkillOverview[];
  coach: CoachSummary | null;
  recent: FeedbackItem[];
  /** Lỗi lặp lại nhiều nhất (đếm theo mã lỗi chuẩn). */
  topErrors?: TopError[];
  /** Năng lực từng kỹ năng con theo kỹ năng (LISTENING / READING). */
  abilities?: Record<string, SubskillAbility[]>;
  /** Mô tả cách tính các chỉ số. */
  method?: Record<string, string>;
}

export interface SessionFeedbackInput {
  skill: PracticeSkill;
  title: string;
  /** Điểm buổi luyện 0–100 nếu có. */
  score?: number | null;
  cefrLevel?: string | null;
  /** Mã buổi luyện (attemptId, sessionId...) để không nhận xét trùng. */
  sourceId?: string | null;
  /** Tóm tắt buổi luyện cho AI: câu sai, transcript, điểm thành phần... */
  details: string;
  /** Kết quả từng câu (Nghe/Đọc) để chẩn đoán kỹ năng con và cập nhật năng lực. */
  items?: Array<{ itemId: string; part: string | null; question: string; correct: boolean | null; cefrLevel: string | null }>;
}

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const toDimension = (v: unknown): FeedbackDimension | null => {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  return {
    score: typeof d.score === 'number' ? d.score : null,
    comment_vi: typeof d.comment_vi === 'string' ? d.comment_vi : '',
    words_to_review: strList(d.words_to_review),
  };
};

export const toSessionFeedback = (v: unknown): SessionFeedback => {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    overall_score: typeof d.overall_score === 'number' ? d.overall_score : null,
    summary_vi: typeof d.summary_vi === 'string' ? d.summary_vi : '',
    vocabulary: toDimension(d.vocabulary),
    pronunciation: toDimension(d.pronunciation),
    speaking: toDimension(d.speaking),
    grammar: toDimension(d.grammar),
    strengths_vi: strList(d.strengths_vi),
    improvements_vi: strList(d.improvements_vi),
    advice_vi: strList(d.advice_vi),
    score_source: d.score_source === 'measured' || d.score_source === 'llm_rubric' ? d.score_source : null,
    subskills: (Array.isArray(d.subskills) ? d.subskills : [])
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map((x) => ({
        subskill: String(x.subskill ?? ''),
        label_vi: String(x.label_vi ?? x.subskill ?? ''),
        correct: Number(x.correct) || 0,
        total: Number(x.total) || 0,
        accuracy: Number(x.accuracy) || 0,
      }))
      .filter((x) => x.total > 0),
  };
};

export const toFeedbackItem = (v: unknown): FeedbackItem => {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    id: Number(d.id) || 0,
    skill: (d.skill as PracticeSkill) || 'QUIZ',
    skillLabel: typeof d.skillLabel === 'string' ? d.skillLabel : '',
    title: typeof d.title === 'string' ? d.title : '',
    overallScore: typeof d.overallScore === 'number' ? d.overallScore : null,
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : null,
    feedback: toSessionFeedback(d.feedback),
  };
};

/** Cắt bớt chi tiết để vừa giới hạn server (8000 ký tự). */
export const clampDetails = (text: string, max = 7500): string => (text.length > max ? `${text.slice(0, max)}…` : text);

export const submitSessionFeedbackApi = async (input: SessionFeedbackInput): Promise<FeedbackItem> => {
  const response = await apiClient.post('/api/v1/ai-practice/feedback/session', {
    skill: input.skill,
    title: input.title.slice(0, 200),
    score: input.score == null || Number.isNaN(input.score) ? null : Math.max(0, Math.min(100, input.score)),
    cefrLevel: input.cefrLevel ?? null,
    sourceId: input.sourceId ?? null,
    details: clampDetails(input.details),
    ...(input.items && input.items.length ? { items: input.items.slice(0, 250) } : {}),
  });
  return toFeedbackItem(response.data?.data ?? response.data);
};

export const fetchFeedbackOverviewApi = async (): Promise<FeedbackOverview> => {
  const response = await apiClient.get('/api/v1/ai-practice/feedback/overview');
  const d = (response.data?.data ?? response.data ?? {}) as Record<string, unknown>;
  return toFeedbackOverview(d);
};

const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const CONFIDENCES = ['high', 'medium', 'low'] as const;
const TRENDS = ['up', 'down', 'stable'] as const;

const toCoach = (v: unknown): CoachSummary | null => {
  const c = asRecord(v);
  if (!Object.keys(c).length) return null;
  const method = asRecord(c.method);
  return {
    summary_vi: String(c.summary_vi ?? ''),
    focus_vi: strList(c.focus_vi),
    plan_vi: strList(c.plan_vi),
    evidence: (Array.isArray(c.evidence) ? c.evidence : [])
      .map((e) => ({ claim_vi: String(asRecord(e).claim_vi ?? ''), tool: String(asRecord(e).tool ?? '') }))
      .filter((e) => e.claim_vi),
    method: Object.keys(method).length
      ? {
          kind: method.kind === 'agent' ? 'agent' : 'rule_fallback',
          model: typeof method.model === 'string' ? method.model : null,
          verified: method.verified === true,
          tools_called: strList(method.tools_called),
        }
      : null,
  };
};

/** Chuyển JSON /feedback/overview thành dữ liệu cho tab Đánh giá (hàm thuần, có test). */
export const toFeedbackOverview = (d: Record<string, unknown>): FeedbackOverview => ({
  totalSessions: Number(d.totalSessions) || 0,
  skills: (Array.isArray(d.skills) ? d.skills : []).map((raw: unknown) => {
    const s = asRecord(raw);
    const conf = CONFIDENCES.find((x) => x === s.confidence) ?? null;
    const trend = TRENDS.find((x) => x === s.trend_direction) ?? null;
    return {
      skill: s.skill as PracticeSkill,
      label: String(s.label ?? s.skill ?? ''),
      sessions: Number(s.sessions) || 0,
      average_score: numOrNull(s.average_score),
      last_practiced_at: typeof s.last_practiced_at === 'string' ? s.last_practiced_at : null,
      latest_advice_vi: strList(s.latest_advice_vi),
      ewma_score: numOrNull(s.ewma_score),
      ci95: numOrNull(s.ci95),
      slope_per_week: numOrNull(s.slope_per_week),
      trend_direction: trend,
      confidence: conf,
    };
  }),
  coach: toCoach(d.coach),
  recent: dedupeRecent((Array.isArray(d.recent) ? d.recent : []).map(toFeedbackItem)),
  topErrors: (Array.isArray(d.topErrors) ? d.topErrors : [])
    .map((raw) => {
      const e = asRecord(raw);
      const ex = asRecord(e.example);
      return {
        skill: String(e.skill ?? ''),
        code: String(e.code ?? ''),
        label_vi: String(e.label_vi ?? e.code ?? ''),
        count: Number(e.count) || 0,
        example: { original: String(ex.original ?? ''), suggestion: String(ex.suggestion ?? '') },
      };
    })
    .filter((e) => e.code && e.count > 0),
  abilities: Object.fromEntries(
    Object.entries(asRecord(d.abilities)).map(([skill, rows]) => [
      skill,
      (Array.isArray(rows) ? rows : []).map((raw) => {
        const r = asRecord(raw);
        return {
          subskill: String(r.subskill ?? ''),
          label_vi: String(r.label_vi ?? r.subskill ?? ''),
          ability: Number(r.ability) || 0,
          cefr: String(r.cefr ?? ''),
          attempts: Number(r.attempts) || 0,
        };
      }),
    ]),
  ),
  method: Object.fromEntries(Object.entries(asRecord(d.method)).filter(([, v]) => typeof v === 'string')) as Record<string, string>,
});

/**
 * Một bài được nhận xét nhiều lần (dữ liệu cũ) hiện thành nhiều dòng giống hệt nhau:
 * gộp các dòng cùng kỹ năng + tên + điểm + ngày, giữ dòng mới nhất.
 */
export const dedupeRecent = (items: FeedbackItem[]): FeedbackItem[] => {
  const seen = new Set<string>();
  return items.filter((it) => {
    const key = [it.skill, it.title, it.overallScore ?? '', (it.createdAt ?? '').slice(0, 10)].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Các buổi luyện gần nhất (đã gộp trùng) — dùng cho biểu đồ chi tiết từng kỹ năng. */
export const fetchRecentFeedbackApi = async (limit = 50): Promise<FeedbackItem[]> => {
  const response = await apiClient.get(`/api/v1/ai-practice/feedback/recent?limit=${limit}`);
  const d = response.data?.data ?? response.data;
  return dedupeRecent((Array.isArray(d) ? d : []).map(toFeedbackItem));
};
