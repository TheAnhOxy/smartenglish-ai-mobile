import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/src/core/api/client';
import {
  clampDetails,
  fetchFeedbackOverviewApi,
  submitSessionFeedbackApi,
  toFeedbackItem,
  toFeedbackOverview,
} from '../data/practiceFeedbackApi';

describe('practiceFeedbackApi', () => {
  let mock: MockAdapter;
  beforeEach(() => {
    mock = new MockAdapter(apiClient);
  });
  afterEach(() => mock.restore());

  it('toFeedbackItem bỏ qua giá trị sai kiểu thay vì làm vỡ giao diện', () => {
    const item = toFeedbackItem({
      id: '5',
      skill: 'LISTENING',
      overallScore: 'cao',
      feedback: { summary_vi: 'Tốt', advice_vi: ['A', 3, null], vocabulary: { score: 70, words_to_review: ['x', 1] }, speaking: null },
    });
    expect(item.id).toBe(5);
    expect(item.overallScore).toBeNull();
    expect(item.feedback.advice_vi).toEqual(['A']);
    expect(item.feedback.vocabulary).toEqual({ score: 70, comment_vi: '', words_to_review: ['x'] });
    expect(item.feedback.speaking).toBeNull();
  });

  it('clampDetails cắt chi tiết quá dài', () => {
    expect(clampDetails('a'.repeat(10), 5)).toBe('aaaaa…');
    expect(clampDetails('ngắn', 50)).toBe('ngắn');
  });

  it('gửi buổi luyện: kẹp điểm 0–100 và cắt tiêu đề', async () => {
    mock.onPost('/api/v1/ai-practice/feedback/session').reply(201, {
      status: 201,
      data: { id: 1, skill: 'QUIZ', skillLabel: 'Quiz từ vựng', title: 't', overallScore: 80, feedback: { summary_vi: 'ok', advice_vi: ['a'] } },
    });
    const res = await submitSessionFeedbackApi({ skill: 'QUIZ', title: 'x'.repeat(300), score: 140, details: 'chi tiết buổi luyện' });
    const body = JSON.parse(mock.history.post[0].data);
    expect(body.score).toBe(100);
    expect(body.title).toHaveLength(200);
    expect(res.overallScore).toBe(80);
  });

  it('tổng quan rỗng khi chưa luyện buổi nào', async () => {
    mock.onGet('/api/v1/ai-practice/feedback/overview').reply(200, {
      status: 200,
      data: { totalSessions: 0, skills: [], coach: null, recent: [] },
    });
    const ov = await fetchFeedbackOverviewApi();
    expect(ov).toEqual({ totalSessions: 0, skills: [], coach: null, recent: [], topErrors: [], abilities: {}, method: {} });
  });

  it('tổng quan: mô hình người học, lỗi lặp lại, năng lực kỹ năng con, nguồn nhận xét Coach', () => {
    const ov = toFeedbackOverview({
      totalSessions: 6,
      skills: [{ skill: 'LISTENING', label: 'Nghe hiểu', sessions: 6, average_score: 61, ewma_score: 66.4, ci95: 8.2,
                 slope_per_week: 3.1, trend_direction: 'up', confidence: 'medium', latest_advice_vi: [] },
               { skill: 'WRITING', label: 'Viết', sessions: 1, average_score: 70, trend_direction: 'sideways', confidence: 'x' }],
      coach: { summary_vi: 'Tốt', focus_vi: [], plan_vi: ['a'], evidence: [{ claim_vi: 'Nghe 66', tool: 'get_skill_summary' }, {}],
               method: { kind: 'agent', model: 'gemini-2.5-flash', verified: true, tools_called: ['get_skill_summary'] } },
      topErrors: [{ skill: 'WRITING', code: 'R:VERB:TENSE', label_vi: 'Sai thì', count: 4, example: { original: 'go', suggestion: 'went' } },
                  { skill: 'WRITING', code: '', count: 2 }],
      abilities: { LISTENING: [{ subskill: 'INFERENCE', label_vi: 'Suy luận', ability: 31, cefr: 'A2', attempts: 9 }] },
      method: { level_vi: 'EWMA', bad: 3 },
    });
    expect(ov.skills[0]).toMatchObject({ ewma_score: 66.4, ci95: 8.2, slope_per_week: 3.1, trend_direction: 'up', confidence: 'medium' });
    expect(ov.skills[1]).toMatchObject({ ewma_score: null, trend_direction: null, confidence: null });
    expect(ov.coach?.method?.kind).toBe('agent');
    expect(ov.coach?.evidence).toEqual([{ claim_vi: 'Nghe 66', tool: 'get_skill_summary' }]);
    expect(ov.topErrors).toHaveLength(1);
    expect(ov.abilities?.LISTENING[0]).toEqual({ subskill: 'INFERENCE', label_vi: 'Suy luận', ability: 31, cefr: 'A2', attempts: 9 });
    expect(ov.method).toEqual({ level_vi: 'EWMA' });
  });

  it('gửi kết quả từng câu (Nghe/Đọc) kèm buổi luyện', async () => {
    mock.onPost('/api/v1/ai-practice/feedback/session').reply(201, { data: { id: 1, skill: 'LISTENING', feedback: {} } });
    await submitSessionFeedbackApi({
      skill: 'LISTENING', title: 'Đề 1', details: 'chi tiết buổi luyện',
      items: [{ itemId: 'q1', part: 'PART_3', question: 'What does the man imply?', correct: false, cefrLevel: 'B1' }],
    });
    expect(JSON.parse(mock.history.post[0].data).items).toHaveLength(1);
    mock.resetHistory();
    await submitSessionFeedbackApi({ skill: 'WRITING', title: 'Viết', details: 'chi tiết buổi luyện' });
    expect(JSON.parse(mock.history.post[0].data).items).toBeUndefined();
  });

  it('nhận xét buổi luyện: nguồn điểm và kỹ năng con', () => {
    const item = toFeedbackItem({ id: 2, skill: 'READING', feedback: { summary_vi: 'x', score_source: 'measured',
      subskills: [{ subskill: 'GIST', label_vi: 'Ý chính', correct: 1, total: 2, accuracy: 50 }, { subskill: 'X', total: 0 }] } });
    expect(item.feedback.score_source).toBe('measured');
    expect(item.feedback.subskills).toEqual([{ subskill: 'GIST', label_vi: 'Ý chính', correct: 1, total: 2, accuracy: 50 }]);
  });
});
