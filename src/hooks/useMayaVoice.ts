"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askMaya, MayaResponse } from "@/services/mayaService";

export type MayaState =
  | "idle"
  | "activating"
  | "listening"
  | "thinking"
  | "speaking"
  | "closing";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      isFinal: boolean;
      [alt: number]: { transcript: string };
    };
    length: number;
  };
  resultIndex: number;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const BAR_COUNT = 24;

export function useMayaVoice() {
  const [state, setState] = useState<MayaState>("idle");
  const [isOpen, setIsOpen] = useState(false);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [userTranscript, setUserTranscript] = useState("");
  const [lastResponse, setLastResponse] = useState<MayaResponse | null>(null);
  const [error, setError] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(BAR_COUNT).fill(0.14));

  const stateRef = useRef<MayaState>("idle");
  const isOpenRef = useRef(false);
  const wakeEnabledRef = useRef(false);
  const activeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const closingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const startListeningRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    wakeEnabledRef.current = wakeWordEnabled;
  }, [wakeWordEnabled]);

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  // Preload and pick the most natural-sounding available voice.
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pickBestVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      const scored = voices
        .filter((v) => /^en/i.test(v.lang))
        .map((v) => {
          let score = 0;
          const n = v.name.toLowerCase();
          if (/natural|neural|online|premium|enhanced/i.test(n)) score += 60;
          if (/en[-_]in/i.test(v.lang)) score += 25;
          if (/neerja|heera|veena|aria|samantha|karen|serena|moira|tessa/i.test(n)) score += 30;
          if (/google uk english female|google us english/i.test(n)) score += 22;
          if (/female/i.test(n)) score += 10;
          if (/zira|david|mark/i.test(n)) score -= 8;
          return { v, score };
        })
        .sort((a, b) => b.score - a.score);
      selectedVoiceRef.current = scored[0]?.v || voices.find((v) => /^en/i.test(v.lang)) || null;
    };
    pickBestVoice();
    window.speechSynthesis.onvoiceschanged = pickBestVoice;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
    setBars(Array(BAR_COUNT).fill(0.14));
  }, []);

  const stopActiveRecognition = useCallback(() => {
    if (activeRecRef.current) {
      try {
        activeRecRef.current.onend = null;
        activeRecRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      activeRecRef.current = null;
    }
  }, []);

  const stopWakeRecognition = useCallback(() => {
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.onend = null;
        wakeRecRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      wakeRecRef.current = null;
    }
  }, []);

  const startSpeakingMeter = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const tick = (now: number) => {
      if (stateRef.current !== "speaking") return;
      const t = now / 180;
      const nextBars = Array.from({ length: BAR_COUNT }, (_, i) => {
        const wave =
          Math.sin(t + i * 0.45) * 0.32 +
          Math.sin(t * 1.7 + i * 0.9) * 0.22 +
          0.42;
        const centerBias = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / (BAR_COUNT / 1.7);
        return Math.max(0.14, Math.min(1, wave * (0.45 + centerBias * 0.7)));
      });
      setBars(nextBars);
      setAudioLevel(0.45 + Math.sin(t * 1.3) * 0.22);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startMicMeter = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (stateRef.current !== "listening") {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (stateRef.current !== "listening") return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 255;
        setAudioLevel(Math.min(1, avg * 2.2));
        const nextBars = Array.from({ length: BAR_COUNT }, (_, i) => {
          const idx = Math.min(data.length - 1, Math.floor((i / BAR_COUNT) * data.length));
          const val = data[idx] / 255;
          return Math.max(0.14, Math.min(1, val * 1.35 + avg * 0.25));
        });
        setBars(nextBars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback gracefully — orb still animates softly even without mic meter permission
    }
  }, []);

  const speak = useCallback(
    (text: string, onDone?: () => void) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setState("speaking");
        startSpeakingMeter();
        setTimeout(() => {
          stopAudioMeter();
          onDone?.();
        }, Math.min(4500, Math.max(1500, text.length * 38)));
        return;
      }

      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.99;
      utter.pitch = 1.04;
      utter.volume = 1;
      utter.lang = selectedVoiceRef.current?.lang || "en-IN";
      if (selectedVoiceRef.current) {
        utter.voice = selectedVoiceRef.current;
      }

      utter.onstart = () => {
        setState("speaking");
        startSpeakingMeter();
      };
      utter.onend = () => {
        stopAudioMeter();
        onDone?.();
      };
      utter.onerror = () => {
        stopAudioMeter();
        onDone?.();
      };
      window.speechSynthesis.speak(utter);
    },
    [startSpeakingMeter, stopAudioMeter]
  );

  const closeMaya = useCallback(
    (withFarewell = false) => {
      stopActiveRecognition();
      stopAudioMeter();
      if (activateTimerRef.current) clearTimeout(activateTimerRef.current);
      if (closingTimerRef.current) clearTimeout(closingTimerRef.current);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);

      setState("closing");
      const finishClose = () => {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
        stopAudioMeter();
        setIsOpen(false);
        setState("idle");
        setError("");
      };

      if (withFarewell) {
        speak("You're welcome! Just say Hey Maya anytime.", () => {
          closingTimerRef.current = setTimeout(finishClose, 260);
        });
      } else {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
        closingTimerRef.current = setTimeout(finishClose, 420);
      }
    },
    [speak, stopActiveRecognition, stopAudioMeter]
  );

  const processQuery = useCallback(
    async (queryText: string) => {
      const cleaned = queryText.trim();
      if (!cleaned) return;
      stopActiveRecognition();
      stopAudioMeter();
      setError("");
      setUserTranscript(cleaned);
      setState("thinking");

      try {
        const res = await askMaya(cleaned);
        setLastResponse(res);

        if (res.closing) {
          setState("closing");
          speak(res.reply, () => {
            closingTimerRef.current = setTimeout(() => {
              setIsOpen(false);
              setState("idle");
            }, 300);
          });
          return;
        }

        speak(res.reply, () => {
          if (isOpenRef.current && stateRef.current !== "closing") {
            if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
            // Brief natural pause before listening again so Maya doesn't catch her own echo.
            resumeTimerRef.current = setTimeout(() => {
              if (isOpenRef.current && stateRef.current !== "closing") {
                startListeningRef.current?.();
              }
            }, 380);
          }
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not reach Maya.";
        setError(msg);
        setState("listening");
      }
    },
    [speak, stopActiveRecognition, stopAudioMeter]
  );

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    setError("");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopActiveRecognition();
    stopWakeRecognition();

    if (!Ctor) {
      setState("listening");
      setError("Voice recognition is not supported in this browser. You can type your question below.");
      return;
    }

    setState("listening");
    void startMicMeter();

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = "en-IN";
      activeRecRef.current = rec;

      let latestFinal = "";
      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            latestFinal += ` ${chunk}`;
          } else {
            interim += chunk;
          }
        }
        const combined = (latestFinal || interim).trim();
        if (combined) setUserTranscript(combined);
        if (latestFinal.trim()) {
          void processQuery(latestFinal.trim());
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        stopAudioMeter();
        setError(
          ev.error === "not-allowed"
            ? "Microphone access was denied. Enable mic permissions or type below."
            : "Could not capture voice. Tap the mic to retry or type below."
        );
      };

      rec.onend = () => {
        activeRecRef.current = null;
        if (stateRef.current === "listening") {
          stopAudioMeter();
        }
      };

      rec.start();
    } catch {
      stopAudioMeter();
      setError("Could not start microphone listening. You can type your question below.");
    }
  }, [processQuery, startMicMeter, stopActiveRecognition, stopAudioMeter, stopWakeRecognition]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const openMaya = useCallback(
    (initialQuery?: string) => {
      if (closingTimerRef.current) clearTimeout(closingTimerRef.current);
      if (activateTimerRef.current) clearTimeout(activateTimerRef.current);
      stopWakeRecognition();
      setError("");
      setIsOpen(true);
      setState("activating");
      setUserTranscript(initialQuery || "");

      activateTimerRef.current = setTimeout(() => {
        if (initialQuery) {
          void processQuery(initialQuery);
        } else {
          startListening();
        }
      }, 620);
    },
    [processQuery, startListening, stopWakeRecognition]
  );

  const interruptSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopAudioMeter();
    startListening();
  }, [startListening, stopAudioMeter]);

  // Optional active-session "Hey Maya" wake-word listener
  useEffect(() => {
    if (!wakeWordEnabled || isOpen || !voiceSupported) {
      stopWakeRecognition();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    const startWake = () => {
      if (cancelled || isOpenRef.current || !wakeEnabledRef.current) return;
      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-IN";
        wakeRecRef.current = rec;

        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript.toLowerCase();
            if (/\bhey\s+maya\b|\bok(?:ay)?\s+maya\b|\bhi\s+maya\b/.test(text)) {
              const afterWake = text.split(/maya/i)[1]?.trim();
              stopWakeRecognition();
              openMaya(afterWake && afterWake.length > 3 ? afterWake : undefined);
              return;
            }
          }
        };

        rec.onend = () => {
          if (!cancelled && !isOpenRef.current && wakeEnabledRef.current) {
            setTimeout(startWake, 450);
          }
        };
        rec.onerror = () => {
          // Stop quietly if permission denied
        };
        rec.start();
      } catch {
        // Ignore start race errors
      }
    };

    startWake();
    return () => {
      cancelled = true;
      stopWakeRecognition();
    };
  }, [wakeWordEnabled, isOpen, voiceSupported, openMaya, stopWakeRecognition]);

  useEffect(() => {
    return () => {
      stopActiveRecognition();
      stopWakeRecognition();
      stopAudioMeter();
      if (activateTimerRef.current) clearTimeout(activateTimerRef.current);
      if (closingTimerRef.current) clearTimeout(closingTimerRef.current);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopActiveRecognition, stopAudioMeter, stopWakeRecognition]);

  return {
    state,
    isOpen,
    voiceSupported,
    wakeWordEnabled,
    setWakeWordEnabled,
    userTranscript,
    lastResponse,
    error,
    audioLevel,
    bars,
    openMaya,
    closeMaya,
    startListening,
    interruptSpeaking,
    sendTextQuery: processQuery,
  };
}
