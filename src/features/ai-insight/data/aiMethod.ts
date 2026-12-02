// Đọc phần "method" (phương pháp + bằng chứng) mà backend trả kèm mỗi kết quả chấm,
// chuyển thành dữ liệu hiển thị cho thẻ "Vì sao AI chấm như vậy?". Hàm thuần, có test.

export type StepStatus = 'ok' | 'unavailable' | 'skipped' | 'not_applicable';

export interface AiMethodStep {
  key: string;
  label: string;
  status: StepStatus;
  detail?: string;
}

export interface AiFact {
  label: string;
  value: string;
}

export interface AiMethodView {
  steps: AiMethodStep[];
  facts: AiFact[];
  notes: string[];
  formula?: string;
}

type Dict = Record<string, unknown>;

const asDict = (v: unknown): Dict => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : {});
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const fmt = (n: number, digits = 1) => (Number.isInteger(n) ? String(n) : n.toFixed(digits));

const STATUS: Record<string, StepStatus> = { ok: 'ok', unavailable: 'unavailable', skipped: 'skipped', not_applicable: 'not_applicable' };

export const STATUS_LABEL: Record<StepStatus, string> = {
  ok: 'Đã chạy',
  unavailable: 'Không khả dụng',
  skipped: 'Bỏ qua',
  not_applicable: 'Không áp dụng',
};

/** Các bước pipeline từ method.pipeline của backend. */
export const parseSteps = (method: unknown): AiMethodStep[] =>
  asList(asDict(method).pipeline)
    .map((raw) => {
      const d = asDict(raw);
      const details: string[] = [];
      if (str(d.model)) details.push(`model ${str(d.model)}`);
      if (num(d.hits) != null) details.push(`${num(d.hits)} gợi ý`);
      if (num(d.edits) != null) details.push(`${num(d.edits)} chỗ sửa`);
      if (num(d.residual_rule_issues) != null) details.push(`còn ${num(d.residual_rule_issues)} lỗi sau khi sửa`);
      if (num(d.coverage) != null) details.push(`phủ ${Math.round((num(d.coverage) as number) * 100)}% từ`);
      return {
        key: str(d.step) || str(d.label_vi),
        label: str(d.label_vi),
        status: STATUS[str(d.status)] ?? 'ok',
        detail: details.join(' · ') || undefined,
      };
    })
    .filter((s) => s.label);

const CONSISTENCY_LABEL: Record<string, string> = { high: 'Cao', medium: 'Trung bình', low: 'Thấp', unknown: 'Chưa đủ lượt chấm' };
const SOURCE_LABEL: Record<string, string> = { both: 'luật + AI', llm: 'chỉ AI', rule: 'chỉ luật' };

/** Bài viết: số đo đặc trưng, mức đồng thuận luật ↔ AI, độ ổn định chấm và lý do điểm bị giới hạn. */
export const writingMethodView = (result: unknown): AiMethodView | null => {
  const r = asDict(result);
  const method = asDict(r.method);
  if (!Object.keys(method).length) return null;
  const f = asDict(r.features);
  const facts: AiFact[] = [];
  if (num(f.word_count) != null) facts.push({ label: 'Số từ / số câu', value: `${num(f.word_count)} / ${num(f.sentence_count) ?? '-'}` });
  if (num(f.mtld) != null) facts.push({ label: 'Đa dạng từ vựng (MTLD)', value: fmt(num(f.mtld) as number) });
  const conn = asDict(f.connectives);
  if (num(conn.total) != null) facts.push({ label: 'Từ nối (số loại)', value: `${num(conn.total)} (${num(conn.variety) ?? 0})` });
  const lex = asDict(f.lexical_profile);
  if (num(lex.advanced_ratio) != null) facts.push({ label: 'Từ vựng từ B2 trở lên', value: `${Math.round((num(lex.advanced_ratio) as number) * 100)}%` });
  const agree = asDict(method.agreement);
  const agreeText = Object.entries(SOURCE_LABEL)
    .filter(([k]) => num(agree[k]))
    .map(([k, label]) => `${num(agree[k])} ${label}`)
    .join(', ');
  if (agreeText) facts.push({ label: 'Nguồn phát hiện lỗi', value: agreeText });
  const samples = num(method.score_samples);
  if (samples != null) {
    facts.push({ label: 'Độ ổn định khi chấm', value: `${CONSISTENCY_LABEL[str(method.consistency)] ?? '-'} (${samples} lần chấm)` });
  }
  const notes = asList(method.adjustments)
    .map((a) => str(asDict(a).reason_vi))
    .filter(Boolean);
  return { steps: parseSteps(method), facts, notes, formula: str(method.formula_vi) || undefined };
};

/** Phát âm: WER/PER, số đo trôi chảy từ tín hiệu âm thanh. */
export const speakingMethodView = (data: unknown): AiMethodView | null => {
  const d = asDict(data);
  const method = asDict(d.method);
  if (!Object.keys(method).length) return null;
  const facts: AiFact[] = [];
  if (num(d.wer) != null) facts.push({ label: 'Tỉ lệ lỗi từ (WER)', value: `${Math.round((num(d.wer) as number) * 100)}%` });
  if (num(d.per) != null) facts.push({ label: 'Tỉ lệ lỗi âm vị (PER)', value: `${Math.round((num(d.per) as number) * 100)}%` });
  const a = asDict(d.audioAnalysis);
  if (num(a.speech_rate_wpm) != null) facts.push({ label: 'Tốc độ nói', value: `${Math.round(num(a.speech_rate_wpm) as number)} từ/phút` });
  if (num(a.pause_count) != null) {
    facts.push({ label: 'Ngắt nghỉ (dài)', value: `${num(a.pause_count)} (${num(a.long_pause_count) ?? 0})` });
  }
  if (num(a.pause_ratio) != null) facts.push({ label: 'Tỉ lệ thời gian ngắt', value: `${Math.round((num(a.pause_ratio) as number) * 100)}%` });
  const notes: string[] = [];
  if (str(method.fluency_source) === 'llm') notes.push('Không đo được tín hiệu âm thanh, độ trôi chảy lấy từ AI nghe.');
  return { steps: parseSteps(method), facts, notes, formula: str(method.formula_vi) || undefined };
};

const LEARNER_MODEL_STEPS: Array<[string, string]> = [
  ['level_vi', 'Mức hiện tại'],
  ['ci_vi', 'Độ tin cậy của điểm'],
  ['trend_vi', 'Xu hướng'],
  ['ability_vi', 'Năng lực Nghe/Đọc'],
];

/** Tab Đánh giá: cách tính mức hiện tại, khoảng tin cậy, xu hướng, năng lực + nguồn gốc nhận xét Coach. */
export const learnerModelMethodView = (
  method: Record<string, string> | undefined,
  coachKind?: 'agent' | 'rule_fallback' | null,
  toolsCalled: string[] = [],
): AiMethodView | null => {
  const steps: AiMethodStep[] = LEARNER_MODEL_STEPS.filter(([k]) => method?.[k]).map(([k, label]) => ({
    key: k,
    label: `${label}: ${method?.[k]}`,
    status: 'ok',
  }));
  if (coachKind) {
    steps.push({
      key: 'coach',
      label:
        coachKind === 'agent'
          ? 'Nhận xét tổng quan: AI tự gọi công cụ lấy số liệu thật, mọi con số đã được đối chiếu với dữ liệu'
          : 'Nhận xét tổng quan: dựng trực tiếp từ số liệu thống kê (AI chưa khả dụng)',
      status: 'ok',
      detail: toolsCalled.length ? `công cụ: ${toolsCalled.join(', ')}` : undefined,
    });
  }
  return steps.length ? { steps, facts: [], notes: [] } : null;
};

export type TrendDirection = 'up' | 'down' | 'stable';

/** Mô tả xu hướng từ hệ số góc hồi quy, vd. "+3.1 điểm/tuần". */
export const trendText = (direction: TrendDirection | null | undefined, slope: number | null | undefined): string | null => {
  if (!direction) return null;
  if (direction === 'stable' || slope == null) return 'Ổn định';
  return `${slope > 0 ? '+' : ''}${fmt(slope)} điểm/tuần`;
};

export const CONFIDENCE_TEXT: Record<'high' | 'medium' | 'low', string> = {
  high: 'Độ tin cậy cao',
  medium: 'Độ tin cậy trung bình',
  low: 'Cần thêm buổi luyện',
};

export interface WordAlignmentItem {
  op: 'match' | 'sub' | 'del' | 'ins';
  target: string | null;
  heard: string | null;
}

/** Căn chỉnh từ (mẫu ↔ nghe được) để tô màu trong màn kết quả phát âm. */
export const parseWordAlignment = (raw: unknown): WordAlignmentItem[] =>
  asList(raw)
    .map((x) => {
      const d = asDict(x);
      const op = str(d.op);
      return { op: op as WordAlignmentItem['op'], target: str(d.target) || null, heard: str(d.heard) || null };
    })
    .filter((x) => ['match', 'sub', 'del', 'ins'].includes(x.op));
