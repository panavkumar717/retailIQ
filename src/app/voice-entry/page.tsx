"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Calendar,
  X,
  Loader2,
  Plus,
  Trash2,
  Globe,
} from "lucide-react";
import { validateMfdAndExpiry } from "@/lib/retail-logic";

const LANGUAGES = [
  { code: "auto", label: "Auto-Detect Language (Any)" },
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "Hindi (हिन्दी)" },
  { code: "kn-IN", label: "Kannada (ಕನ್ನಡ)" },
  { code: "ta-IN", label: "Tamil (தமிழ்)" },
  { code: "te-IN", label: "Telugu (తెలుగు)" },
  { code: "mr-IN", label: "Marathi (मराठी)" },
];

const CATEGORIES = [
  "Biscuits & Snacks",
  "Dairy & Bakery",
  "Staples",
  "Beverages",
  "Personal Care",
  "Household",
  "Medicines",
  "Other",
];

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceSlip {
  id: string;
  name: string;
  brand: string;
  category: string;
  quantity: string;
  unit: string;
  purchasePrice: string;
  sellingPrice: string;
  mrp: string;
  manufacturingDate: string;
  expiryDate: string;
  status: "draft" | "saving" | "saved" | "error";
  errorMessage?: string;
  savedMessage?: string;
}

function createEmptySlip(): VoiceSlip {
  return {
    id: `slip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    brand: "",
    category: "Biscuits & Snacks",
    quantity: "",
    unit: "packets",
    purchasePrice: "",
    sellingPrice: "",
    mrp: "",
    manufacturingDate: "",
    expiryDate: "",
    status: "draft",
  };
}

function mapExtractedToSlip(ext: Record<string, unknown>): VoiceSlip {
  const extCategory = typeof ext.category === "string" ? ext.category : "";
  const manufacturingDate =
    typeof ext.manufacturingDate === "string" ? ext.manufacturingDate : "";
  const rawExpiryDate =
    typeof ext.expiryDate === "string" ? ext.expiryDate : "";
  const serverDateError =
    typeof ext.dateError === "string" ? ext.dateError : "";
  const localDateError = validateMfdAndExpiry(manufacturingDate, rawExpiryDate);
  const dateError = serverDateError || localDateError;
  const expiryDate =
    manufacturingDate && rawExpiryDate && rawExpiryDate < manufacturingDate
      ? ""
      : rawExpiryDate;

  return {
    id: `slip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: typeof ext.productName === "string" ? ext.productName : "",
    brand: typeof ext.brand === "string" ? ext.brand : "",
    category: CATEGORIES.includes(extCategory) ? extCategory : "Other",
    quantity:
      ext.quantity !== null && ext.quantity !== undefined
        ? String(ext.quantity)
        : "",
    unit: typeof ext.unit === "string" && ext.unit ? ext.unit : "packets",
    purchasePrice:
      ext.purchasePrice !== null && ext.purchasePrice !== undefined
        ? String(ext.purchasePrice)
        : "",
    sellingPrice:
      ext.sellingPrice !== null && ext.sellingPrice !== undefined
        ? String(ext.sellingPrice)
        : "",
    mrp: ext.mrp !== null && ext.mrp !== undefined ? String(ext.mrp) : "",
    manufacturingDate,
    expiryDate,
    status: dateError ? "error" : "draft",
    errorMessage: dateError || undefined,
  };
}

function validateSlip(slip: VoiceSlip): string | null {
  if (!slip.name.trim()) {
    return "Item name is required.";
  }
  const qty = Number(slip.quantity);
  if (!slip.quantity || !Number.isFinite(qty) || qty < 1 || !Number.isInteger(qty)) {
    return "Quantity must be a whole number of at least 1.";
  }
  const mrpVal = Number(slip.mrp || 0);
  const sellVal = Number(slip.sellingPrice || 0);
  if (mrpVal > 0 && sellVal > mrpVal) {
    return "Selling price cannot be greater than MRP.";
  }
  const dateError = validateMfdAndExpiry(
    slip.manufacturingDate,
    slip.expiryDate
  );
  if (dateError) {
    return dateError;
  }
  return null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Failed to read audio recording."));
    reader.readAsDataURL(blob);
  });
}

export default function VoiceEntryPage() {
  const [language, setLanguage] = useState("auto");
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [recordingMode, setRecordingMode] = useState<"speech" | "audio" | null>(
    null
  );
  const [transcript, setTranscript] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [slips, setSlips] = useState<VoiceSlip[]>(() => [createEmptySlip()]);
  const [activeSlipIndex, setActiveSlipIndex] = useState(0);
  const [notice, setNotice] = useState<{
    type: "info" | "error" | "success";
    text: string;
  } | null>(null);
  const [missingDatesModal, setMissingDatesModal] = useState<{
    slipId: string;
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const lastSentBlobSizeRef = useRef<number>(0);
  const hasSpeechSinceLastSendRef = useRef<boolean>(false);
  const lastSpeechTimeRef = useRef<number>(0);
  const audioProcessingRef = useRef<boolean>(false);

  const finalTranscriptRef = useRef<string>("");
  const latestTranscriptRef = useRef<string>("");
  const lastExtractedTextRef = useRef<string>("");
  const extractTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const extractAbortRef = useRef<AbortController | null>(null);
  const extractSeqRef = useRef(0);

  const stopVad = useCallback(() => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  const applyExtractedData = useCallback(
    (json: {
      transcript?: string;
      detectedLanguage?: string | null;
      items?: Array<Record<string, unknown>>;
      extracted?: Record<string, unknown>;
      usedGemini?: boolean;
      message?: string;
    }) => {
      if (json.transcript && json.transcript.trim()) {
        const nextText = json.transcript.trim();
        setTranscript(nextText);
        finalTranscriptRef.current = `${nextText} `;
        latestTranscriptRef.current = nextText;
        lastExtractedTextRef.current = nextText;
      }

      if (json.detectedLanguage) {
        setDetectedLanguage(json.detectedLanguage);
      }

      const rawItems =
        Array.isArray(json.items) && json.items.length > 0
          ? json.items
          : json.extracted
          ? [json.extracted]
          : [];

      const nextSlips =
        rawItems.length > 0
          ? rawItems.map((item) => mapExtractedToSlip(item))
          : [createEmptySlip()];

      setSlips(nextSlips);
      setActiveSlipIndex(0);

      const langLabel = json.detectedLanguage
        ? ` (${json.detectedLanguage})`
        : "";
      const slipLabel =
        nextSlips.length > 1
          ? `${nextSlips.length} items detected — verify Slip 1 of ${nextSlips.length} first`
          : "details filled";

      setNotice({
        type: json.usedGemini === false ? "info" : "success",
        text:
          json.message ||
          `Gemini detected voice input${langLabel} — ${slipLabel} in Step 2. Verify and save.`,
      });
    },
    []
  );

  const runExtraction = useCallback(
    async (textToParse: string, options?: { force?: boolean }) => {
      const cleaned = textToParse.trim();
      if (!cleaned) return;
      if (!options?.force && cleaned === lastExtractedTextRef.current) return;

      extractAbortRef.current?.abort();
      const controller = new AbortController();
      extractAbortRef.current = controller;
      const seq = ++extractSeqRef.current;

      setParsing(true);
      try {
        const res = await fetch("/api/voice/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ transcript: cleaned, language }),
        });
        const json = await res.json();

        if (seq !== extractSeqRef.current) return;

        if (!res.ok) {
          setNotice({
            type: "error",
            text: json.error || "Could not extract product details.",
          });
          return;
        }

        lastExtractedTextRef.current = cleaned;
        applyExtractedData(json);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (seq === extractSeqRef.current) {
          setNotice({
            type: "error",
            text: "Failed to connect to voice extraction service.",
          });
        }
      } finally {
        if (seq === extractSeqRef.current) {
          setParsing(false);
        }
      }
    },
    [applyExtractedData, language]
  );

  const runAudioExtraction = useCallback(
    async (audioBlob: Blob) => {
      if (audioBlob.size === 0) return;

      extractAbortRef.current?.abort();
      const controller = new AbortController();
      extractAbortRef.current = controller;
      const seq = ++extractSeqRef.current;

      audioProcessingRef.current = true;
      setParsing(true);
      setNotice({
        type: "info",
        text: "Detecting language and extracting slips with Gemini...",
      });

      try {
        const audioBase64 = await blobToBase64(audioBlob);
        const res = await fetch("/api/voice/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64,
            mimeType: audioBlob.type || "audio/webm",
            language,
          }),
        });
        const json = await res.json();

        if (seq !== extractSeqRef.current) return;

        if (!res.ok) {
          setNotice({
            type: "error",
            text: json.error || "Gemini could not extract product details from audio.",
          });
          return;
        }

        lastSentBlobSizeRef.current = audioBlob.size;
        applyExtractedData(json);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (seq === extractSeqRef.current) {
          setNotice({
            type: "error",
            text: "Failed to process voice audio with Gemini.",
          });
        }
      } finally {
        audioProcessingRef.current = false;
        if (seq === extractSeqRef.current) {
          setParsing(false);
        }
      }
    },
    [applyExtractedData, language]
  );

  const scheduleExtraction = useCallback(
    (textToParse: string, delayMs: number) => {
      if (extractTimerRef.current) {
        clearTimeout(extractTimerRef.current);
      }
      const cleaned = textToParse.trim();
      if (!cleaned || cleaned === lastExtractedTextRef.current) return;
      extractTimerRef.current = setTimeout(() => {
        void runExtraction(cleaned);
      }, delayMs);
    },
    [runExtraction]
  );

  const startAudioRecording = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setNotice({
        type: "error",
        text: "Microphone recording is not supported in this browser. You can type or paste your spoken text below.",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      lastSentBlobSizeRef.current = 0;
      hasSpeechSinceLastSendRef.current = false;
      lastSpeechTimeRef.current = Date.now();

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        stopVad();
        setListening(false);
        setRecordingMode(null);
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const mimeType = recorder.mimeType || "audio/webm";
        const finalBlob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];
        if (
          finalBlob.size > 0 &&
          finalBlob.size !== lastSentBlobSizeRef.current
        ) {
          void runAudioExtraction(finalBlob);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(400);
      setRecordingMode("audio");
      setListening(true);
      setNotice({
        type: "info",
        text: "Listening in any language... Pause briefly or tap stop to auto-fill slips.",
      });

      // Voice Activity Detection: auto-extract via Gemini on short pause after speech
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.fftSize);

          vadIntervalRef.current = setInterval(() => {
            analyser.getByteTimeDomainData(samples);
            let sumSq = 0;
            for (let i = 0; i < samples.length; i++) {
              const norm = (samples[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / samples.length);
            const now = Date.now();

            if (rms > 0.018) {
              hasSpeechSinceLastSendRef.current = true;
              lastSpeechTimeRef.current = now;
            } else if (
              hasSpeechSinceLastSendRef.current &&
              !audioProcessingRef.current &&
              now - lastSpeechTimeRef.current >= 1200 &&
              audioChunksRef.current.length > 0
            ) {
              const mimeType = recorder.mimeType || "audio/webm";
              const snapshot = new Blob(audioChunksRef.current, {
                type: mimeType,
              });
              if (snapshot.size > lastSentBlobSizeRef.current + 1024) {
                hasSpeechSinceLastSendRef.current = false;
                void runAudioExtraction(snapshot);
              }
            }
          }, 150);
        }
      } catch {
        // VAD is optional; stopping the mic always processes the full recording
      }
    } catch {
      stopVad();
      setListening(false);
      setRecordingMode(null);
      setNotice({
        type: "error",
        text: "Could not access microphone. Please allow microphone permission.",
      });
    }
  }, [runAudioExtraction, stopVad]);

  const startListening = () => {
    setNotice(null);

    if (language === "auto") {
      void startAudioRecording();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      void startAudioRecording();
      return;
    }

    finalTranscriptRef.current = transcript ? `${transcript.trim()} ` : "";
    latestTranscriptRef.current = transcript;

    const rec = new SpeechRec();
    rec.lang = language;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let interim = "";
      let hasNewFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscriptRef.current += piece + " ";
          hasNewFinal = true;
        } else {
          interim += piece;
        }
      }
      const fullText = (finalTranscriptRef.current + interim).trim();
      latestTranscriptRef.current = fullText;
      setTranscript(fullText);

      scheduleExtraction(fullText, hasNewFinal ? 350 : 900);
    };

    rec.onerror = (event) => {
      setListening(false);
      setRecordingMode(null);
      if (
        event.error === "network" ||
        event.error === "service-not-allowed" ||
        event.error === "language-not-supported"
      ) {
        void startAudioRecording();
        return;
      }
      if (event.error !== "aborted") {
        setNotice({
          type: "error",
          text: `Microphone error: ${event.error}.`,
        });
      }
    };

    rec.onend = () => {
      setListening(false);
      setRecordingMode(null);
      if (extractTimerRef.current) {
        clearTimeout(extractTimerRef.current);
        extractTimerRef.current = null;
      }
      if (latestTranscriptRef.current.trim()) {
        void runExtraction(latestTranscriptRef.current);
      }
    };

    recognitionRef.current = rec;
    rec.start();
    setRecordingMode("speech");
    setListening(true);
  };

  const stopListening = () => {
    if (recordingMode === "audio") {
      stopVad();
      mediaRecorderRef.current?.stop();
    } else {
      recognitionRef.current?.stop();
    }
    setListening(false);
  };

  useEffect(() => {
    return () => {
      if (extractTimerRef.current) {
        clearTimeout(extractTimerRef.current);
      }
      extractAbortRef.current?.abort();
      recognitionRef.current?.stop();
      stopVad();
      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopVad]);

  const updateSlip = (
    slipId: string,
    patch: Partial<
      Pick<
        VoiceSlip,
        | "name"
        | "brand"
        | "category"
        | "quantity"
        | "unit"
        | "purchasePrice"
        | "sellingPrice"
        | "mrp"
        | "manufacturingDate"
        | "expiryDate"
      >
    >
  ) => {
    setSlips((prev) =>
      prev.map((slip) => {
        if (slip.id !== slipId) return slip;
        const next: VoiceSlip = {
          ...slip,
          ...patch,
          status: slip.status === "saved" ? "saved" : "draft",
          errorMessage: undefined,
        };
        const dateErr = validateMfdAndExpiry(
          next.manufacturingDate,
          next.expiryDate
        );
        if (dateErr) {
          next.status = "error";
          next.errorMessage = dateErr;
        }
        return next;
      })
    );
  };

  const removeSlip = (slipId: string) => {
    setSlips((prev) => {
      const idx = prev.findIndex((s) => s.id === slipId);
      const filtered = prev.filter((s) => s.id !== slipId);
      const nextList = filtered.length > 0 ? filtered : [createEmptySlip()];
      setActiveSlipIndex((cur) => {
        if (idx !== -1 && cur >= nextList.length) {
          return Math.max(0, nextList.length - 1);
        }
        return cur;
      });
      return nextList;
    });
  };

  const activeSlip = slips[activeSlipIndex] ?? slips[0];
  const unsavedSlips = slips.filter((s) => s.status !== "saved");
  const savedSlipsCount = slips.length - unsavedSlips.length;

  const saveActiveSlip = async (targetSlipId?: string) => {
    const slip =
      slips.find((s) => s.id === (targetSlipId || activeSlip?.id)) ??
      activeSlip;
    if (!slip || slip.status === "saved") return;

    const validationErr = validateSlip(slip);
    if (validationErr) {
      setSlips((prev) =>
        prev.map((s) =>
          s.id === slip.id
            ? { ...s, status: "error", errorMessage: validationErr }
            : s
        )
      );
      setNotice({
        type: "error",
        text: validationErr,
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    setMissingDatesModal(null);

    setSlips((prev) =>
      prev.map((s) =>
        s.id === slip.id
          ? { ...s, status: "saving", errorMessage: undefined }
          : s
      )
    );

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: slip.name,
          brand: slip.brand,
          category: slip.category,
          unit: slip.unit || "packets",
          quantity: Number(slip.quantity),
          purchasePrice: Number(slip.purchasePrice || 0),
          sellingPrice: Number(slip.sellingPrice || 0),
          mrp: Number(slip.mrp || slip.sellingPrice || 0),
          manufacturingDate: slip.manufacturingDate,
          expiryDate: slip.expiryDate,
          source: "IN_VOICE",
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setSlips((prev) =>
          prev.map((s) =>
            s.id === slip.id
              ? {
                  ...s,
                  status: "error",
                  errorMessage: json.error || "Failed to save product",
                }
              : s
          )
        );
        setNotice({
          type: "error",
          text: json.error || "Failed to save product",
        });
        return;
      }

      const savedLabel = `${json.product.name} (${json.batch.quantity} ${json.product.unit})`;
      const updatedSlips = slips.map((s) =>
        s.id === slip.id
          ? {
              ...s,
              status: "saved" as const,
              savedMessage: savedLabel,
              errorMessage: undefined,
            }
          : s
      );

      // Find next unsaved slip after current position, or first unsaved slip
      let nextIdx = updatedSlips.findIndex(
        (s, i) => i > activeSlipIndex && s.status !== "saved"
      );
      if (nextIdx === -1) {
        nextIdx = updatedSlips.findIndex((s) => s.status !== "saved");
      }

      if (nextIdx !== -1) {
        setSlips(updatedSlips);
        setActiveSlipIndex(nextIdx);
        const nextSlip = updatedSlips[nextIdx];
        setNotice({
          type: "success",
          text: `Saved ${savedLabel}. Now verify Slip ${nextIdx + 1} of ${updatedSlips.length}${nextSlip.name ? `: "${nextSlip.name}"` : ""}.`,
        });
      } else {
        const allSavedLabels = updatedSlips
          .map((s) => s.savedMessage || s.name)
          .filter(Boolean);
        setNotice({
          type: "success",
          text: `Saved ${allSavedLabels.length} item${allSavedLabels.length > 1 ? "s" : ""} to inventory: ${allSavedLabels.join(", ")}.`,
        });
        setTranscript("");
        setDetectedLanguage(null);
        finalTranscriptRef.current = "";
        latestTranscriptRef.current = "";
        lastExtractedTextRef.current = "";
        setSlips([createEmptySlip()]);
        setActiveSlipIndex(0);
      }
    } catch {
      setSlips((prev) =>
        prev.map((s) =>
          s.id === slip.id
            ? {
                ...s,
                status: "error",
                errorMessage: "Network error while saving.",
              }
            : s
        )
      );
      setNotice({ type: "error", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlip || activeSlip.status === "saved") return;

    const validationErr = validateSlip(activeSlip);
    if (validationErr) {
      setSlips((prev) =>
        prev.map((s) =>
          s.id === activeSlip.id
            ? { ...s, status: "error", errorMessage: validationErr }
            : s
        )
      );
      setNotice({
        type: "error",
        text: validationErr,
      });
      return;
    }

    if (!activeSlip.manufacturingDate || !activeSlip.expiryDate) {
      setMissingDatesModal({ slipId: activeSlip.id });
      return;
    }

    await saveActiveSlip(activeSlip.id);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary">
          Voice Stock Entry
        </h1>
        <p className="text-sm text-ink-secondary">
          Speak one or multiple items in any language (for example: &ldquo;Add 5 packets of Good Day biscuits at 10 rupees and 2 litres Amul milk at 64 rupees&rdquo;). Gemini detects the language and generates verification slips automatically.
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            notice.type === "error"
              ? "bg-status-danger-bg border-status-danger/25 text-status-danger"
              : notice.type === "success"
              ? "bg-status-success-bg border-status-success/25 text-status-success"
              : "bg-status-warning-bg border-status-warning/25 text-status-warning"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left: Microphone Capture */}
        <div className="retail-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-ink-primary">
                1. Record Speech
              </h2>
              {detectedLanguage && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-accent-olive/10 text-accent-olive border border-accent-olive/20">
                  <Globe className="w-3 h-3" />
                  Detected: {detectedLanguage}
                </span>
              )}
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="retail-input sm:w-56"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-6 rounded-xl bg-bg-main border border-border-warm flex flex-col items-center justify-center text-center space-y-3">
            <button
              type="button"
              onClick={listening ? stopListening : startListening}
              className={`w-16 h-16 rounded-full flex items-center justify-center transition-colors ${
                listening
                  ? "bg-status-danger text-white"
                  : "bg-accent-olive text-white hover:bg-accent-olive-hover"
              }`}
              aria-label={listening ? "Stop recording" : "Start recording"}
            >
              {listening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
            </button>
            <p className="text-xs font-medium text-ink-secondary">
              {listening
                ? recordingMode === "audio"
                  ? "Listening in any language... Pause briefly or tap stop to detect language & generate slips."
                  : "Listening... Gemini auto-fills slips as you speak."
                : "Tap the microphone and speak clearly in any language."}
            </p>
          </div>

          <div>
            <label className="retail-label">Spoken Text (Editable)</label>
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => {
                const value = e.target.value;
                setTranscript(value);
                finalTranscriptRef.current = value ? `${value.trim()} ` : "";
                latestTranscriptRef.current = value;
                if (value.trim()) {
                  scheduleExtraction(value, 700);
                } else {
                  if (extractTimerRef.current) {
                    clearTimeout(extractTimerRef.current);
                    extractTimerRef.current = null;
                  }
                  lastExtractedTextRef.current = "";
                }
              }}
              placeholder="Your spoken words (in any language) will appear here..."
              className="retail-input"
            />
          </div>

          <button
            type="button"
            onClick={() => runExtraction(transcript, { force: true })}
            disabled={parsing || !transcript.trim()}
            className="retail-btn-primary w-full"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {parsing ? "Extracting with Gemini..." : "Extract Slips into Form"}
            </span>
          </button>
        </div>

        {/* Right: Verify & Save Slips One by One */}
        <div className="retail-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-ink-primary">
                2. Verify &amp; Save to Inventory
              </h2>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-bg-secondary text-ink-secondary border border-border-warm">
                {slips.length > 1
                  ? `Slip ${activeSlipIndex + 1} of ${slips.length}`
                  : "1 Slip"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {parsing && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-olive">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Auto-filling...
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  const newSlip = createEmptySlip();
                  setSlips((prev) => [...prev, newSlip]);
                  if (activeSlip?.status === "saved") {
                    setActiveSlipIndex(slips.length);
                  }
                }}
                className="retail-btn-secondary text-xs py-1.5 px-2.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Slip</span>
              </button>
            </div>
          </div>

          {slips.length > 1 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                <span>
                  Verify and save one slip at a time ({savedSlipsCount} of{" "}
                  {slips.length} saved)
                </span>
                <span>Next item appears automatically after saving</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {slips.map((s, idx) => {
                  const isCurrent = idx === activeSlipIndex;
                  const isDone = s.status === "saved";
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveSlipIndex(idx)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors inline-flex items-center gap-1 ${
                        isCurrent
                          ? "bg-accent-olive text-white border-accent-olive"
                          : isDone
                          ? "bg-status-success-bg text-status-success border-status-success/30"
                          : "bg-bg-main text-ink-secondary border-border-warm hover:border-border-strong"
                      }`}
                    >
                      {isDone && <CheckCircle2 className="w-3 h-3" />}
                      <span>
                        {idx + 1}. {s.name.trim() || "Item"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeSlip && (() => {
            const slip = activeSlip;
            const dateError = validateMfdAndExpiry(
              slip.manufacturingDate,
              slip.expiryDate
            );
            const isSaved = slip.status === "saved";
            const isSaving = slip.status === "saving";
            const remainingAfterCurrent = slips.filter(
              (s, i) => i !== activeSlipIndex && s.status !== "saved"
            ).length;

            return (
              <form onSubmit={handleSaveActive} className="space-y-4">
                <div
                  className={`rounded-xl border p-4 space-y-3.5 transition-colors ${
                    isSaved
                      ? "bg-status-success-bg/40 border-status-success/30"
                      : slip.status === "error" || dateError
                      ? "bg-status-danger-bg/20 border-status-danger/40"
                      : "bg-bg-main/60 border-border-warm"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                        Slip #{activeSlipIndex + 1}
                      </span>
                      {slip.name.trim() && (
                        <span className="text-xs font-medium text-ink-primary truncate">
                          — {slip.name}
                        </span>
                      )}
                      {isSaved && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-status-success">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Saved
                        </span>
                      )}
                    </div>
                    {slips.length > 1 && !isSaved && (
                      <button
                        type="button"
                        onClick={() => removeSlip(slip.id)}
                        disabled={saving || isSaving}
                        className="p-1.5 rounded-lg text-ink-secondary hover:text-status-danger hover:bg-status-danger-bg/40 inline-flex items-center gap-1 text-[11px]"
                        aria-label={`Remove slip ${activeSlipIndex + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  {(slip.errorMessage || dateError) && (
                    <div className="p-2.5 rounded-lg bg-status-danger-bg border border-status-danger/25 text-status-danger text-xs flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{dateError || slip.errorMessage}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="retail-label">Item Name *</label>
                      <input
                        required
                        disabled={isSaved}
                        value={slip.name}
                        onChange={(e) =>
                          updateSlip(slip.id, { name: e.target.value })
                        }
                        placeholder="Product / item name"
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Quantity *</label>
                      <input
                        required
                        disabled={isSaved}
                        type="number"
                        min={1}
                        step={1}
                        value={slip.quantity}
                        onChange={(e) =>
                          updateSlip(slip.id, { quantity: e.target.value })
                        }
                        placeholder="e.g. 5"
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Unit</label>
                      <input
                        disabled={isSaved}
                        value={slip.unit}
                        onChange={(e) =>
                          updateSlip(slip.id, { unit: e.target.value })
                        }
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Brand</label>
                      <input
                        disabled={isSaved}
                        value={slip.brand}
                        onChange={(e) =>
                          updateSlip(slip.id, { brand: e.target.value })
                        }
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Category *</label>
                      <select
                        disabled={isSaved}
                        value={slip.category}
                        onChange={(e) =>
                          updateSlip(slip.id, { category: e.target.value })
                        }
                        className="retail-input"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="retail-label">Purchase Price (₹)</label>
                      <input
                        disabled={isSaved}
                        type="number"
                        step="0.01"
                        min={0}
                        value={slip.purchasePrice}
                        onChange={(e) =>
                          updateSlip(slip.id, { purchasePrice: e.target.value })
                        }
                        placeholder="e.g. 8"
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">
                        Selling Price / Amount (₹)
                      </label>
                      <input
                        disabled={isSaved}
                        type="number"
                        step="0.01"
                        min={0}
                        max={
                          Number(slip.mrp) > 0 ? Number(slip.mrp) : undefined
                        }
                        value={slip.sellingPrice}
                        onChange={(e) => {
                          const mrpVal = Number(slip.mrp);
                          const next = Number(e.target.value);
                          const clamped =
                            mrpVal > 0 && !Number.isNaN(next) && next > mrpVal
                              ? String(mrpVal)
                              : e.target.value;
                          updateSlip(slip.id, { sellingPrice: clamped });
                        }}
                        placeholder="e.g. 10"
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">
                        Manufacturing Date (MFD)
                      </label>
                      <input
                        disabled={isSaved}
                        type="date"
                        max={slip.expiryDate || undefined}
                        value={slip.manufacturingDate}
                        onChange={(e) =>
                          updateSlip(slip.id, {
                            manufacturingDate: e.target.value,
                          })
                        }
                        className="retail-input"
                      />
                    </div>
                    <div>
                      <label className="retail-label">Expiry Date</label>
                      <input
                        disabled={isSaved}
                        type="date"
                        min={slip.manufacturingDate || undefined}
                        value={slip.expiryDate}
                        onChange={(e) =>
                          updateSlip(slip.id, { expiryDate: e.target.value })
                        }
                        className="retail-input"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving || isSaved || Boolean(dateError)}
                  className="retail-btn-primary w-full"
                >
                  {saving || isSaving
                    ? "Verifying & Saving..."
                    : isSaved
                    ? "Slip Saved"
                    : remainingAfterCurrent > 0
                    ? `Verify & Save Slip #${activeSlipIndex + 1} → Next Slip`
                    : slips.length > 1
                    ? `Verify & Save Final Slip (#${activeSlipIndex + 1})`
                    : "Confirm & Save Product"}
                </button>
              </form>
            );
          })()}
        </div>
      </div>

      {/* Pop-up Modal when MFD or Expiry Date is missing on save */}
      {missingDatesModal && (() => {
        const modalSlip = slips.find((s) => s.id === missingDatesModal.slipId);
        if (!modalSlip) return null;
        const modalDateErr = validateMfdAndExpiry(
          modalSlip.manufacturingDate,
          modalSlip.expiryDate
        );

        return (
          <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4">
            <div className="bg-bg-card border border-border-strong rounded-xl shadow-elevated w-full max-w-md p-5 sm:p-6 space-y-4 animate-modal-in">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-status-warning-bg text-status-warning flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-ink-primary">
                      MFD / Expiry Date Missing
                    </h3>
                    <p className="text-xs text-ink-secondary">
                      {modalSlip.name || "Current slip"}: enter valid dates (Expiry cannot be before MFD) or save without dates.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMissingDatesModal(null)}
                  className="p-1.5 rounded-lg text-ink-secondary hover:bg-bg-secondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modalDateErr && (
                <div className="p-2.5 rounded-lg bg-status-danger-bg border border-status-danger/25 text-status-danger text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{modalDateErr}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="retail-label">
                    Manufacturing Date (MFD)
                  </label>
                  <input
                    type="date"
                    max={modalSlip.expiryDate || undefined}
                    value={modalSlip.manufacturingDate}
                    onChange={(e) =>
                      updateSlip(modalSlip.id, {
                        manufacturingDate: e.target.value,
                      })
                    }
                    className="retail-input"
                  />
                </div>
                <div>
                  <label className="retail-label">Expiry Date</label>
                  <input
                    type="date"
                    min={modalSlip.manufacturingDate || undefined}
                    value={modalSlip.expiryDate}
                    onChange={(e) =>
                      updateSlip(modalSlip.id, { expiryDate: e.target.value })
                    }
                    className="retail-input"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => saveActiveSlip(modalSlip.id)}
                  disabled={saving || Boolean(modalDateErr)}
                  className="retail-btn-secondary text-xs"
                >
                  Save Without Dates
                </button>
                <button
                  type="button"
                  onClick={() => saveActiveSlip(modalSlip.id)}
                  disabled={saving || Boolean(modalDateErr)}
                  className="retail-btn-primary text-xs"
                >
                  {saving ? "Saving..." : "Confirm & Save"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
