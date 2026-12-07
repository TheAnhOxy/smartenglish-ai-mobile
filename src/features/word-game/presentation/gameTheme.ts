// Hệ màu riêng của trò chơi "Bắn ngọc từ vựng".
// SETUP: màn thiết lập (sáng, kiểu ứng dụng học tập) — viết trong StyleSheet nên tự đổi theo giao diện tối của app.
// NEON: màn chơi (luôn là không gian tối), dùng style inline để không bị đổi màu theo theme.

export const SETUP = {
  bg: '#F6F8FC',
  bgSoft: '#EEF2FF',
  card: '#FFFFFF',
  primary: '#6366F1',
  primaryDark: '#4F46E5',
  primaryLight: '#EEF2FF',
  secondary: '#38BDF8',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  text: '#0F172A',
  textSoft: '#64748B',
  border: '#E2E8F0',
} as const;

/** Màu theo cụm trình độ: nền nhạt, màu nhấn, màu chữ đậm. */
export const LEVEL_TINT = {
  beginner: { soft: '#ECFDF5', accent: '#10B981', strong: '#047857' },
  intermediate: { soft: '#EEF2FF', accent: '#6366F1', strong: '#4338CA' },
  advanced: { soft: '#F5F3FF', accent: '#8B5CF6', strong: '#6D28D9' },
} as const;

export const NEON = {
  bg: '#080B1A',
  bgSoft: '#13182F',
  deep: '#050816',
  surface: '#161B35',
  primary: '#8B5CF6',
  cyan: '#22D3EE',
  blue: '#00A3FF',
  purple: '#A855F7',
  pink: '#F472B6',
  success: '#34D399',
  error: '#FF5470',
  gold: '#FBBF24',
  text: '#F8FAFC',
  textSoft: '#94A3B8',
  border: '#343B60',
  glass: 'rgba(22, 27, 53, 0.78)',
} as const;

/** Màu trang trí của mục tiêu năng lượng — chỉ trang trí, không liên quan đúng/sai. */
export const ORB_COLORS = ['#22D3EE', '#A855F7', '#34D399', '#00A3FF', '#F59E0B', '#F472B6'] as const;

/** Chuyển động của mục tiêu theo cụm (chỉ thay đổi độ khó chuyển động, không đổi luật chơi). */
export const MOTION = {
  beginner: { speed: 16, wobble: 9, cycle: 6.5 },
  intermediate: { speed: 22, wobble: 11, cycle: 5.2 },
  advanced: { speed: 28, wobble: 13, cycle: 4.2 },
} as const;
