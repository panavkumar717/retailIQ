"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Calendar,
  X,
} from "lucide-react";

const LANGUAGES = [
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

export default function VoiceEntryPage() {
  const [language, setLanguage] = useState("en-IN");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: "info" | "error" | "success";
    text: string;
  } | null>(null);
  const [missingDatesModal, setMissingDatesModal] = useState<{
    missingMfd: boolean;
    missingExp: boolean;
    fromSaveAttempt: boolean;
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const latestTranscriptRef = useRef<string>("");

  const [form, setForm] = useState({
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
  });

  const runExtraction = useCallback(
    async (textToParse: string) => {
      const cleaned = textToParse.trim();
      if (!cleaned) return;
      setParsing(true);
      setNotice(null);
      try {
        const res = await fetch("/api/voice/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: cleaned, language }),
        });
        const json = await res.json();

        if (!res.ok) {
          setNotice({
            type: "error",
            text: json.error || "Could not extract product details.",
          });
          return;
        }

        const ext = json.extracted || {};
        const nextForm = {
          name: ext.productName || "",
          brand: ext.brand || "",
          category: CATEGORIES.includes(ext.category) ? ext.category : "Other",
          quantity:
            ext.quantity !== null && ext.quantity !== undefined
              ? String(ext.quantity)
              : "",
          unit: ext.unit || "packets",
          purchasePrice:
            ext.purchasePrice !== null && ext.purchasePrice !== undefined
              ? String(ext.purchasePrice)
              : "",
          sellingPrice:
            ext.sellingPrice !== null && ext.sellingPrice !== undefined
              ? String(ext.sellingPrice)
              : "",
          mrp: ext.mrp !== null && ext.mrp !== undefined ? String(ext.mrp) : "",
          manufacturingDate: ext.manufacturingDate || "",
          expiryDate: ext.expiryDate || "",
        };

        setForm(nextForm);

        const missingMfd = !nextForm.manufacturingDate;
        const missingExp = !nextForm.expiryDate;
        if (missingMfd || missingExp) {
          setMissingDatesModal({
            missingMfd,
            missingExp,
            fromSaveAttempt: false,
          });
        }

        setNotice({
          type: "success",
          text:
            json.message ||
            "Voice details placed into the fields below. Please verify and save.",
        });
      } catch {
        setNotice({
          type: "error",
          text: "Failed to connect to voice extraction service.",
        });
      } finally {
        setParsing(false);
      }
    },
    [language]
  );

  const startListening = () => {
    setNotice(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setNotice({
        type: "error",
        text: "Voice recognition is not supported in this browser. Please use Chrome/Edge or type the spoken text below.",
      });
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
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscriptRef.current += piece + " ";
        } else {
          interim += piece;
        }
      }
      const fullText = (finalTranscriptRef.current + interim).trim();
      latestTranscriptRef.current = fullText;
      setTranscript(fullText);
    };

    rec.onerror = (event) => {
      setListening(false);
      setNotice({
        type: "error",
        text: `Microphone error: ${event.error}.`,
      });
    };

    rec.onend = () => {
      setListening(false);
      if (latestTranscriptRef.current.trim()) {
        runExtraction(latestTranscriptRef.current);
      }
    };

    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const submitSave = async () => {
    const mrpVal = Number(form.mrp || 0);
    const sellVal = Number(form.sellingPrice || 0);
    if (mrpVal > 0 && sellVal > mrpVal) {
      setNotice({ type: "error", text: "Selling price cannot be greater than MRP." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          brand: form.brand,
          category: form.category,
          unit: form.unit || "packets",
          quantity: Number(form.quantity),
          purchasePrice: Number(form.purchasePrice || 0),
          sellingPrice: Number(form.sellingPrice || 0),
          mrp: Number(form.mrp || form.sellingPrice || 0),
          manufacturingDate: form.manufacturingDate,
          expiryDate: form.expiryDate,
          source: "IN_VOICE",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: json.error || "Failed to save product" });
      } else {
        setMissingDatesModal(null);
        setNotice({
          type: "success",
          text: `Saved "${json.product.name}" (${json.batch.quantity} ${json.product.unit}) to inventory.`,
        });
        setTranscript("");
        finalTranscriptRef.current = "";
        latestTranscriptRef.current = "";
        setForm({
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
        });
      }
    } catch {
      setNotice({ type: "error", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.manufacturingDate || !form.expiryDate) {
      setMissingDatesModal({
        missingMfd: !form.manufacturingDate,
        missingExp: !form.expiryDate,
        fromSaveAttempt: true,
      });
      return;
    }
    await submitSave();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-ink-primary">
          Voice Stock Entry
        </h1>
        <p className="text-sm text-ink-secondary">
          Speak the item name, quantity, and price (for example: &ldquo;Add 5 packets of Good Day biscuits, purchase price 8 rupees, selling price 10 rupees&rdquo;). Stopping the mic automatically fills the form.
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Microphone Capture */}
        <div className="retail-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-base font-semibold text-ink-primary">
              1. Record Speech
            </h2>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="retail-input sm:w-48"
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
                ? "Listening... Tap microphone to stop and auto-fill fields."
                : "Tap the microphone and speak clearly."}
            </p>
          </div>

          <div>
            <label className="retail-label">Spoken Text (Editable)</label>
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                finalTranscriptRef.current = e.target.value;
                latestTranscriptRef.current = e.target.value;
              }}
              placeholder="Your spoken words will appear here..."
              className="retail-input"
            />
          </div>

          <button
            type="button"
            onClick={() => runExtraction(transcript)}
            disabled={parsing || !transcript.trim()}
            className="retail-btn-primary w-full"
          >
            <Sparkles className="w-4 h-4" />
            <span>{parsing ? "Extracting..." : "Extract Details into Form"}</span>
          </button>
        </div>

        {/* Right: Confirm & Save */}
        <div className="retail-card p-5">
          <h2 className="text-base font-semibold text-ink-primary mb-4">
            2. Verify &amp; Save to Inventory
          </h2>
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="retail-label">Item Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Product / item name"
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Quantity *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  placeholder="e.g. 5"
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Unit</label>
                <input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Brand</label>
                <input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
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
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.purchasePrice}
                  onChange={(e) =>
                    setForm({ ...form, purchasePrice: e.target.value })
                  }
                  placeholder="e.g. 8"
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Selling Price / Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={Number(form.mrp) > 0 ? Number(form.mrp) : undefined}
                  value={form.sellingPrice}
                  onChange={(e) => {
                    const mrpVal = Number(form.mrp);
                    const next = Number(e.target.value);
                    const clamped =
                      mrpVal > 0 && !Number.isNaN(next) && next > mrpVal
                        ? String(mrpVal)
                        : e.target.value;
                    setForm({ ...form, sellingPrice: clamped });
                  }}
                  placeholder="e.g. 10"
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Manufacturing Date (MFD)</label>
                <input
                  type="date"
                  value={form.manufacturingDate}
                  onChange={(e) =>
                    setForm({ ...form, manufacturingDate: e.target.value })
                  }
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) =>
                    setForm({ ...form, expiryDate: e.target.value })
                  }
                  className="retail-input"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="retail-btn-primary w-full"
            >
              {saving ? "Saving..." : "Confirm & Save Product"}
            </button>
          </form>
        </div>
      </div>

      {/* Pop-up Modal when MFD or Expiry Date is missing */}
      {missingDatesModal && (
        <div className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4">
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
                    {missingDatesModal.missingMfd && missingDatesModal.missingExp
                      ? "Manufacturing Date and Expiry Date were not mentioned."
                      : missingDatesModal.missingMfd
                      ? "Manufacturing Date (MFD) was not mentioned."
                      : "Expiry Date was not mentioned."}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="retail-label">Manufacturing Date (MFD)</label>
                <input
                  type="date"
                  value={form.manufacturingDate}
                  onChange={(e) =>
                    setForm({ ...form, manufacturingDate: e.target.value })
                  }
                  className="retail-input"
                />
              </div>
              <div>
                <label className="retail-label">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) =>
                    setForm({ ...form, expiryDate: e.target.value })
                  }
                  className="retail-input"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
              {missingDatesModal.fromSaveAttempt ? (
                <>
                  <button
                    type="button"
                    onClick={submitSave}
                    disabled={saving}
                    className="retail-btn-secondary text-xs"
                  >
                    Save Without Dates
                  </button>
                  <button
                    type="button"
                    onClick={submitSave}
                    disabled={saving}
                    className="retail-btn-primary text-xs"
                  >
                    {saving ? "Saving..." : "Confirm & Save"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setMissingDatesModal(null)}
                  className="retail-btn-primary text-xs"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
