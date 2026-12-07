// Luật chơi "Bắn ngọc từ vựng": chọn cụm trình độ + số từ, mỗi lượt hiện 1 từ tiếng Anh,
// các viên ngọc mang nghĩa tiếng Việt, bắn đúng viên mang nghĩa của từ.

export interface GameWord {
  id: string;
  word: string;
  meaning: string;
  ipa?: string;
  partOfSpeech?: string;
  level: string;
}

export interface LevelGroup {
  key: 'beginner' | 'intermediate' | 'advanced';
  label: string;
  levels: string[];
  /** Số viên ngọc mỗi lượt (khó hơn → nhiều đáp án nhiễu hơn). */
  gems: number;
  /** Thời gian cho mỗi từ (giây). */
  seconds: number;
}

export const LEVEL_GROUPS: LevelGroup[] = [
  { key: 'beginner', label: 'Cơ bản', levels: ['A1', 'A2'], gems: 3, seconds: 12 },
  { key: 'intermediate', label: 'Trung cấp', levels: ['B1', 'B2'], gems: 4, seconds: 10 },
  { key: 'advanced', label: 'Nâng cao', levels: ['C1', 'C2'], gems: 5, seconds: 9 },
];

export const WORD_COUNTS = [50, 60, 70, 80, 90, 100];
export const MIN_WORDS = 50;
export const MAX_WORDS = 100;

export const levelGroupOf = (key: string | undefined): LevelGroup =>
  LEVEL_GROUPS.find((g) => g.key === key) ?? LEVEL_GROUPS[1];

/** Xáo trộn (Fisher–Yates), không đổi mảng gốc. */
export const shuffle = <T,>(items: T[], rand: () => number = Math.random): T[] => {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const norm = (s: string) => s.trim().toLowerCase();

/** Bỏ từ thiếu nghĩa, trùng từ hoặc trùng nghĩa (để không có hai viên ngọc cùng đúng). */
export const cleanWords = (words: GameWord[]): GameWord[] => {
  const seenWord = new Set<string>();
  const seenMeaning = new Set<string>();
  const out: GameWord[] = [];
  for (const w of words) {
    const word = norm(w.word);
    const meaning = norm(w.meaning);
    if (!word || !meaning || seenWord.has(word) || seenMeaning.has(meaning)) continue;
    seenWord.add(word);
    seenMeaning.add(meaning);
    out.push({ ...w, meaning: shortMeaning(w.meaning) });
  }
  return out;
};

/**
 * Nghĩa hiển thị trên mục tiêu: lấy nghĩa đầu tiên (trước dấu ";" / xuống dòng).
 * Nếu quá dài thì lấy cụm nghĩa đầu trước dấu phẩy — luôn là một nghĩa trọn vẹn, không cắt bằng "…".
 */
export const shortMeaning = (meaning: string): string => {
  const first =
    meaning
      .split(/[;\n]/)
      .map((p) => p.trim())
      .filter(Boolean)[0] ?? meaning.trim();
  if (first.length <= 40) return first;
  const head = first.split(',').map((p) => p.trim()).filter(Boolean)[0];
  return head && head.length >= 2 ? head : first;
};

/** Chọn ngẫu nhiên `count` từ để chơi (ít hơn nếu kho không đủ). */
export const pickGameWords = (pool: GameWord[], count: number, rand: () => number = Math.random): GameWord[] =>
  shuffle(cleanWords(pool), rand).slice(0, Math.max(0, count));

export interface GameRound {
  target: GameWord;
  /** Nghĩa trên các viên ngọc (đã xáo), có đúng 1 nghĩa của target. */
  options: string[];
  answerIndex: number;
}

/** Tạo 1 lượt: nghĩa đúng + nghĩa nhiễu lấy từ các từ khác trong kho. */
export const makeRound = (
  target: GameWord,
  pool: GameWord[],
  gems: number,
  rand: () => number = Math.random,
): GameRound => {
  const answer = target.meaning;
  const distractors = shuffle(
    pool.filter((w) => norm(w.meaning) !== norm(answer) && norm(w.word) !== norm(target.word)),
    rand,
  )
    .map((w) => w.meaning)
    .filter((m, i, arr) => arr.findIndex((x) => norm(x) === norm(m)) === i)
    .slice(0, Math.max(1, gems - 1));
  const options = shuffle([answer, ...distractors], rand);
  return { target, options, answerIndex: options.findIndex((o) => o === answer) };
};

/** Điểm khi bắn trúng: 10 điểm gốc + thưởng chuỗi + thưởng bắn nhanh. */
export const hitScore = (combo: number, secondsLeft: number, totalSeconds: number): number => {
  const comboBonus = Math.min(combo, 10) * 2;
  const speedBonus = Math.round((Math.max(0, secondsLeft) / Math.max(1, totalSeconds)) * 5);
  return 10 + comboBonus + speedBonus;
};

/** Số sao (0–3) theo tỉ lệ bắn đúng. */
export const starsFor = (correct: number, total: number): number => {
  if (total <= 0) return 0;
  const rate = correct / total;
  return rate >= 0.9 ? 3 : rate >= 0.7 ? 2 : rate >= 0.4 ? 1 : 0;
};
