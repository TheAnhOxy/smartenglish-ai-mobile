import { cleanWords, hitScore, levelGroupOf, makeRound, pickGameWords, shortMeaning, starsFor, type GameWord } from '../wordShooter';

const w = (i: number, meaning = `nghĩa ${i}`): GameWord => ({ id: String(i), word: `word${i}`, meaning, level: 'B1' });
const pool = Array.from({ length: 120 }, (_, i) => w(i));

describe('word shooter', () => {
  it('chọn đúng số từ ngẫu nhiên, không trùng', () => {
    const picked = pickGameWords(pool, 80);
    expect(picked).toHaveLength(80);
    expect(new Set(picked.map((x) => x.id)).size).toBe(80);
  });

  it('kho ít hơn số từ yêu cầu thì lấy hết', () => {
    expect(pickGameWords(pool.slice(0, 30), 50)).toHaveLength(30);
  });

  it('bỏ từ thiếu nghĩa và nghĩa trùng (tránh hai ngọc cùng đúng)', () => {
    const cleaned = cleanWords([w(1, 'loại bỏ'), w(2, 'Loại bỏ'), w(3, ''), w(4, 'bữa trưa')]);
    expect(cleaned.map((x) => x.id)).toEqual(['1', '4']);
  });

  it('mỗi lượt có đúng số ngọc và đúng 1 nghĩa đúng', () => {
    for (let i = 0; i < 20; i++) {
      const round = makeRound(pool[i], pool, 4);
      expect(round.options).toHaveLength(4);
      expect(round.options[round.answerIndex]).toBe(pool[i].meaning);
      expect(round.options.filter((o) => o === pool[i].meaning)).toHaveLength(1);
      expect(new Set(round.options).size).toBe(4);
    }
  });

  it('nghĩa dài được rút gọn cho vừa viên ngọc', () => {
    expect(shortMeaning('bị chết máy, bị hỏng; ngừng hoạt động')).toBe('bị chết máy, bị hỏng');
    // Không cắt bằng dấu ba chấm
    expect(shortMeaning('sự sắp xếp chỗ ở, nơi ăn ở cho khách du lịch trong mùa cao điểm')).toBe('sự sắp xếp chỗ ở');
    expect(shortMeaning('x'.repeat(50))).toBe('x'.repeat(50));
  });

  it('điểm, sao và cụm trình độ', () => {
    expect(hitScore(0, 10, 10)).toBe(15);
    expect(hitScore(5, 0, 10)).toBe(20);
    expect(starsFor(45, 50)).toBe(3);
    expect(starsFor(10, 50)).toBe(0);
    expect(levelGroupOf('advanced').levels).toEqual(['C1', 'C2']);
    expect(levelGroupOf('xyz').key).toBe('intermediate');
  });
});
