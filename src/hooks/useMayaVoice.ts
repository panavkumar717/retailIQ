"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askMaya, MayaResponse } from "@/services/mayaService";
import {
  executeBrowserAction,
  MayaPendingApproval,
  MayaTaskStep,
  PageRouterAdapter,
} from "@/lib/maya-browser-agent";

const BROWSER_TOOLS = new Set([
  "navigateToPage",
  "addProductToBill",
  "clickProductAction",
  "clickElement",
  "searchWebsite",
  "typeIntoField",
  "selectOption",
  "scrollPage",
  "goBack",
  "goForward",
  "closeModal",
  "inspectCurrentPage",
  "getCurrentPageState",
]);

function describeBrowserStep(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case "navigateToPage":
      return `Opening ${String(args.destination || "page")}`;
    case "addProductToBill":
      return `Adding ${Number(args.quantity) || 1} × ${String(args.productName || "item")} to bill`;
    case "clickProductAction":
      return `${String(args.action || "Clicking")} on "${String(args.productName || "product")}"`;
    case "clickElement":
      return `Clicking "${String(args.target || "element")}"`;
    case "searchWebsite":
      return `Searching for "${String(args.query || "")}"`;
    case "typeIntoField":
      return `Typing into ${String(args.field || "field")}`;
    case "selectOption":
      return `Selecting "${String(args.option || "")}"`;
    case "scrollPage":
      return `Scrolling ${String(args.direction || "down")}`;
    case "goBack":
      return "Going back";
    case "goForward":
      return "Going forward";
    case "closeModal":
      return "Closing dialog";
    case "inspectCurrentPage":
    case "getCurrentPageState":
      return "Inspecting current page";
    default:
      return name;
  }
}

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

function floatToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === 16000) return input;
  const ratio = inputRate / 16000;
  const newLength = Math.floor(input.length / ratio);
  const output = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = Math.min(input.length - 1, Math.round(i * ratio));
    output[i] = input[idx];
  }
  return output;
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  const int16 = new Int16Array(bytes.buffer);
  const out = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) out[i] = int16[i] / 0x8000;
  return out;
}

const BAR_COUNT = 24;

export function useMayaVoice(router?: PageRouterAdapter) {
  const [state, setState] = useState<MayaState>("idle");
  const [isOpen, setIsOpen] = useState(false);
  const [isDocked, setIsDocked] = useState(false);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(true);
  const [wakeArmed, setWakeArmed] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [userTranscript, setUserTranscript] = useState("");
  const [lastResponse, setLastResponse] = useState<MayaResponse | null>(null);
  const [taskSteps, setTaskSteps] = useState<MayaTaskStep[]>([]);
  const [pendingApproval, setPendingApproval] = useState<MayaPendingApproval | null>(null);
  const [error, setError] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(BAR_COUNT).fill(0.14));

  const routerRef = useRef<PageRouterAdapter | undefined>(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const stateRef = useRef<MayaState>("idle");
  const isOpenRef = useRef(false);
  const wakeEnabledRef = useRef(true);
  const liveModeRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const rafRef = useRef<number | null>(null);
  const closingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const startListeningRef = useRef<(() => void) | null>(null);
  const turnTranscriptRef = useRef<string>("");
  const sessionIdRef = useRef(0);
  const turnGenRef = useRef(0);
  const cancelledToolIdsRef = useRef<Set<string>>(new Set());
  const closeDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWakeAtRef = useRef(0);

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

  // Preload best fallback browser voice if Gemini Live is unavailable.
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pick = () => {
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
          return { v, score };
        })
        .sort((a, b) => b.score - a.score);
      selectedVoiceRef.current = scored[0]?.v || voices.find((v) => /^en/i.test(v.lang)) || null;
    };
    pick();
    window.speechSynthesis.onvoiceschanged = pick;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Arm wake-word listener after the first user interaction (browser autoplay/mic policy).
  useEffect(() => {
    if (wakeArmed) return;
    const arm = () => setWakeArmed(true);
    window.addEventListener("pointerdown", arm, { once: true });
    window.addEventListener("keydown", arm, { once: true });
    return () => {
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
    };
  }, [wakeArmed]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    activeSourcesRef.current = [];
    if (playCtxRef.current) {
      nextPlayTimeRef.current = playCtxRef.current.currentTime;
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setAudioLevel(0);
    setBars(Array(BAR_COUNT).fill(0.14));
  }, []);

  const stopLiveSocket = useCallback(() => {
    liveModeRef.current = false;
    setLiveConnected(false);
    stopPlaybackQueue();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    if (playCtxRef.current) {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
  }, [stopPlaybackQueue]);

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
        wakeRecRef.current.onresult = null;
        wakeRecRef.current.onerror = null;
        wakeRecRef.current.onend = null;
        wakeRecRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      wakeRecRef.current = null;
    }
  }, []);

  const updateWaveformFromLevel = useCallback((lvl: number) => {
    const t = performance.now() / 160;
    const nextBars = Array.from({ length: BAR_COUNT }, (_, i) => {
      const center = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / (BAR_COUNT / 1.55);
      const wave = 0.65 + Math.sin(t + i * 0.55) * 0.25 + Math.cos(t * 1.6 - i * 0.4) * 0.15;
      return Math.max(0.12, Math.min(1, lvl * 1.45 * wave * (0.4 + center * 0.8) + 0.08));
    });
    setAudioLevel(Math.min(1, lvl));
    setBars(nextBars);
  }, []);

  const closeMaya = useCallback(
    (withFarewell = false) => {
      // Invalidate any in-flight Gemini Live handshake immediately.
      sessionIdRef.current += 1;
      isOpenRef.current = false;
      turnTranscriptRef.current = "";

      if (activateTimerRef.current) clearTimeout(activateTimerRef.current);
      if (closingTimerRef.current) clearTimeout(closingTimerRef.current);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      if (closeDelayTimerRef.current) clearTimeout(closeDelayTimerRef.current);

      stopActiveRecognition();
      stopPlaybackQueue();
      stopAudioMeter();

      // Cut off incoming WebSocket audio immediately so Maya stops talking at once.
      if (wsRef.current) {
        try {
          wsRef.current.onmessage = null;
          wsRef.current.onclose = null;
          wsRef.current.onerror = null;
          wsRef.current.close();
        } catch {
          // Ignore close errors
        }
        wsRef.current = null;
      }
      liveModeRef.current = false;
      setLiveConnected(false);

      setState("closing");
      const finish = () => {
        if (playCtxRef.current) {
          playCtxRef.current.close().catch(() => {});
          playCtxRef.current = null;
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
        setIsOpen(false);
        setIsDocked(false);
        setState("idle");
        setLastResponse(null);
        setTaskSteps([]);
        setPendingApproval(null);
        setUserTranscript("");
        setError("");
      };

      if (withFarewell && typeof window !== "undefined" && "speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance("You're welcome! Just say Hey Maya anytime.");
        u.rate = 0.99;
        u.pitch = 1.04;
        if (selectedVoiceRef.current) u.voice = selectedVoiceRef.current;
        u.onend = () => {
          closingTimerRef.current = setTimeout(finish, 200);
        };
        u.onerror = () => finish();
        window.speechSynthesis.speak(u);
      } else {
        closingTimerRef.current = setTimeout(finish, 420);
      }
    },
    [stopActiveRecognition, stopAudioMeter, stopPlaybackQueue]
  );

  // Fallback text/STT -> REST -> speechSynthesis flow
  const speakFallback = useCallback(
    (text: string, onDone?: () => void) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setState("speaking");
        setTimeout(() => onDone?.(), Math.min(4000, Math.max(1500, text.length * 36)));
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.99;
      utter.pitch = 1.04;
      utter.lang = selectedVoiceRef.current?.lang || "en-IN";
      if (selectedVoiceRef.current) utter.voice = selectedVoiceRef.current;

      utter.onstart = () => {
        setState("speaking");
        const tick = () => {
          if (stateRef.current !== "speaking") return;
          updateWaveformFromLevel(0.48 + Math.sin(performance.now() / 170) * 0.24);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      };
      utter.onend = () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        onDone?.();
      };
      utter.onerror = () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        onDone?.();
      };
      window.speechSynthesis.speak(utter);
    },
    [updateWaveformFromLevel]
  );

  const processFallbackQuery = useCallback(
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
          speakFallback(res.reply, () => {
            closingTimerRef.current = setTimeout(() => {
              setIsOpen(false);
              setState("idle");
            }, 300);
          });
          return;
        }
        speakFallback(res.reply, () => {
          if (isOpenRef.current && stateRef.current !== "closing") {
            resumeTimerRef.current = setTimeout(() => {
              if (isOpenRef.current && stateRef.current !== "closing") {
                startListeningRef.current?.();
              }
            }, 360);
          }
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not reach Maya.");
        setState("listening");
      }
    },
    [speakFallback, stopActiveRecognition, stopAudioMeter]
  );

  const startFallbackListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    setError("");
    stopActiveRecognition();
    if (!Ctor) {
      setState("listening");
      setError("Voice recognition is not supported in this browser. Type your question below.");
      return;
    }
    setState("listening");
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
          if (event.results[i].isFinal) latestFinal += ` ${chunk}`;
          else interim += chunk;
        }
        const combined = (latestFinal || interim).trim();
        if (combined) setUserTranscript(combined);
        if (latestFinal.trim()) void processFallbackQuery(latestFinal.trim());
      };
      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        setError("Microphone access denied or unavailable. Type your question below.");
      };
      rec.onend = () => {
        activeRecRef.current = null;
      };
      rec.start();
    } catch {
      setError("Could not start microphone listening. Type below.");
    }
  }, [processFallbackQuery, stopActiveRecognition]);

  // Connect to Gemini Live API WebSocket for real native-audio conversation!
  const startGeminiLiveSession = useCallback(
    async (mySessionId: number, initialQuery?: string): Promise<boolean> => {
      try {
        const sessionRes = await fetch("/api/maya/session", { method: "POST" });
        const session = await sessionRes.json();
        if (mySessionId !== sessionIdRef.current || !isOpenRef.current) return false;
        if (!session.configured || !session.wsUrl) return false;

        const ws = new WebSocket(session.wsUrl);
        wsRef.current = ws;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const playCtx = new AudioCtx({ sampleRate: 24000 });
        playCtxRef.current = playCtx;
        nextPlayTimeRef.current = playCtx.currentTime;

        const playPcmChunk = (base64Pcm: string) => {
          if (!playCtxRef.current) return;
          const samples = base64Pcm24kToFloat32(base64Pcm);
          const buf = playCtxRef.current.createBuffer(1, samples.length, 24000);
          buf.getChannelData(0).set(samples);

          let sq = 0;
          for (let i = 0; i < samples.length; i += 4) sq += samples[i] * samples[i];
          const rms = Math.sqrt(sq / Math.max(1, samples.length / 4));
          updateWaveformFromLevel(Math.min(1, rms * 3.8));

          const src = playCtxRef.current.createBufferSource();
          src.buffer = buf;
          src.connect(playCtxRef.current.destination);
          const startAt = Math.max(playCtxRef.current.currentTime + 0.015, nextPlayTimeRef.current);
          src.start(startAt);
          nextPlayTimeRef.current = startAt + buf.duration;
          activeSourcesRef.current.push(src);
          src.onended = () => {
            activeSourcesRef.current = activeSourcesRef.current.filter((x) => x !== src);
            if (activeSourcesRef.current.length === 0 && liveModeRef.current && stateRef.current === "speaking") {
              setState("listening");
            }
          };
          if (stateRef.current !== "speaking") setState("speaking");
        };

        const streamMic = async () => {
          if (!navigator.mediaDevices?.getUserMedia) return;
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          if (!liveModeRef.current || !wsRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          micStreamRef.current = stream;
          const micCtx = new AudioCtx();
          micCtxRef.current = micCtx;
          const source = micCtx.createMediaStreamSource(stream);
          const processor = micCtx.createScriptProcessor(1024, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            const input = e.inputBuffer.getChannelData(0);
            let sq = 0;
            for (let i = 0; i < input.length; i += 4) sq += input[i] * input[i];
            const rms = Math.sqrt(sq / Math.max(1, input.length / 4));
            if (stateRef.current === "listening") {
              updateWaveformFromLevel(Math.min(1, rms * 5.2));
            }
            const down = downsampleTo16k(input, micCtx.sampleRate);
            const pcmBase64 = floatToPcm16Base64(down);
            wsRef.current.send(
              JSON.stringify({
                realtimeInput: {
                  mediaChunks: [{ mimeType: "audio/pcm;rate=16000", data: pcmBase64 }],
                },
              })
            );
          };

          source.connect(processor);
          processor.connect(micCtx.destination);
        };

        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const failTimer = setTimeout(() => {
            if (!settled) {
              settled = true;
              stopLiveSocket();
              resolve(false);
            }
          }, 5500);

          ws.onopen = () => {
            ws.send(
              JSON.stringify({
                setup: {
                  model: session.model,
                  generationConfig: {
                    responseModalities: ["AUDIO"],
                    thinkingConfig: { thinkingBudget: 0 },
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: session.voiceName || "Aoede" },
                      },
                    },
                  },
                  realtimeInputConfig: {
                    automaticActivityDetection: {
                      endOfSpeechSensitivity: "END_SENSITIVITY_HIGH",
                      silenceDurationMs: 350,
                    },
                  },
                  inputAudioTranscription: {},
                  outputAudioTranscription: {},
                  systemInstruction: { parts: [{ text: session.systemInstruction }] },
                  tools: session.toolDeclarations,
                },
              })
            );
          };

          ws.onmessage = async (event) => {
            let textData = "";
            if (typeof event.data === "string") {
              textData = event.data;
            } else if (event.data instanceof Blob) {
              textData = await event.data.text();
            }
            if (!textData) return;

            let msg: Record<string, unknown>;
            try {
              msg = JSON.parse(textData);
            } catch {
              return;
            }

            if (mySessionId !== sessionIdRef.current || !isOpenRef.current) {
              ws.close();
              return;
            }

            if (msg.setupComplete) {
              clearTimeout(failTimer);
              liveModeRef.current = true;
              setLiveConnected(true);
              setState("listening");
              settled = true;
              resolve(true);
              void streamMic().catch(() => {
                if (mySessionId === sessionIdRef.current) {
                  setError("Microphone access denied. You can still type to Maya below.");
                }
              });
              if (initialQuery) {
                ws.send(
                  JSON.stringify({
                    clientContent: {
                      turns: [{ role: "user", parts: [{ text: initialQuery }] }],
                      turnComplete: true,
                    },
                  })
                );
              }
              return;
            }

            // Handle explicit tool call cancellations from Gemini Live when the user interrupts.
            const cancellation = msg.toolCallCancellation as { ids?: string[] } | undefined;
            if (cancellation?.ids?.length) {
              for (const id of cancellation.ids) cancelledToolIdsRef.current.add(id);
              return;
            }

            // Tool / function call from Gemini Live -> run against real Retail IQ backend!
            const toolCall = msg.toolCall as
              | { functionCalls?: Array<{ id: string; name: string; args?: Record<string, unknown> }> }
              | undefined;
            if (toolCall?.functionCalls?.length) {
              const myTurnGen = turnGenRef.current;
              setState("thinking");
              const responses = [];
              for (const fc of toolCall.functionCalls) {
                if (
                  mySessionId !== sessionIdRef.current ||
                  myTurnGen !== turnGenRef.current ||
                  cancelledToolIdsRef.current.has(fc.id)
                ) {
                  cancelledToolIdsRef.current.delete(fc.id);
                  continue;
                }
                if (fc.name === "closeAssistant") {
                  responses.push({
                    id: fc.id,
                    name: fc.name,
                    response: { result: { closed: true } },
                  });
                  ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
                  closeMaya(false);
                  return;
                }

                // Live website automation tool (executes inside the user's real Retail IQ tab!)
                if (BROWSER_TOOLS.has(fc.name)) {
                  const args = (fc.args || {}) as Record<string, unknown>;
                  const stepId = `step_${fc.id}_${Date.now()}`;
                  const label = describeBrowserStep(fc.name, args);
                  setTaskSteps((prev) => [...prev.slice(-3), { id: stepId, label, status: "running" }]);

                  // Smoothly dock Maya to the bottom corner on navigation/UI actions so the user sees the page live!
                  if (fc.name !== "inspectCurrentPage" && fc.name !== "getCurrentPageState") {
                    setIsDocked(true);
                  }

                  const adapter: PageRouterAdapter = routerRef.current || {
                    push: (href) => {
                      window.location.href = href;
                    },
                    back: () => window.history.back(),
                    forward: () => window.history.forward(),
                  };

                  const actionRes = await executeBrowserAction(fc.name, args, adapter);
                  if (mySessionId !== sessionIdRef.current || myTurnGen !== turnGenRef.current) {
                    return;
                  }
                  if (actionRes.needsApproval) {
                    setTaskSteps((prev) =>
                      prev.map((s) =>
                        s.id === stepId ? { ...s, status: "awaiting_approval", label: actionRes.approvalSummary || label } : s
                      )
                    );
                    setPendingApproval({
                      id: stepId,
                      toolName: fc.name,
                      args,
                      summary: actionRes.approvalSummary || label,
                      warning: actionRes.message,
                      toolCallId: fc.id,
                    });
                    responses.push({
                      id: fc.id,
                      name: fc.name,
                      response: { result: { status: "awaiting_user_confirmation", message: actionRes.message } },
                    });
                    continue;
                  }

                  setTaskSteps((prev) =>
                    prev.map((s) =>
                      s.id === stepId
                        ? { ...s, status: actionRes.ok ? "done" : "error", detail: actionRes.message }
                        : s
                    )
                  );
                  responses.push({
                    id: fc.id,
                    name: fc.name,
                    response: { result: actionRes },
                  });
                  continue;
                }

                try {
                  const tr = await fetch("/api/maya/tool", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name: fc.name, args: fc.args || {} }),
                  });
                  const tj = await tr.json();
                  if (mySessionId !== sessionIdRef.current || myTurnGen !== turnGenRef.current) {
                    return;
                  }
                  if (tj.display) {
                    setLastResponse({
                      intent: fc.name,
                      closing: false,
                      title: tj.display.title || "Store Insights",
                      reply: "",
                      highlights: tj.display.highlights || [],
                      items: tj.display.items || [],
                      aiEnhanced: true,
                    });
                  }
                  responses.push({
                    id: fc.id,
                    name: fc.name,
                    response: { result: tj.result || {} },
                  });
                } catch {
                  responses.push({
                    id: fc.id,
                    name: fc.name,
                    response: { error: "Failed to fetch live store data" },
                  });
                }
              }
              if (
                responses.length > 0 &&
                mySessionId === sessionIdRef.current &&
                myTurnGen === turnGenRef.current &&
                ws.readyState === WebSocket.OPEN
              ) {
                ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
              }
              return;
            }

            const serverContent = msg.serverContent as
              | {
                  interrupted?: boolean;
                  turnComplete?: boolean;
                  inputTranscription?: { text?: string };
                  outputTranscription?: { text?: string };
                  modelTurn?: {
                    parts?: Array<{
                      text?: string;
                      thought?: boolean;
                      inlineData?: { data?: string; mimeType?: string };
                    }>;
                  };
                }
              | undefined;

            if (serverContent?.interrupted) {
              // Invalidate any in-flight tool responses from the interrupted turn so they never replay.
              turnGenRef.current += 1;
              turnTranscriptRef.current = "";
              stopPlaybackQueue();
              setState("listening");
              return;
            }

            if (serverContent?.turnComplete) {
              turnTranscriptRef.current = "";
            }

            // Only update user transcript for the current turn (never internal thoughts).
            if (serverContent?.inputTranscription?.text) {
              const heard = serverContent.inputTranscription.text;
              const nextTurn = `${turnTranscriptRef.current}${heard}`.replace(/^\s+/, "");
              turnTranscriptRef.current = nextTurn;
              // Allow only Latin/English characters + punctuation + ₹ (blocks Devanagari, Malayalam, Tamil, etc.).
              if (/^[\u0000-\u024F\u2000-\u206F\u20B9\s]*$/.test(nextTurn)) {
                setUserTranscript(nextTurn);
              }

              // Strip punctuation so "Bye, Maya!" or "Okay, bye!" always matches cleanly.
              const normalized = nextTurn
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, " ")
                .replace(/\s+/g, " ")
                .trim();
              const isHardStop =
                /\b(stop it|stop maya|stop listening|stop talking|close maya|shut down|dismiss|quiet|bye|good bye|goodbye|by maya|buy maya|bye mya|bye maiya|sleep|go to sleep|maya sleep|sleep maya|good night|goodnight|take a break)\b/.test(
                  normalized
                );
              const isThankYou =
                /\b(thank you|thanks|ok maya thank|okay maya thank|see you)\b/.test(
                  normalized
                );

              if (isHardStop) {
                turnTranscriptRef.current = "";
                closeMaya(false);
                return;
              }
              if (isThankYou) {
                turnTranscriptRef.current = "";
                if (closeDelayTimerRef.current) clearTimeout(closeDelayTimerRef.current);
                closeDelayTimerRef.current = setTimeout(() => {
                  if (mySessionId === sessionIdRef.current && isOpenRef.current) {
                    closeMaya(false);
                  }
                }, 380);
                return;
              }
            }

            // Do not display Maya's spoken text transcript on screen;
            // only structured items/highlights from tool calls are shown.
            const parts = serverContent?.modelTurn?.parts || [];
            for (const part of parts) {
              if (part.thought) continue;
              if (part.inlineData?.data && part.inlineData.mimeType?.includes("audio")) {
                playPcmChunk(part.inlineData.data);
              }
            }
          };

          ws.onerror = () => {
            clearTimeout(failTimer);
            if (!settled) {
              settled = true;
              stopLiveSocket();
              resolve(false);
            }
          };

          ws.onclose = () => {
            clearTimeout(failTimer);
            if (!settled) {
              settled = true;
              stopLiveSocket();
              resolve(false);
              return;
            }
            liveModeRef.current = false;
            setLiveConnected(false);
            stopAudioMeter();
            // If Gemini Live timed out / disconnected on the server while open,
            // close Maya cleanly so the wake-word listener re-arms immediately.
            if (mySessionId === sessionIdRef.current && isOpenRef.current && stateRef.current !== "closing") {
              closeMaya(false);
            }
          };
        });
      } catch {
        stopLiveSocket();
        return false;
      }
    },
    [closeMaya, stopAudioMeter, stopLiveSocket, stopPlaybackQueue, updateWaveformFromLevel]
  );

  const sendTextQuery = useCallback(
    async (queryText: string) => {
      const cleaned = queryText.trim();
      if (!cleaned) return;
      setUserTranscript(cleaned);

    if (/\b(thank\s*you|thanks|bye|goodbye|stop\s*it|stop|close\s*maya)\b/i.test(cleaned) && cleaned.split(/\s+/).length <= 5) {
        closeMaya(true);
        return;
      }

      if (liveModeRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        setState("thinking");
        wsRef.current.send(
          JSON.stringify({
            clientContent: {
              turns: [{ role: "user", parts: [{ text: cleaned }] }],
              turnComplete: true,
            },
          })
        );
        return;
      }

      await processFallbackQuery(cleaned);
    },
    [closeMaya, processFallbackQuery]
  );

  const startListening = useCallback(() => {
    if (liveModeRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      stopPlaybackQueue();
      setState("listening");
      return;
    }
    startFallbackListening();
  }, [startFallbackListening, stopPlaybackQueue]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const openMaya = useCallback(
    (initialQuery?: string) => {
      if (isOpenRef.current && stateRef.current !== "closing") return;
      const mySessionId = ++sessionIdRef.current;
      isOpenRef.current = true;
      turnTranscriptRef.current = "";
      if (closingTimerRef.current) clearTimeout(closingTimerRef.current);
      if (activateTimerRef.current) clearTimeout(activateTimerRef.current);
      if (closeDelayTimerRef.current) clearTimeout(closeDelayTimerRef.current);
      stopWakeRecognition();
      setError("");
      setLastResponse(null);
      setTaskSteps([]);
      setPendingApproval(null);
      setIsDocked(false);
      setIsOpen(true);
      setState("activating");
      setUserTranscript(initialQuery || "");

      // Brief settle so SpeechRecognition releases the mic before Gemini Live opens it.
      activateTimerRef.current = setTimeout(async () => {
        if (mySessionId !== sessionIdRef.current || !isOpenRef.current) return;
        const connected = await startGeminiLiveSession(mySessionId, initialQuery);
        if (mySessionId !== sessionIdRef.current || !isOpenRef.current) return;
        if (!connected) {
          if (initialQuery) {
            void processFallbackQuery(initialQuery);
          } else {
            startFallbackListening();
          }
        }
      }, 150);
    },
    [processFallbackQuery, startFallbackListening, startGeminiLiveSession, stopWakeRecognition]
  );

  const interruptSpeaking = useCallback(() => {
    stopPlaybackQueue();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (liveModeRef.current) {
      setState("listening");
    } else {
      startFallbackListening();
    }
  }, [startFallbackListening, stopPlaybackQueue]);

  // "Hey Maya" wake-word listener with proactive 60s recycle & tab-focus recovery
  // so Chrome's silent ~5-minute SpeechRecognition timeout never kills Maya.
  useEffect(() => {
    if (!wakeWordEnabled || !wakeArmed || isOpen || !voiceSupported) {
      stopWakeRecognition();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let recycleTimer: ReturnType<typeof setInterval> | null = null;
    let permissionBlocked = false;

    const clearRestart = () => {
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
    };

    const scheduleRestart = (delayMs: number) => {
      if (cancelled || permissionBlocked || isOpenRef.current || !wakeEnabledRef.current) return;
      clearRestart();
      restartTimer = setTimeout(startWake, delayMs);
    };

    const startWake = () => {
      if (cancelled || permissionBlocked || isOpenRef.current || !wakeEnabledRef.current) return;
      // Cleanly dispose any previous instance before starting a fresh one.
      stopWakeRecognition();
      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-IN";
        wakeRecRef.current = rec;

        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript
              .toLowerCase()
              .replace(/[^a-z0-9\s]/g, " ")
              .replace(/\s+/g, " ")
              .trim();
            if (/\b(?:hey|hi|hello|ok|okay|a)\s+(?:maya|mya|miah|maiya)\b|\b(?:maya|maiya)\b/.test(text)) {
              const now = Date.now();
              if (now - lastWakeAtRef.current < 1500) return;
              lastWakeAtRef.current = now;
              const afterWake = text.split(/(?:maya|mya|miah|maiya)/i)[1]?.trim();
              stopWakeRecognition();
              openMaya(afterWake && afterWake.length > 4 ? afterWake : undefined);
              return;
            }
          }
        };

        rec.onerror = (ev) => {
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            permissionBlocked = true;
            return;
          }
          scheduleRestart(600);
        };

        rec.onend = () => {
          wakeRecRef.current = null;
          scheduleRestart(400);
        };

        rec.start();
      } catch {
        scheduleRestart(700);
      }
    };

    // Wait briefly after closing Maya so the previous audio stream fully releases the mic.
    restartTimer = setTimeout(startWake, 450);

    // Proactively recycle SpeechRecognition every 55s to prevent Chrome's silent ~5-min stall.
    recycleTimer = setInterval(() => {
      if (cancelled || permissionBlocked || isOpenRef.current || !wakeEnabledRef.current) return;
      stopWakeRecognition();
      scheduleRestart(250);
    }, 55_000);

    // Re-verify immediately when returning to this browser tab or window.
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible" && !isOpenRef.current && wakeEnabledRef.current) {
        stopWakeRecognition();
        scheduleRestart(300);
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      cancelled = true;
      clearRestart();
      if (recycleTimer) clearInterval(recycleTimer);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      stopWakeRecognition();
    };
  }, [wakeWordEnabled, wakeArmed, isOpen, voiceSupported, openMaya, stopWakeRecognition]);

  useEffect(() => {
    return () => {
      stopActiveRecognition();
      stopWakeRecognition();
      stopAudioMeter();
      stopLiveSocket();
      if (activateTimerRef.current) clearTimeout(activateTimerRef.current);
      if (closingTimerRef.current) clearTimeout(closingTimerRef.current);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopActiveRecognition, stopAudioMeter, stopLiveSocket, stopWakeRecognition]);

  const approvePendingAction = useCallback(async () => {
    if (!pendingApproval) return;
    const current = pendingApproval;
    setPendingApproval(null);
    setTaskSteps((prev) =>
      prev.map((s) => (s.id === current.id ? { ...s, status: "running" } : s))
    );
    const adapter: PageRouterAdapter = routerRef.current || {
      push: (href) => {
        window.location.href = href;
      },
      back: () => window.history.back(),
      forward: () => window.history.forward(),
    };
    const res = await executeBrowserAction(current.toolName, current.args, adapter, {
      confirmed: true,
    });
    setTaskSteps((prev) =>
      prev.map((s) =>
        s.id === current.id ? { ...s, status: res.ok ? "done" : "error", detail: res.message } : s
      )
    );
    if (liveModeRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          clientContent: {
            turns: [
              {
                role: "user",
                parts: [{ text: `Approved and executed: ${current.summary}. Result: ${res.message}` }],
              },
            ],
            turnComplete: true,
          },
        })
      );
    }
  }, [pendingApproval]);

  const cancelPendingAction = useCallback(() => {
    if (!pendingApproval) return;
    const current = pendingApproval;
    setPendingApproval(null);
    setTaskSteps((prev) =>
      prev.map((s) =>
        s.id === current.id ? { ...s, status: "error", detail: "Cancelled by user" } : s
      )
    );
  }, [pendingApproval]);

  return {
    state,
    isOpen,
    isDocked,
    setIsDocked,
    voiceSupported,
    liveConnected,
    wakeWordEnabled,
    setWakeWordEnabled,
    userTranscript,
    lastResponse,
    taskSteps,
    pendingApproval,
    approvePendingAction,
    cancelPendingAction,
    error,
    audioLevel,
    bars,
    openMaya,
    closeMaya,
    startListening,
    interruptSpeaking,
    sendTextQuery,
  };
}
