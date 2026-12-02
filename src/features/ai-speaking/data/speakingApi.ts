import { apiClient } from '@/src/core/api/client';

export interface PronunciationResult {
  overall_score: number;
  accuracy_score: number;
  stress_score: number;
  intonation_score: number;
  fluency_score: number;
  phoneme_errors: Array<{ phoneme: string; position: number; message: string }>;
  feedback_vi?: string;
}

export interface PronunciationLesson {
  id: number;
  title: string;
  category: string;
  difficulty: string;
  targetText: string;
  ipaTranscription: string;
  meaningVi: string;
  cefrLevel: string;
  isPremium: boolean;
  mouthShapeGuide?: string;
  audioSampleUrl?: string;
  sampleWords?: any[];
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}
const CACHE_TTL = 5 * 60 * 1000; // 5 phút

let memoryPronLessonsCache: CacheEntry<PronunciationLesson[]> | null = null;
let memoryRoleplayCache: CacheEntry<RoleplayScenario[]> | null = null;

export const clearSpeakingCache = () => {
  memoryPronLessonsCache = null;
  memoryRoleplayCache = null;
};

export const fetchPronunciationLessonsApi = async (forceRefresh: boolean = false): Promise<PronunciationLesson[]> => {
  if (!forceRefresh && memoryPronLessonsCache && (Date.now() - memoryPronLessonsCache.timestamp < CACHE_TTL)) {
    return memoryPronLessonsCache.data;
  }
  try {
    const response = await apiClient.get<any>('/api/v1/content/pronunciation-lessons?page=0&size=20');
    const data = response.data?.data?.items || response.data?.data?.content || response.data?.data || response.data;
    if (Array.isArray(data) && data.length > 0) {
      const result: PronunciationLesson[] = data.map((item: any) => {
        const firstWord = Array.isArray(item.sampleWords) && item.sampleWords.length > 0 ? item.sampleWords[0] : null;
        const targetText = item.targetText || (firstWord ? (typeof firstWord === 'string' ? firstWord : firstWord.word || firstWord.text) : item.title) || '';
        const ipa = item.ipaSymbol || item.ipaTranscription || (firstWord?.ipa) || '';
        const meaning = item.meaningVi || item.description || (firstWord?.meaning) || '';

        return {
          id: item.id,
          title: item.title || targetText || 'Bài Phát Âm',
          category: item.category || 'Vowels',
          difficulty: item.difficulty || item.cefrLevel || 'A1',
          targetText,
          ipaTranscription: ipa,
          meaningVi: meaning,
          cefrLevel: item.cefrLevel || 'A1',
          isPremium: Boolean(item.isPremium),
        };
      });
      memoryPronLessonsCache = { data: result, timestamp: Date.now() };
      return result;
    }
  } catch (err) {
    console.warn('[speakingApi] fetchPronunciationLessons error:', err);
  }
  if (memoryPronLessonsCache) {
    return memoryPronLessonsCache.data;
  }
  return [];
};

export interface RoleplayScenario {
  id: string;
  title: string;
  title_en?: string;
  ai_persona: string;
  opening_line: string;
  cefr_level: string;
  is_premium: boolean;
  category?: string;
  partner_name?: string;
  partner_avatar_url?: string;
  image_url?: string;
  suggested_keywords?: string[];
}

export interface RoleplayChatResponse {
  sessionId: number;
  aiResponse: string;
  suggestedNextReplies: string[];
  grammarCorrections: string[];
  vocabularySuggestions: Array<{ word: string; meaningVi: string }>;
  /** Câu học viên viết lại cho tự nhiên hơn (AI gợi ý khi không có lỗi ngữ pháp). */
  betterPhrasing?: string;
  /** Các cách nói khác cho câu của học viên, vd. "how are you" → "How are you doing?". */
  alternatives: string[];
}

export const fetchRoleplayScenariosApi = async (forceRefresh: boolean = false): Promise<RoleplayScenario[]> => {
  if (!forceRefresh && memoryRoleplayCache && (Date.now() - memoryRoleplayCache.timestamp < CACHE_TTL)) {
    return memoryRoleplayCache.data;
  }
  try {
    const response = await apiClient.get<any>('/api/v1/ai-practice/speaking/roleplay/scenarios');
    const data = response.data?.data || response.data;
    if (Array.isArray(data) && data.length > 0) {
      const result: RoleplayScenario[] = data.map((s: any) => ({
        id: String(s.id),
        title: s.titleVi || s.title || s.titleEn || 'Kịch Bản Hội Thoại',
        ai_persona: s.aiPersona || s.partnerRole || s.aiRole || s.ai_persona || 'Nhân viên AI',
        opening_line: s.openingLine || s.initialPromptEn || s.opening_line || 'Hello! How can I help you today?',
        cefr_level: s.cefrLevel || s.cefr_level || 'B1',
        is_premium: Boolean(s.isPremium ?? s.isPremiumOnly ?? s.is_premium),
        category: s.category || 'Giao tiếp',
        partner_name: s.partnerName || 'AI Partner',
        partner_avatar_url: s.partnerAvatarUrl || s.partner_avatar_url || '',
        image_url: s.imageUrl || s.image_url || '',
        suggested_keywords: s.suggestedKeywords || s.suggested_keywords || [],
      }));
      memoryRoleplayCache = { data: result, timestamp: Date.now() };
      return result;
    }
  } catch (err) {
    console.warn('Roleplay Scenarios API error:', err);
    if (memoryRoleplayCache) {
      return memoryRoleplayCache.data;
    }
    throw err;
  }
  return [];
};

export interface SyllableEvaluation {
  syllable: string;
  ipa: string;
  isCorrect: boolean;
  feedback?: string;
  isStressed?: boolean;
}

export interface PronunciationAssessmentData {
  overallScore: number;
  accuracyScore: number;
  stressScore: number;
  intonationScore: number;
  fluencyScore: number;
  nativeComparisonScore: number;
  syllables?: SyllableEvaluation[];
  /** Lỗi âm vị AI trả về: [{ phoneme, issue, correction }]. Đọc bằng phonemeErrorList. */
  phonemeErrors: unknown;
  errorFeedback: string[];
  improvementTips: string[];
  audioUrl?: string;
  transcribedText?: string;
  /** Tỉ lệ lỗi từ / âm vị (0–1) tính bằng thuật toán căn chỉnh. */
  wer?: number | null;
  per?: number | null;
  /** Căn chỉnh từng từ mẫu với từ nghe được. Đọc bằng parseWordAlignment. */
  wordAlignment?: unknown;
  /** Số đo trôi chảy từ tín hiệu âm thanh (tốc độ nói, ngắt nghỉ). */
  audioAnalysis?: Record<string, unknown> | null;
  /** Các bước xử lý + công thức. Đọc bằng speakingMethodView. */
  method?: Record<string, unknown>;
}

/**
 * Tách phiên âm IPA thành âm tiết và tô đỏ âm tiết chứa âm vị AI báo sai.
 * Chỉ dựa vào lỗi âm vị AI trả về; không tự suy ra lỗi hay điểm từng âm tiết.
 */
export const extractAndEvaluateSyllables = (
  targetText: string,
  targetIpa: string = '',
  phonemeErrors?: unknown
): SyllableEvaluation[] => {
  const cleanIpa = targetIpa.replace(/^\/+|\/+$/g, '').trim();
  // Không có phiên âm thì không tách được âm tiết: hiện nguyên từ
  if (!cleanIpa) {
    return targetText ? [{ syllable: targetText, ipa: targetText, isCorrect: true, feedback: '' }] : [];
  }

  let rawSyllables: string[] = [];
  if (cleanIpa.includes('.')) {
    rawSyllables = cleanIpa.split('.').filter(Boolean);
  } else if (cleanIpa.includes('-')) {
    rawSyllables = cleanIpa.split('-').filter(Boolean);
  } else {
    // Tách theo trọng âm hoặc cụm âm
    const chunks: string[] = [];
    let current = '';
    for (let i = 0; i < cleanIpa.length; i++) {
      const ch = cleanIpa[i];
      if ((ch === 'ˈ' || ch === 'ˌ') && current.length > 0) {
        chunks.push(current);
        current = ch;
      } else {
        current += ch;
      }
    }
    if (current) chunks.push(current);

    // Không có dấu chia âm tiết / trọng âm thì giữ nguyên, không tự cắt
    rawSyllables = chunks.length > 1 ? chunks : [cleanIpa];
  }

  const errList = phonemeErrorList(phonemeErrors);

  return rawSyllables.map((syl) => {
    const cleanSyl = syl.replace(/[ˈˌ]/g, '').toLowerCase();
    const isStressed = syl.includes('ˈ') || syl.includes('ˌ');
    // Âm tiết chứa âm vị AI báo sai thì tô đỏ, kèm cách sửa AI đưa
    const matchedErr = errList.find((e) => cleanSyl.includes(e.phoneme.toLowerCase()));
    return {
      syllable: syl.replace(/[ˈˌ]/g, ''),
      ipa: `/${syl}/`,
      isCorrect: !matchedErr,
      feedback: matchedErr ? matchedErr.tip || `AI báo âm /${matchedErr.phoneme}/ chưa chuẩn.` : '',
      isStressed,
    };
  });
};

/** Lỗi âm vị AI trả về: [{ phoneme, issue, correction }] (hoặc dạng cũ { mispronounced: [...] }). */
export const phonemeErrorList = (raw: unknown): { phoneme: string; tip: string }[] => {
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { mispronounced?: unknown }).mispronounced)
      ? (raw as { mispronounced: unknown[] }).mispronounced
      : [];
  return items
    .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
    .map((p) => ({
      phoneme: String(p.phoneme ?? p.expectedPhoneme ?? '').replace(/^\/+|\/+$/g, '').trim(),
      tip: [p.issue, p.correction, p.tip, p.message].filter((x) => typeof x === 'string' && x).join(' '),
    }))
    .filter((p) => p.phoneme);
};

/** Lỗi từ server (FastAPI `detail`) hoặc thông báo mặc định — để hiện cho học viên thay vì bịa điểm. */
export const speakingErrorMessage = (err: unknown, fallback: string): string => {
  const detail = (err as { response?: { data?: { detail?: unknown; message?: unknown } } })?.response?.data;
  if (typeof detail?.detail === 'string') return detail.detail;
  if (typeof detail?.message === 'string') return detail.message;
  if ((err as { code?: string })?.code === 'ECONNABORTED') return 'AI phản hồi quá lâu. Hãy thử lại.';
  return fallback;
};

/** Chấm phát âm từ bản ghi âm thật. Lỗi (không có giọng nói, AI lỗi…) được ném ra — không tự bịa điểm. */
export const evaluatePronunciationApi = async (params: {
  targetText: string;
  targetIpa?: string;
  audioBase64?: string;
  audioMimeType?: string;
  sessionType?: string;
}): Promise<PronunciationAssessmentData> => {
  if (!params.audioBase64) throw new Error('Chưa ghi âm được giọng của bạn. Hãy bấm micro và đọc lại.');
  let response;
  try {
    response = await apiClient.post<any>(
      '/api/v1/ai-practice/speaking/pronunciation/evaluate',
      {
        sessionType: params.sessionType || 'SINGLE_WORD',
        targetText: params.targetText,
        targetIpa: params.targetIpa,
        audioBase64: params.audioBase64,
        audioMimeType: params.audioMimeType || 'audio/mp4',
      },
      { timeout: 45000 },
    );
  } catch (err) {
    throw new Error(speakingErrorMessage(err, 'AI chưa chấm được phát âm. Hãy thử lại.'));
  }
  {
    const data = response.data?.data || response.data;
    if (data && typeof data.overallScore === 'number') {
      const overall = Math.round(data.overallScore);
      const acc = Math.round(data.accuracyScore ?? data.overallScore);
      const stress = Math.round(data.stressScore ?? 0);
      const intonation = Math.round(data.intonationScore ?? 0);
      const fluency = Math.round(data.fluencyScore ?? 0);
      const syllables = extractAndEvaluateSyllables(
        params.targetText,
        params.targetIpa || '',
        data.phonemeErrors
      );

      return {
        overallScore: overall,
        accuracyScore: acc,
        stressScore: stress,
        intonationScore: intonation,
        fluencyScore: fluency,
        nativeComparisonScore: Math.round(data.nativeComparisonScore ?? 0),
        syllables,
        phonemeErrors: data.phonemeErrors ?? [],
        errorFeedback: Array.isArray(data.errorFeedback) ? data.errorFeedback : [],
        improvementTips: Array.isArray(data.improvementTips) ? data.improvementTips : [],
        audioUrl: data.audioUrl,
        transcribedText: data.transcribedText,
        wer: typeof data.wer === 'number' ? data.wer : null,
        per: typeof data.per === 'number' ? data.per : null,
        wordAlignment: data.wordAlignment ?? [],
        audioAnalysis: data.audioAnalysis && typeof data.audioAnalysis === 'object' ? data.audioAnalysis : null,
        method: data.method && typeof data.method === 'object' ? data.method : undefined,
      };
    }
  }
  throw new Error('AI chưa chấm được phát âm. Hãy thử lại.');
};

/** Giọng nói → chữ (micro ở Hội thoại AI trên iOS/Android). */
export const transcribeSpeechApi = async (audioBase64: string, audioMimeType = 'audio/mp4'): Promise<string> => {
  try {
    const response = await apiClient.post<any>(
      '/api/v1/ai-practice/speaking/transcribe',
      { audioBase64, audioMimeType },
      { timeout: 30000 },
    );
    const transcript = (response.data?.data || response.data)?.transcript;
    if (typeof transcript === 'string' && transcript.trim()) return transcript.trim();
  } catch (err) {
    throw new Error(speakingErrorMessage(err, 'Chưa nhận dạng được giọng nói. Hãy thử lại.'));
  }
  throw new Error('Không nghe rõ giọng nói. Hãy nói to và rõ hơn.');
};

export const submitPronunciationAudioApi = async (
  targetText: string = 'I would like to order a cup of hot coffee please.',
  audioUrl?: string
): Promise<PronunciationResult> => {
  try {
    const response = await apiClient.post<any>('/api/v1/ai-practice/speaking/pronunciation/evaluate', {
      targetText,
      audioUrl: audioUrl || 'https://cdn.smartenglish.com/audio/sample_pronunciation.mp3'
    });
    const data = response.data?.data || response.data;
    if (data) {
      return {
        overall_score: data.overallScore ?? 0,
        accuracy_score: data.accuracyScore ?? 0,
        stress_score: data.stressScore ?? 0,
        intonation_score: data.intonationScore ?? 0,
        fluency_score: data.fluencyScore ?? 0,
        phoneme_errors: (data.phonemeErrors || []).map((err: any, idx: number) => ({
          phoneme: err.expectedPhoneme || err.phoneme || '/.../',
          position: idx * 5,
          message: err.suggestion || err.message || 'Chú ý phát âm khẩu hình âm'
        })),
        feedback_vi: data.feedbackVi
      };
    }
  } catch (err) {
    console.warn('Pronunciation API error:', err);
    throw err;
  }

  throw new Error('Backend không trả về kết quả phát âm hợp lệ');
};

export * from './speakingQuotaStore';


export interface SpeakingQuotaApiResponse {
  dailyLimit: number;
  usedDailyChats: number;
  remainingDailyChats: number;
  isPremium: boolean;
}

export const fetchSpeakingDailyQuotaApi = async (
  _userId?: string,
  _isPremium: boolean = false
): Promise<SpeakingQuotaApiResponse> => {
  try {
    const response = await apiClient.get<any>('/api/v1/ai-practice/speaking/roleplay/quota');
    const data = response.data?.data || response.data;
    if (data) {
      return {
        dailyLimit: data.dailyLimit ?? 20,
        usedDailyChats: data.usedDailyChats ?? 0,
        remainingDailyChats: data.remainingDailyChats ?? 20,
        isPremium: Boolean(data.isPremium),
      };
    }
  } catch (err) {
    throw err;
  }

  throw new Error('Backend không trả về thông tin quota hợp lệ');
};

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const sendRoleplayChatApi = async (
  scenarioId: number | string,
  userMessage: string,
  options: {
    /** Các lượt trước (AI = model) để AI nhớ ngữ cảnh hội thoại. */
    history?: Array<{ role: 'user' | 'model'; content: string }>;
    /** Trình độ của học viên: AI trả lời và gợi ý câu đáp đúng mức này. */
    learnerLevel?: string | null;
  } = {}
): Promise<RoleplayChatResponse> => {
  try {
    const level = String(options.learnerLevel || '').toUpperCase();
    const response = await apiClient.post<any>(
      '/api/v1/ai-practice/speaking/roleplay/chat',
      {
        scenarioId: Number(scenarioId),
        userMessage,
        userText: userMessage,
        history: (options.history || []).slice(-12),
        learnerLevel: CEFR_LEVELS.includes(level) ? level : undefined,
      },
      { timeout: 45000 }
    );
    const data = response.data?.data || response.data;
    if (data) {
      const suggestions: string[] = data.suggestedReplies || data.suggestedNextReplies || [];
      return {
        sessionId: data.sessionId,
        aiResponse: data.reply || data.aiResponse || data.aiResponseText,
        suggestedNextReplies: suggestions.filter((x) => typeof x === 'string' && x.trim()).slice(0, 3),
        grammarCorrections: data.grammarCorrection ? [String(data.grammarCorrection)] : data.grammarCorrections || [],
        vocabularySuggestions: Array.isArray(data.vocabularySuggestions) ? data.vocabularySuggestions : [],
        betterPhrasing: data.betterPhrasing ? String(data.betterPhrasing) : undefined,
        alternatives: Array.isArray(data.alternativePhrasings)
          ? data.alternativePhrasings.filter((x: unknown): x is string => typeof x === 'string' && x.trim() !== '').slice(0, 3)
          : [],
      };
    }
  } catch (err: any) {
    console.warn('Roleplay Chat API error:', err);
    throw err;
  }

  throw new Error('Backend không trả về phản hồi roleplay hợp lệ');
};

