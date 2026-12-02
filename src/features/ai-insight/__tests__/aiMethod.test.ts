import {
  learnerModelMethodView,
  parseSteps,
  parseWordAlignment,
  speakingMethodView,
  trendText,
  writingMethodView,
} from '../data/aiMethod';

const WRITING_RESULT = {
  features: {
    word_count: 120,
    sentence_count: 8,
    mtld: 52.4,
    connectives: { total: 6, variety: 3 },
    lexical_profile: { advanced_ratio: 0.12 },
  },
  method: {
    pipeline: [
      { step: 'features', label_vi: 'Đo đặc trưng', status: 'ok' },
      { step: 'rule_check', label_vi: 'LanguageTool', status: 'unavailable', hits: 0 },
      { step: 'llm_gec', label_vi: 'LLM sửa lỗi', status: 'ok', model: 'gemini-2.5-flash' },
      { step: 'verify', label_vi: 'Kiểm chứng', status: 'ok', residual_rule_issues: 1 },
      { step: 'broken', status: 'ok' },
    ],
    agreement: { both: 2, llm: 5, rule: 0 },
    score_samples: 3,
    consistency: 'medium',
    adjustments: [{ criterion: 'grammatical_range', reason_vi: 'Mật độ lỗi 5.2/100 từ → tối đa 6.5' }],
    formula_vi: 'Band = min(trung vị, trần)',
  },
};

describe('aiMethod', () => {
  it('đọc các bước pipeline, bỏ bước thiếu nhãn và ghi chi tiết', () => {
    const steps = parseSteps(WRITING_RESULT.method);
    expect(steps).toHaveLength(4);
    expect(steps[1].status).toBe('unavailable');
    expect(steps[2].detail).toBe('model gemini-2.5-flash');
    expect(steps[3].detail).toBe('còn 1 lỗi sau khi sửa');
  });

  it('bài viết: số đo, nguồn phát hiện lỗi, độ ổn định và lý do bị giới hạn điểm', () => {
    const view = writingMethodView(WRITING_RESULT)!;
    const facts = Object.fromEntries(view.facts.map((f) => [f.label, f.value]));
    expect(facts['Số từ / số câu']).toBe('120 / 8');
    expect(facts['Đa dạng từ vựng (MTLD)']).toBe('52.4');
    expect(facts['Từ vựng từ B2 trở lên']).toBe('12%');
    expect(facts['Nguồn phát hiện lỗi']).toBe('2 luật + AI, 5 chỉ AI');
    expect(facts['Độ ổn định khi chấm']).toBe('Trung bình (3 lần chấm)');
    expect(view.notes).toEqual(['Mật độ lỗi 5.2/100 từ → tối đa 6.5']);
    expect(view.formula).toBe('Band = min(trung vị, trần)');
  });

  it('kết quả cũ không có method thì không hiện thẻ', () => {
    expect(writingMethodView({ errors: [] })).toBeNull();
    expect(speakingMethodView({ overallScore: 80 })).toBeNull();
    expect(writingMethodView(null)).toBeNull();
  });

  it('phát âm: WER/PER và số đo trôi chảy', () => {
    const view = speakingMethodView({
      wer: 0.25,
      per: 0.136,
      audioAnalysis: { speech_rate_wpm: 134.8, pause_count: 2, long_pause_count: 1, pause_ratio: 0.28 },
      method: { pipeline: [{ step: 'vad', label_vi: 'VAD', status: 'ok' }], fluency_source: 'audio_signal' },
    })!;
    const facts = Object.fromEntries(view.facts.map((f) => [f.label, f.value]));
    expect(facts['Tỉ lệ lỗi từ (WER)']).toBe('25%');
    expect(facts['Tỉ lệ lỗi âm vị (PER)']).toBe('14%');
    expect(facts['Tốc độ nói']).toBe('135 từ/phút');
    expect(facts['Ngắt nghỉ (dài)']).toBe('2 (1)');
    expect(view.notes).toEqual([]);
  });

  it('phát âm: báo rõ khi trôi chảy lấy từ AI vì không đo được âm thanh', () => {
    const view = speakingMethodView({ method: { pipeline: [{ label_vi: 'x', status: 'ok' }], fluency_source: 'llm' } })!;
    expect(view.notes[0]).toContain('Không đo được');
  });

  it('căn chỉnh từ: bỏ phần tử sai kiểu', () => {
    expect(
      parseWordAlignment([{ op: 'sub', target: 'think', heard: 'sink' }, { op: 'del', target: 'so' }, { op: '??' }, 3]),
    ).toEqual([
      { op: 'sub', target: 'think', heard: 'sink' },
      { op: 'del', target: 'so', heard: null },
    ]);
  });

  it('xu hướng và phương pháp của tab Đánh giá', () => {
    expect(trendText('up', 3.1)).toBe('+3.1 điểm/tuần');
    expect(trendText('down', -4)).toBe('-4 điểm/tuần');
    expect(trendText('stable', 0.2)).toBe('Ổn định');
    expect(trendText(null, 2)).toBeNull();
    const view = learnerModelMethodView({ level_vi: 'EWMA α = 0.35' }, 'agent', ['get_skill_summary'])!;
    expect(view.steps).toHaveLength(2);
    expect(view.steps[1].detail).toBe('công cụ: get_skill_summary');
    expect(learnerModelMethodView(undefined, null)).toBeNull();
  });
});
