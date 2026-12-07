import Storage from 'expo-sqlite/kv-store';
import { exploreWordsApi } from '@/src/features/flashcard-srs/data/vocabularyApi';
import {
  createDeckApi,
  fetchDeckByIdApi,
  fetchMyDecksApi,
  saveWordToDeckApi,
  submitSrsReviewApi,
  type DeckDTO,
} from '@/src/features/flashcard-srs/data/deckApi';
import type { GameWord, LevelGroup } from '../application/wordShooter';

/**
 * Lấy kho từ cho cụm trình độ: mỗi trình độ lấy 1 trang ngẫu nhiên (tối đa 100 từ),
 * để mỗi lần chơi ra bộ từ khác nhau. Trang ngẫu nhiên trống thì lấy lại trang 1.
 */
export const fetchGameWordPool = async (group: LevelGroup, wanted: number): Promise<GameWord[]> => {
  const perLevel = Math.min(100, Math.max(60, Math.ceil((wanted * 1.6) / group.levels.length)));
  const lists = await Promise.all(
    group.levels.map(async (level) => {
      const first = await exploreWordsApi({ cefrLevel: level, page: 1, size: perLevel });
      let items = first.items;
      if (first.totalPages > 1) {
        const page = 1 + Math.floor(Math.random() * first.totalPages);
        if (page > 1) {
          const other = await exploreWordsApi({ cefrLevel: level, page, size: perLevel }).catch(() => null);
          // Trang cuối có thể ít từ: gộp với trang 1 cho đủ
          if (other && other.items.length) items = [...other.items, ...first.items];
        }
      }
      return items.map<GameWord>((w) => ({
        id: w.id,
        word: w.word,
        meaning: w.definitionVi,
        ipa: w.ipaUs,
        partOfSpeech: w.partOfSpeech,
        level: w.cefrLevel || level,
      }));
    }),
  );
  return lists.flat();
};

// ---------- Kỷ lục trên máy ----------
const BEST_KEY = 'word_shooter_best';

export const readBestScores = (): Record<string, number> => {
  try {
    const raw = Storage.getItemSync(BEST_KEY);
    const data = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
};

/** Lưu kỷ lục của cụm trình độ, trả về true nếu là kỷ lục mới. */
export const saveBestScore = (groupKey: string, score: number): boolean => {
  const best = readBestScores();
  if (score <= (best[groupKey] ?? 0)) return false;
  try {
    Storage.setItemSync(BEST_KEY, JSON.stringify({ ...best, [groupKey]: score }));
  } catch {
    // không lưu được vẫn chơi bình thường
  }
  return true;
};

// ---------- Cộng XP qua API ôn thẻ có sẵn (không sửa backend) ----------
// Mỗi từ bắn đúng = một lượt ôn "Nhớ" (rating 2) của thẻ trong bộ "Trò chơi bắn ngọc":
// backend tự cộng XP như ôn flashcard, tính vào nhiệm vụ ôn thẻ và lịch ôn. Từ sai không gửi.

export const GAME_DECK_NAME = 'Trò chơi bắn ngọc';
const REVIEW_GOOD = 2;

const cardWord = (front: string) => front.split('  ')[0].trim().toLowerCase();

const findOrCreateGameDeck = async (): Promise<DeckDTO> => {
  const mine = await fetchMyDecksApi();
  const found = mine.find((d) => d.name === GAME_DECK_NAME);
  if (found) return found;
  return createDeckApi({
    name: GAME_DECK_NAME,
    description: 'Từ vựng bạn đã bắn đúng trong trò chơi Bắn ngọc từ vựng.',
    isPublic: false,
    studyMode: 'srs',
  });
};

/** Chạy tối đa `limit` việc cùng lúc. */
const runPool = async <T,>(items: T[], limit: number, job: (item: T) => Promise<void>) => {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await job(item);
    }
  });
  await Promise.all(workers);
};

export interface AwardResult {
  xp: number;
  reviewed: number;
  failed: number;
}

export const awardGameXp = async (correctWords: GameWord[]): Promise<AwardResult> => {
  const unique = correctWords.filter((w, i, arr) => arr.findIndex((x) => x.word.toLowerCase() === w.word.toLowerCase()) === i);
  if (unique.length === 0) return { xp: 0, reviewed: 0, failed: 0 };
  const deck = await findOrCreateGameDeck();
  const detail = await fetchDeckByIdApi(deck.id).catch(() => deck);
  const existing = new Map<string, number>();
  for (const c of detail.cards ?? []) existing.set(cardWord(c.customFront), Number(c.id));

  let xp = 0;
  let reviewed = 0;
  let failed = 0;
  await runPool(unique, 4, async (w) => {
    try {
      let cardId = existing.get(w.word.toLowerCase());
      if (cardId === undefined) {
        const card = await saveWordToDeckApi({
          word: w.word,
          meaningVi: w.meaning,
          ipa: w.ipa,
          targetDeckId: Number(deck.id),
        });
        cardId = Number(card.id);
      }
      const res = await submitSrsReviewApi({ cardId, rating: REVIEW_GOOD });
      xp += res.xpEarned ?? 0;
      reviewed += 1;
    } catch {
      failed += 1;
    }
  });
  return { xp, reviewed, failed };
};
