import * as Speech from 'expo-speech';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { chooseBestVoice } from './voiceQuality';
import { getGatewayUrl } from '@/src/core/api/client';
import { assignVoices, parseDialogue, type SpeakerVoice, type VoiceInfo } from './dialogueScript';

export interface SpeakOptions {
  language?: string;
  rate?: number;
  pitch?: number;
  onDone?: () => void;
  onError?: (error: any) => void;
}

let activeWebAudio: HTMLAudioElement | null = null;
let activeSpeechSession = 0;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeNativePlayer: AudioPlayer | null = null;

const releaseNativePlayer = () => {
  const p = activeNativePlayer;
  activeNativePlayer = null;
  if (!p) return;
  try {
    p.pause();
    p.remove();
  } catch (_) {}
};

export const stopAllAudio = async () => {
  if (activeWebAudio) {
    try {
      activeWebAudio.pause();
      activeWebAudio.currentTime = 0;
      activeWebAudio.removeAttribute('src');
      activeWebAudio.load();
    } catch (_) {}
    activeWebAudio = null;
  }
  releaseNativePlayer();
  await stopSpeech();
};

export const createManagedWebAudio = (url: string): HTMLAudioElement => {
  void stopAllAudio();
  const audio = new Audio(url);
  activeWebAudio = audio;
  const release = () => {
    if (activeWebAudio === audio) activeWebAudio = null;
  };
  audio.addEventListener('ended', release, { once: true });
  audio.addEventListener('error', release, { once: true });
  return audio;
};

/**
 * Stops any ongoing speech across native and web.
 */
export const stopSpeech = async () => {
  activeSpeechSession += 1;
  try {
    await Speech.stop();
  } catch (e) {
    // Ignore cleanup error
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {
      // Ignore cleanup error
    }
  }
};

// Giọng đọc tự nhiên nhất có trên máy (ưu tiên bản Premium/Enhanced/Neural), chọn một lần rồi dùng lại
let naturalVoice: { id?: string; webVoice?: SpeechSynthesisVoice } | null = null;

// Android: giọng được chọn có thể chưa tải về máy (hoặc cần mạng) → TTS im lặng mà KHÔNG báo lỗi.
// Nếu sau VOICE_START_TIMEOUT_MS chưa bắt đầu đọc, đọc lại bằng giọng mặc định và bỏ giọng đó từ nay.
const VOICE_START_TIMEOUT_MS = 1500;
const brokenVoices = new Set<string>();

type NativeSpeakOptions = Omit<Speech.SpeechOptions, 'onStart' | 'voice'>;

// Engine TTS của máy đã được xác nhận là không phát được (BlueStacks / thiếu Google TTS)
// → các lần sau đi thẳng tới giọng đọc từ server, không chờ watchdog nữa.
let nativeTtsBroken = false;

/** Phát một nguồn audio (URL) trên native; onFail khi không tải/phát được trong 6s. */
const playNativeSource = (
  source: { uri: string; headers?: Record<string, string> },
  onDone: () => void,
  onFail: (e: unknown) => void,
  isCurrent: () => boolean,
) => {
  releaseNativePlayer();
  let finished = false;
  try {
    const player = createAudioPlayer(source);
    activeNativePlayer = player;
    const timer = setTimeout(() => {
      if (finished || player.playing) return;
      finished = true;
      if (activeNativePlayer === player) releaseNativePlayer();
      if (isCurrent()) onFail(new Error('Audio load timeout'));
    }, 6000);
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.playing) clearTimeout(timer);
      if (status.didJustFinish && !finished) {
        finished = true;
        clearTimeout(timer);
        if (activeNativePlayer === player) releaseNativePlayer();
        if (isCurrent()) onDone();
      }
    });
    player.play();
  } catch (e) {
    finished = true;
    if (isCurrent()) onFail(e);
  }
};

/** Giọng đọc neural tạo trên server (edge-tts, miễn phí) — dùng khi máy không có TTS. */
const speakViaServer = (text: string, opts: NativeSpeakOptions, isCurrent: () => boolean, voiceIndex = 0) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useAuthStore } = require('@/src/core/flows/authStore') as typeof import('@/src/core/flows/authStore');
  const token = useAuthStore.getState().accessToken;
  const qs = `text=${encodeURIComponent(text.slice(0, 600))}&voice=${voiceIndex % 4}&rate=${(opts.rate ?? 1).toFixed(2)}`;
  playNativeSource(
    { uri: `${getGatewayUrl()}/api/v1/ai-practice/tts?${qs}`, headers: token ? { Authorization: `Bearer ${token}` } : undefined },
    () => opts.onDone?.(),
    (e) => opts.onError?.(e instanceof Error ? e : new Error(String(e))),
    isCurrent,
  );
};

/**
 * Đọc trên native theo chuỗi dự phòng:
 * 1) giọng tốt nhất đã chọn → 2) giọng mặc định của máy → 3) giọng đọc từ server.
 * Android không báo lỗi khi giọng/engine hỏng — chỉ im lặng — nên mỗi bước có watchdog chờ onStart.
 */
const speakNativeWithFallback = (
  text: string,
  voiceId: string | undefined,
  opts: NativeSpeakOptions,
  isCurrent: () => boolean,
  serverVoiceIndex = 0,
) => {
  if (nativeTtsBroken || ttsEngineAvailable === false) {
    speakViaServer(text, opts, isCurrent, serverVoiceIndex);
    return;
  }

  const attempt = (voice: string | undefined, next: () => void) => {
    let started = false;
    let moved = false;
    const fail = () => {
      if (started || moved || !isCurrent()) return;
      moved = true;
      clearTimeout(timer);
      void Speech.stop().finally(() => {
        if (isCurrent()) next();
      });
    };
    const timer = setTimeout(fail, VOICE_START_TIMEOUT_MS);
    Speech.speak(text, {
      ...opts,
      ...(voice ? { voice } : {}),
      onStart: () => {
        started = true;
        clearTimeout(timer);
      },
      onDone: () => {
        if (!started) return fail();
        opts.onDone?.();
      },
      onError: (e) => {
        if (!started) return fail();
        opts.onError?.(e);
      },
    });
  };

  const viaDefaultVoice = () =>
    attempt(undefined, () => {
      nativeTtsBroken = true;
      speakViaServer(text, opts, isCurrent, serverVoiceIndex);
    });

  const usable = voiceId && !brokenVoices.has(voiceId) ? voiceId : undefined;
  if (!usable) {
    viaDefaultVoice();
    return;
  }
  attempt(usable, () => {
    brokenVoices.add(usable);
    if (naturalVoice?.id === usable) naturalVoice = {};
    viaDefaultVoice();
  });
};

export { chooseBestVoice, scoreVoice, type VoiceCandidate } from './voiceQuality';

const pickNaturalVoice = async () => {
  if (naturalVoice) return naturalVoice;
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.speechSynthesis) return (naturalVoice = {});
      let voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) {
        await new Promise<void>((resolve) => {
          window.speechSynthesis.addEventListener('voiceschanged', () => resolve(), { once: true });
          setTimeout(resolve, 1000);
        });
        voices = window.speechSynthesis.getVoices();
      }
      const best = chooseBestVoice(voices.map((v) => ({ name: v.name, identifier: v.voiceURI, language: v.lang, voice: v })));
      return (naturalVoice = { webVoice: best?.voice });
    }
    const voices = await Speech.getAvailableVoicesAsync();
    const best = chooseBestVoice(voices);
    return (naturalVoice = { id: best?.identifier });
  } catch {
    return (naturalVoice = {});
  }
};

// Máy không có engine TTS (BlueStacks, Android thiếu Google TTS) → danh sách giọng rỗng
let ttsEngineAvailable: boolean | null = null;
const hasTtsEngine = async (): Promise<boolean> => {
  if (ttsEngineAvailable !== null) return ttsEngineAvailable;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    ttsEngineAvailable = voices.length > 0;
  } catch {
    ttsEngineAvailable = false;
  }
  return ttsEngineAvailable;
};

// File phát âm người thật từ từ điển công khai (không cần key); nhớ theo từ trong phiên
const dictionaryAudioCache = new Map<string, string | undefined>();
const lookupDictionaryAudio = async (word: string): Promise<string | undefined> => {
  const key = word.trim().toLowerCase();
  if (!/^[a-z][a-z' -]{0,40}$/.test(key)) return undefined;
  if (dictionaryAudioCache.has(key)) return dictionaryAudioCache.get(key);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`, {
      signal: controller.signal,
    });
    const data: unknown = res.ok ? await res.json() : [];
    const urls = (Array.isArray(data) ? data : [])
      .flatMap((e) => (Array.isArray((e as { phonetics?: unknown }).phonetics) ? (e as { phonetics: { audio?: string }[] }).phonetics : []))
      .map((p) => p.audio)
      .filter((u): u is string => typeof u === 'string' && /^https:\/\//.test(u));
    const url = urls.find((u) => /-us\.mp3$/i.test(u)) ?? urls[0];
    dictionaryAudioCache.set(key, url);
    return url;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Phát âm một từ: ưu tiên file phát âm thật (từ điển) — chạy được cả khi máy không có engine TTS
 * (BlueStacks, máy thiếu Google TTS). File lỗi / không tải được → đọc bằng TTS như cũ.
 */
export const speakWord = async (text: string, audioUrl: string | undefined, options?: SpeakOptions) => {
  if (!audioUrl && Platform.OS !== 'web' && (nativeTtsBroken || !(await hasTtsEngine()))) {
    audioUrl = await lookupDictionaryAudio(text);
  }
  if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) return speakText(text, options);
  await stopAllAudio();
  const sessionId = ++activeSpeechSession;
  let settled = false;
  const toTts = () => {
    if (settled || sessionId !== activeSpeechSession) return;
    settled = true;
    releaseNativePlayer();
    void speakText(text, options);
  };

  if (Platform.OS === 'web') {
    try {
      const audio = createManagedWebAudio(audioUrl);
      audio.addEventListener('ended', () => {
        settled = true;
        if (sessionId === activeSpeechSession) options?.onDone?.();
      }, { once: true });
      audio.addEventListener('error', toTts, { once: true });
      await audio.play().catch(toTts);
    } catch {
      toTts();
    }
    return;
  }

  playNativeSource(
    { uri: audioUrl },
    () => {
      settled = true;
      options?.onDone?.();
    },
    toTts,
    () => sessionId === activeSpeechSession,
  );
};

/**
 * Hybrid Speech Service:
 * 1. Native Expo Speech API
 * 2. Web SpeechSynthesis API (for Expo Web)
 */
export const speakText = async (text: string, options?: SpeakOptions) => {
  if (!text || text.trim() === '') return;
  const cleanText = text.trim();

  await stopAllAudio();
  const sessionId = ++activeSpeechSession;

  const language = options?.language || 'en-US';
  const voice = /^en/i.test(language) ? await pickNaturalVoice() : {};
  if (Platform.OS !== 'web') await hasTtsEngine();
  if (sessionId !== activeSpeechSession) return;

  // Web: đọc trực tiếp bằng giọng tự nhiên đã chọn
  if (Platform.OS === 'web' && voice.webVoice && typeof window !== 'undefined' && window.speechSynthesis) {
    fallbackWebOrAudio(cleanText, options, sessionId, voice.webVoice);
    return;
  }

  // Tier 1: Try Expo Speech
  try {
    let hasSpoken = false;

    speakNativeWithFallback(
      cleanText,
      voice.id,
      {
        language,
        pitch: options?.pitch || 1.0,
        rate: options?.rate || 0.95,
        onDone: () => {
          if (sessionId !== activeSpeechSession) return;
          hasSpoken = true;
          options?.onDone?.();
        },
        onError: (err) => {
          if (sessionId !== activeSpeechSession) return;
          console.warn('Expo Speech error, switching to audio fallback:', err);
          fallbackWebOrAudio(cleanText, options, sessionId);
        },
      },
      () => sessionId === activeSpeechSession,
    );

    // Web check: if Speech.speak didn't trigger callback on Web within 400ms
    if (Platform.OS === 'web') {
      setTimeout(() => {
        if (sessionId === activeSpeechSession && !hasSpoken && typeof window !== 'undefined' && window.speechSynthesis && !window.speechSynthesis.speaking) {
          fallbackWebOrAudio(cleanText, options, sessionId);
        }
      }, 400);
    }
  } catch (err) {
    console.warn('Speech.speak exception, falling back:', err);
    fallbackWebOrAudio(cleanText, options, sessionId);
  }
};

const loadVoices = async (): Promise<VoiceInfo[]> => {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !window.speechSynthesis) return [];
    const read = () =>
      window.speechSynthesis.getVoices().map((v) => ({ identifier: v.voiceURI, name: v.name, language: v.lang }));
    if (read().length > 0) return read();
    // Trình duyệt nạp danh sách giọng bất đồng bộ
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
      setTimeout(done, 1000);
    });
    return read();
  }
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    return voices.map((v) => ({ identifier: v.identifier, name: v.name, language: v.language }));
  } catch {
    return [];
  }
};

const speakLine = (
  text: string,
  voice: SpeakerVoice,
  rate: number,
  onDone: () => void,
  onError: (e: unknown) => void,
  isCurrent: () => boolean,
  serverVoiceIndex = 0,
) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = rate;
    utterance.pitch = voice.pitch;
    const match = voice.voice ? window.speechSynthesis.getVoices().find((v) => v.voiceURI === voice.voice) : undefined;
    if (match) {
      utterance.voice = match;
      utterance.lang = match.lang;
    }
    utterance.onend = onDone;
    utterance.onerror = onError;
    // Chrome bỏ sự kiện onend nếu utterance bị thu gom bộ nhớ: giữ tham chiếu tới khi đọc xong
    activeUtterance = utterance;
    window.speechSynthesis.speak(utterance);
    return;
  }
  speakNativeWithFallback(text, voice.voice, { language: 'en-US', pitch: voice.pitch, rate, onDone, onError }, isCurrent, serverVoiceIndex);
};

/**
 * Đọc hội thoại nhiều người: mỗi người nói một giọng riêng (nam/nữ), lần lượt từng lượt.
 * Dừng bằng stopAllAudio() như mọi âm thanh khác.
 */
export const speakDialogue = async (script: string, options?: SpeakOptions) => {
  const lines = parseDialogue(script);
  if (lines.length === 0) return;
  await stopAllAudio();
  const sessionId = ++activeSpeechSession;
  const voices = assignVoices(lines, await loadVoices());
  if (Platform.OS !== 'web') await hasTtsEngine();
  if (sessionId !== activeSpeechSession) return;
  // Mỗi người nói một giọng server khác nhau (khi phải dùng giọng đọc từ server)
  const speakerOrder = [...new Set(lines.map((l) => l.speaker))];
  const rate = options?.rate || 0.9;
  let index = 0;
  const next = () => {
    if (sessionId !== activeSpeechSession) return;
    if (index >= lines.length) {
      options?.onDone?.();
      return;
    }
    const line = lines[index++];
    speakLine(
      line.text,
      voices[line.speaker],
      rate,
      () => setTimeout(next, 250),
      (e) => {
        if (sessionId !== activeSpeechSession) return;
        options?.onError?.(e);
      },
      () => sessionId === activeSpeechSession,
      speakerOrder.indexOf(line.speaker),
    );
  };
  next();
};

const fallbackWebOrAudio = async (
  text: string,
  options: SpeakOptions | undefined,
  sessionId: number,
  webVoice?: SpeechSynthesisVoice
) => {
  if (sessionId !== activeSpeechSession) return;
  // Tier 2: Web SpeechSynthesis
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = options?.language || 'en-US';
      utterance.rate = options?.rate || 0.95;
      if (webVoice) {
        utterance.voice = webVoice;
        utterance.lang = webVoice.lang;
      }
      activeUtterance = utterance;
      utterance.onend = () => {
        if (sessionId === activeSpeechSession) options?.onDone?.();
      };
      utterance.onerror = (e) => {
        if (sessionId !== activeSpeechSession) return;
        console.warn('Web SpeechSynthesis error:', e);
        options?.onError?.(e);
      };
      window.speechSynthesis.speak(utterance);
      return;
    } catch (e) {
      console.warn('Web SpeechSynthesis failed:', e);
    }
  }

  options?.onError?.(new Error('Speech playback is unavailable on this device.'));
};
