"use client";

import { useState, useRef, useEffect, useCallback } from "react";

// ─── State types ───────────────────────────────────────────────────────────────
type RecordingState = "idle" | "recording" | "stopped" | "trimming" | "error";
type ErrorKind = "permission" | "unsupported" | "failed";
type ToastState = { msg: string; kind: "ok" | "err" } | null;

// ─── Error map ────────────────────────────────────────────────────────────────
const ERROR_MAP: Record<ErrorKind, { code: string; title: string; body: string; hint: string | null; primary: string }> = {
  permission: {
    code: "ERR_PERMISSION_DENIED",
    title: "Recording permission denied",
    body: "Your browser blocked access to the screen. Allow screen capture in your browser settings, then try again.",
    hint: "Tip: click the camera icon in the address bar → Allow.",
    primary: "Try again",
  },
  unsupported: {
    code: "ERR_API_UNSUPPORTED",
    title: "Browser not supported",
    body: "Your browser doesn't support the Screen Capture API. Try the latest Chrome, Edge, or Firefox on desktop.",
    hint: "Mobile browsers don't expose screen capture yet.",
    primary: "Try again",
  },
  failed: {
    code: "ERR_RECORDING_FAILED",
    title: "Recording failed",
    body: "Something went wrong while capturing your screen. Your data is safe — nothing was uploaded.",
    hint: "If this keeps happening, try a different source or restart the browser.",
    primary: "Try again",
  },
};

// ─── Icon helpers (inline SVG to match design exactly) ────────────────────────
function IconRec() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
function IconPlay() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
  );
}
function IconPause() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
  );
}
function IconTrim() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="6" cy="18" r="2" />
      <circle cx="6" cy="6" r="2" />
      <path d="M8 6l12 12M8 18l12-12" />
    </svg>
  );
}
function IconDownload() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 4v12M6 12l6 6 6-6M4 20h16" strokeLinecap="square" />
    </svg>
  );
}
function IconShare() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.2 11l7.6-4M8.2 13l7.6 4" />
    </svg>
  );
}
function IconRefresh() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3" strokeLinecap="square" />
      <path d="M18 3v4h-4M6 21v-4h4" strokeLinecap="square" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 12l4 4 10-10" strokeLinecap="square" />
    </svg>
  );
}
function IconWarn() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 3l10 18H2L12 3z" strokeLinejoin="round" />
      <path d="M12 10v5M12 18v.5" strokeLinecap="square" />
    </svg>
  );
}

// ─── Utility ──────────────────────────────────────────────────────────────────
function fmt(s: number): string {
  s = Math.max(0, Math.floor(s));
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

// ─── AdCard ───────────────────────────────────────────────────────────────────
// Small dismissible sponsor slot pinned bottom-left. Dismissal persists in
// localStorage under AD_DISMISS_KEY. Replace the title/body/href below with
// real ad content; the layout stays the same.
const AD_DISMISS_KEY = "sr.ad.dismissed.v1";
function AdCard() {
  // Start hidden so SSR/static-export render matches initial client render
  // (no hydration mismatch). Reveal after mount if not previously dismissed.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(AD_DISMISS_KEY) !== "true") setVisible(true);
    } catch {
      // localStorage unavailable (private mode, disabled) — show by default.
      setVisible(true);
    }
  }, []);
  if (!visible) return null;
  const dismiss = () => {
    try { localStorage.setItem(AD_DISMISS_KEY, "true"); } catch { /* ignore */ }
    setVisible(false);
  };
  // Build the sponsorship mailto at click-time. The email is base64-encoded and
  // split across two parts; atob() runs at runtime, so the bundler can't
  // constant-fold it back into a plaintext literal in the static JS chunks.
  // Defeats naive HTML/JS-source scraping by spam bots.
  const onSponsor = (e: React.MouseEvent) => {
    e.preventDefault();
    // Encoded address — decoded only at runtime.
    const a = "c3VwcG9y";
    const b = "dEBlYmFkZmQudGVjaA==";
    const email = typeof atob === "function" ? atob(a + b) : "";
    if (!email) return;
    const subject = encodeURIComponent("Screen Recorder sponsorship");
    window.location.href = `mailto:${email}?subject=${subject}`;
  };
  return (
    <aside className="ad-card" role="complementary" aria-label="Sponsored">
      <div className="ad-head">
        <span>sponsored</span>
        <button type="button" className="ad-close" onClick={dismiss} aria-label="Dismiss ad">×</button>
      </div>
      <h4 className="ad-title">Sponsor this slot</h4>
      <p className="ad-body">Reach indie devs who record, trim, and ship. Tasteful sponsorships only.</p>
      <a className="ad-cta" href="#" onClick={onSponsor}>
        Get in touch →
      </a>
    </aside>
  );
}

// ─── TopBar ───────────────────────────────────────────────────────────────────
function TopBar() {
  return (
    <header className="topbar">
      <div className="container row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <a href="/" className="brand">
          <img src="/logo-main.svg" alt="" width={22} height={22} />
          <span className="name"><u>badfd</u> explorations</span>
        </a>
        <span className="dot-sep">·</span>
        <span className="tag">Recorder</span>
        <nav className="nav">
          <a href="#how">how</a>
          <a href="#features">features</a>
          <a href="#faq">faq</a>
          <span className="kbd">R</span>
        </nav>
      </div>
    </header>
  );
}

// ─── Stage chrome ─────────────────────────────────────────────────────────────
function Stage({ state, children }: { state: RecordingState; children: React.ReactNode }) {
  const labels: Record<RecordingState, string> = {
    idle: "ready",
    recording: "recording",
    stopped: "review",
    trimming: "trim mode",
    error: "error",
  };
  return (
    <div className="stage">
      <span className="stage-label">
        <span className="state">{labels[state] ?? state}</span>
      </span>
      {children}
    </div>
  );
}

// ─── IdleView ─────────────────────────────────────────────────────────────────
function IdleView({ onStart }: { onStart: () => void }) {
  return (
    <div className="rec-area">
      <button className="rec-button" onClick={onStart} aria-label="Start recording">
        <span className="rec-ring2" />
        <span className="rec-ring1" />
        <span className="rec-core"><IconRec /></span>
      </button>
      <div className="rec-hint">
        Click to start recording
        <span className="or">·</span>
        or press <span className="kbd">R</span>
      </div>
    </div>
  );
}

// ─── RecordingView ────────────────────────────────────────────────────────────
// Layout: live preview at top, then timer + signal bars + status + stop button.
function RecordingView({
  elapsed,
  onStop,
  previewVideoRef,
}: {
  elapsed: number;
  onStop: () => void;
  previewVideoRef: React.RefObject<HTMLVideoElement | null>;
}) {
  return (
    <div className="recording-view">
      {/* Live preview strip — real screen feed */}
      <div className="live-preview-strip">
        <video ref={previewVideoRef} autoPlay muted playsInline />
      </div>
      <div className="rec-timer">
        <span className="rec-dot" />
        <span>{fmt(elapsed)}</span>
      </div>
      <div className="signal-bars">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            style={{
              animationDelay: `${(i * 0.07) % 1.2}s`,
              height: `${30 + ((i * 13) % 70)}%`,
            }}
          />
        ))}
      </div>
      <div className="rec-status">
        recording your screen<span className="blinker" />
      </div>
      <button className="stop-btn" onClick={onStop}>
        <span className="sq" />
        Stop · <span className="kbd" style={{ marginLeft: 2 }}>esc</span>
      </button>
    </div>
  );
}

// ─── PreviewView ──────────────────────────────────────────────────────────────
function PreviewView({
  recordedUrl,
  videoRef,
  onTrim,
  onDownload,
  onShare,
  onRecordNew,
  canShareFiles,
}: {
  recordedUrl: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onTrim: () => void;
  onDownload: () => void;
  onShare: () => void;
  onRecordNew: () => void;
  canShareFiles: boolean;
}) {
  return (
    <div>
      <div className="preview-frame">
        <video ref={videoRef} src={recordedUrl} controls />
      </div>
      <div className="action-row" style={{ marginTop: 18 }}>
        <button className="btn" onClick={onTrim}><IconTrim /> Trim</button>
        <button className="btn primary" onClick={onDownload}><IconDownload /> Download</button>
        {canShareFiles && (
          <button className="btn" onClick={onShare}><IconShare /> Share</button>
        )}
        <button className="btn ghost" onClick={onRecordNew}><IconRefresh /> Record new</button>
      </div>
    </div>
  );
}

// ─── TrimView ─────────────────────────────────────────────────────────────────
// Uses the design's mousedown/touchstart pattern with region drag support.
// The existing pointer-capture approach is replaced with window-level listeners
// to match the design's drag model. trimVideoRef seeking is preserved.
function TrimView({
  recordedUrl,
  videoDuration,
  trimVideoRef,
  trimStart,        // percentage 0–100
  trimEnd,          // percentage 0–100
  onTrimStartChange,
  onTrimEndChange,
  currentTime,
  isPlaying,
  onTogglePlay,
  onApply,
  onCancel,
  isTrimmingProcessing,
  trimProgress,
  onLoadedMetadata,
  onTimeUpdate,
  onEnded,
  onPlay,
  onPause,
  waveform,
}: {
  recordedUrl: string;
  videoDuration: number;
  trimVideoRef: React.RefObject<HTMLVideoElement | null>;
  trimStart: number;
  trimEnd: number;
  onTrimStartChange: (v: number) => void;
  onTrimEndChange: (v: number) => void;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onApply: () => void;
  onCancel: () => void;
  isTrimmingProcessing: boolean;
  trimProgress: number;
  onLoadedMetadata: () => void;
  onTimeUpdate: () => void;
  onEnded: () => void;
  onPlay: () => void;
  onPause: () => void;
  waveform: number[] | null;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<"start" | "end" | "region" | null>(null);
  const dragInfoRef = useRef<{ startTime: number; start: number; end: number } | null>(null);

  // Convert pct (0–100) to seconds
  const pctToSec = (pct: number) => (pct / 100) * videoDuration;
  // The trim bar uses absolute seconds internally for display but stores pct in state
  const startSec = pctToSec(trimStart);
  const endSec = pctToSec(trimEnd);
  const cursorSec = videoDuration > 0 ? Math.max(startSec, Math.min(endSec, currentTime)) : 0;

  const startPct = trimStart;
  const endPct = trimEnd;
  const cursorPct = videoDuration > 0 ? (cursorSec / videoDuration) * 100 : 0;

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  const getPctFromClientX = (clientX: number): number => {
    if (!trackRef.current) return 0;
    const r = trackRef.current.getBoundingClientRect();
    return clamp(((clientX - r.left) / r.width) * 100, 0, 100);
  };

  useEffect(() => {
    const onMove = (e: MouseEvent | TouchEvent) => {
      if (!dragRef.current) return;
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const pct = getPctFromClientX(clientX);

      if (dragRef.current === "start") {
        const newStart = clamp(pct, 0, trimEnd - 1);
        onTrimStartChange(newStart);
        if (trimVideoRef.current && videoDuration) {
          trimVideoRef.current.currentTime = (newStart / 100) * videoDuration;
        }
      } else if (dragRef.current === "end") {
        const newEnd = clamp(pct, trimStart + 1, 100);
        onTrimEndChange(newEnd);
        if (trimVideoRef.current && videoDuration) {
          trimVideoRef.current.currentTime = (newEnd / 100) * videoDuration;
        }
      } else if (dragRef.current === "region" && dragInfoRef.current) {
        const info = dragInfoRef.current;
        const delta = pct - info.startTime;
        const len = info.end - info.start;
        const ns = clamp(info.start + delta, 0, 100 - len);
        onTrimStartChange(ns);
        onTrimEndChange(ns + len);
      }
    };

    const onUp = () => { dragRef.current = null; dragInfoRef.current = null; };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchmove", onMove as EventListener, { passive: false });
    window.addEventListener("touchend", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove as EventListener);
      window.removeEventListener("touchend", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimStart, trimEnd, videoDuration]);

  const beginDrag = (which: "start" | "end" | "region") => (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (which === "region") {
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const pct = getPctFromClientX(clientX);
      dragInfoRef.current = { startTime: pct, start: trimStart, end: trimEnd };
    }
    dragRef.current = which;
  };

  return (
    <div>
      <div className="preview-frame">
        <video
          ref={trimVideoRef}
          src={recordedUrl}
          style={{ width: "100%", height: "100%", display: "block" }}
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onEnded={onEnded}
          onPlay={onPlay}
          onPause={onPause}
        />
      </div>
      <div className="trim-bar">
        <div className="head">
          <button
            className="play-circle"
            onClick={onTogglePlay}
            disabled={isTrimmingProcessing}
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? <IconPause /> : <IconPlay />}
          </button>
          <span className="time">
            {fmt(cursorSec)} / {fmt(videoDuration)}
          </span>
          <span className="spacer" />
          {isTrimmingProcessing ? (
            <span style={{ color: "var(--fg-dark)", fontSize: 13 }}>
              Trimming {trimProgress}%…
            </span>
          ) : (
            <>
              <button className="btn ghost" onClick={onCancel}>Cancel</button>
              <button className="btn primary" onClick={onApply}>
                <IconCheck /> Apply trim
              </button>
            </>
          )}
        </div>

        {isTrimmingProcessing && (
          <div className="trim-progress-overlay">
            <div className="trim-progress-bar">
              <div className="trim-progress-fill" style={{ width: `${trimProgress}%` }} />
            </div>
          </div>
        )}

        <div className="trim-track" ref={trackRef}>
          {/* Background waveform — only when we have real audio peaks */}
          {waveform && (
            <div className="trim-waveform">
              {waveform.map((h, i) => (
                <span key={i} style={{ height: `${h * 100}%` }} />
              ))}
            </div>
          )}

          {/* Selected region */}
          <div
            className={`trim-region${dragRef.current === "region" ? " dragging" : ""}`}
            style={{ left: `${startPct}%`, right: `${100 - endPct}%` }}
            onMouseDown={beginDrag("region")}
            onTouchStart={beginDrag("region")}
          >
            {/* Cyan overlay waveform inside region */}
            {waveform && (
              <div className="inside-wave">
                {waveform.map((h, i) => {
                  const tAt = (i / waveform.length) * videoDuration;
                  if (tAt < startSec || tAt > endSec) return null;
                  return <span key={i} style={{ height: `${h * 100}%` }} />;
                })}
              </div>
            )}

            <span className="trim-handle-label left">{fmt(startSec)}</span>
            <span className="trim-handle-label right">{fmt(endSec)}</span>

            <span
              className={`trim-handle left${dragRef.current === "start" ? " active" : ""}`}
              onMouseDown={beginDrag("start")}
              onTouchStart={beginDrag("start")}
            />
            <span
              className={`trim-handle right${dragRef.current === "end" ? " active" : ""}`}
              onMouseDown={beginDrag("end")}
              onTouchStart={beginDrag("end")}
            />
          </div>

          {/* Playback cursor */}
          <div className="trim-cursor" style={{ left: `${cursorPct}%` }} />
        </div>

        <div className="trim-tickrow">
          <span>{fmt(0)}</span>
          <span className="selected">selected · {fmt(endSec - startSec)}</span>
          <span>{fmt(videoDuration)}</span>
        </div>
      </div>
    </div>
  );
}

// ─── ErrorView ────────────────────────────────────────────────────────────────
function ErrorView({
  kind,
  onRetry,
  onDismiss,
}: {
  kind: ErrorKind;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const e = ERROR_MAP[kind] ?? ERROR_MAP.failed;
  return (
    <div className="error-view">
      <div className="err-icon"><IconWarn /></div>
      <div className="err-code">{e.code}</div>
      <h3 className="err-title">{e.title}</h3>
      <p className="err-body">{e.body}</p>
      {e.hint && <p className="err-hint">{e.hint}</p>}
      <div className="err-actions">
        <button className="btn ghost" onClick={onDismiss}>Dismiss</button>
        <button className="btn primary" onClick={onRetry}>{e.primary}</button>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function Home() {
  const [recordingState, setRecordingState] = useState<RecordingState>("idle");
  const [errorKind, setErrorKind] = useState<ErrorKind>("failed");
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trimStart, setTrimStart] = useState(0);   // percentage 0–100
  const [trimEnd, setTrimEnd] = useState(100);      // percentage 0–100
  const [videoDuration, setVideoDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isTrimmingProcessing, setIsTrimmingProcessing] = useState(false);
  const [trimProgress, setTrimProgress] = useState(0);
  const [toast, setToast] = useState<ToastState>(null);
  // Feature-detected on mount; Share button is hidden when sharing files isn't supported.
  // Detected client-side via useEffect to avoid hydration mismatch under static export.
  const [canShareFiles, setCanShareFiles] = useState(false);
  // Real audio waveform peaks (0–1, length 80) computed from the recorded blob.
  // null means no audio track or decode failed — TrimView will hide the waveform.
  const [waveform, setWaveform] = useState<number[] | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trimVideoRef = useRef<HTMLVideoElement>(null);
  // Live preview during recording
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const isTrimmingRef = useRef(false);
  // Lets resetRecording / unmount tear down an in-flight trim pipeline.
  const trimCleanupRef = useRef<(() => void) | null>(null);
  // Set when an in-flight trim is being aborted — onstop/onerror skip state writes.
  const trimAbortedRef = useRef(false);
  // Track recording duration precisely so we never rely on WebM Duration metadata
  // (which is absent in MediaRecorder-produced blobs, causing Infinity on Firefox).
  const recordingStartedAtRef = useRef<number>(0);
  // Captured at the moment stop is requested — decouples duration calculation from
  // when onstop fires (which can be async and may not fire at all on Firefox).
  const recordingEndedAtRef = useRef<number>(0);
  const recordedDurationSecRef = useRef<number>(0);
  // Mirror for unmount cleanup — avoids stale closure in empty-dep useEffect.
  const recordedUrlRef = useRef<string | null>(null);
  // Toast dismiss timer — tracked so rapid toasts don't stack and unmount can clear.
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Toast helper ──────────────────────────────────────────────────────────
  const showToast = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    setToast({ msg, kind });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  // ── Utility: time formatting ──────────────────────────────────────────────
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // ── Timer ─────────────────────────────────────────────────────────────────
  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setRecordingTime((prev) => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // ── Web Share feature detection ───────────────────────────────────────────
  // Detect Web Share with files support once on mount. Probe canShare with a tiny
  // dummy file rather than just checking navigator.share — many browsers expose
  // navigator.share but reject file payloads.
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return;
    try {
      // 1-byte payload — Safari rejects zero-byte files in canShare.
      const probe = new File([new Blob(["x"])], "probe.webm", { type: "video/webm" });
      if (navigator.canShare({ files: [probe] })) setCanShareFiles(true);
    } catch {
      // canShare threw — leave canShareFiles false.
    }
  }, []);

  // ── Wire live preview srcObject when recording ────────────────────────────
  useEffect(() => {
    if (recordingState === "recording" && previewVideoRef.current && streamRef.current) {
      previewVideoRef.current.srcObject = streamRef.current;
    } else if (recordingState !== "recording" && previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
  }, [recordingState]);

  // ── Mirror recordedUrl for unmount cleanup ────────────────────────────────
  useEffect(() => {
    recordedUrlRef.current = recordedUrl;
  }, [recordedUrl]);

  // ── Compute real audio waveform peaks from the recorded blob ─────────────
  // Decodes the audio track of the WebM blob, downsamples to 80 peaks for the
  // trim track. Falls back to null (waveform hidden) when there's no audio
  // (Firefox/Linux often records video-only) or decode fails.
  useEffect(() => {
    if (!recordedBlob) {
      setWaveform(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const ctx = new AudioContext();
        const buf = await recordedBlob.arrayBuffer();
        const audio = await ctx.decodeAudioData(buf);
        ctx.close().catch(() => {});
        if (cancelled) return;
        const channel = audio.getChannelData(0);
        const bars = 80;
        const samplesPerBucket = Math.floor(channel.length / bars);
        if (samplesPerBucket === 0) {
          setWaveform(null);
          return;
        }
        const peaks: number[] = [];
        let max = 0;
        for (let i = 0; i < bars; i++) {
          const start = i * samplesPerBucket;
          const end = start + samplesPerBucket;
          let peak = 0;
          for (let j = start; j < end; j++) {
            const abs = Math.abs(channel[j]);
            if (abs > peak) peak = abs;
          }
          peaks.push(peak);
          if (peak > max) max = peak;
        }
        if (max === 0) {
          setWaveform(null);
          return;
        }
        // Normalize to 0–1, with a gentle floor so quiet sections still render
        const normalized = peaks.map((p) => Math.max(0.12, Math.min(0.95, (p / max) * 0.92 + 0.06)));
        setWaveform(normalized);
      } catch {
        // No audio track, decode failed, or AudioContext unavailable
        if (!cancelled) setWaveform(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [recordedBlob]);

  // ── Unmount cleanup: stop recorder/trim/timer/stream, revoke URL, clear toast ──
  useEffect(() => {
    return () => {
      stopTimer();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      // Tear down any in-flight trim pipeline.
      if (trimCleanupRef.current) {
        trimAbortedRef.current = true;
        trimCleanupRef.current();
      }
      // Stop any in-flight MediaRecorder so the OS-level capture indicator clears.
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch { /* ignore */ }
      if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => {
          track.onended = null;
          track.stop();
        });
      }
    };
  }, []);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (e.key === "r" || e.key === "R") {
        if (recordingState === "idle") startRecording();
      } else if (e.key === "Escape") {
        if (recordingState === "recording") stopRecording();
        else if (recordingState === "trimming") setRecordingState("stopped");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordingState]);

  // ── startRecording ────────────────────────────────────────────────────────
  const startRecording = async () => {
    try {
      recordingStartedAtRef.current = 0;
      recordingEndedAtRef.current = 0;
      recordedDurationSecRef.current = 0;

      // Try with audio first; fall back to video-only on any error.
      // Firefox may throw NotSupportedError, NotAllowedError, or other errors
      // when system audio capture is unavailable. Catching all errors and retrying
      // video-only ensures Firefox users get a working app. Trade-off: a user who
      // cancels the audio prompt will see a second (video-only) prompt.
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      } catch (firstErr) {
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        } catch {
          throw firstErr;
        }
      }

      streamRef.current = stream;

      // Build MIME list dynamically based on whether the stream has audio.
      // VP8 first — VP9 software encode from screen capture is historically buggy
      // on Firefox. Drop mp4 (Blob is forced to video/webm anyway and Firefox
      // doesn't support recording mp4). Drop h264 from audio-less list (Firefox
      // returns false for it; Chromium produces fragmented MP4-in-WebM that
      // can't replay).
      const hasAudio = stream.getAudioTracks().length > 0;
      const mimeTypes = hasAudio
        ? [
            "video/webm;codecs=vp8,opus",
            "video/webm;codecs=vp9,opus",
            "video/webm;codecs=h264,opus",
            "video/webm",
          ]
        : [
            "video/webm;codecs=vp8",
            "video/webm;codecs=vp9",
            "video/webm",
          ];

      let selectedMimeType = "";
      for (const mimeType of mimeTypes) {
        if (MediaRecorder.isTypeSupported(mimeType)) {
          selectedMimeType = mimeType;
          break;
        }
      }

      if (!selectedMimeType) {
        setErrorKind("unsupported");
        setRecordingState("error");
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: selectedMimeType,
      });

      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onerror = (event) => {
        const name = (event as ErrorEvent).error?.name ?? "UnknownError";
        console.error("MediaRecorder error:", name);
        setErrorKind("failed");
        setRecordingState("error");
        stopTimer();
      };

      mediaRecorder.onstop = () => {
        // Use the timestamp captured at stop()-call time rather than Date.now() here,
        // so the delta is accurate even if onstop fires late (async browser behaviour).
        const durSec = (recordingEndedAtRef.current - recordingStartedAtRef.current) / 1000;
        recordedDurationSecRef.current = durSec;
        // Stop the underlying tracks here, after the final chunk is committed,
        // to avoid re-entrant stopRecording calls via track.onended.
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => {
            track.onended = null;
            track.stop();
          });
        }
        const blob = new Blob(chunksRef.current, { type: "video/webm" });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setRecordingState("stopped");
        stopTimer();
      };

      // Set timestamp AFTER start() — if start() throws, the timestamp stays 0.
      mediaRecorder.start(1000);
      // eslint-disable-next-line react-hooks/purity -- Date.now() is inside an async event handler, not render
      recordingStartedAtRef.current = Date.now();
      setRecordingState("recording");
      setRecordingTime(0);
      startTimer();
      showToast("Recording started…");

      stream.getVideoTracks()[0].onended = () => {
        stopRecording();
      };
    } catch (err) {
      console.error("Error starting recording:", err);
      const name = (err as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setErrorKind("permission");
      } else if (name === "NotSupportedError" || !navigator.mediaDevices) {
        setErrorKind("unsupported");
      } else {
        setErrorKind("failed");
      }
      setRecordingState("error");
    }
  };

  // ── stopRecording ─────────────────────────────────────────────────────────
  const stopRecording = () => {
    // Capture stop time immediately so all downstream paths (onstop and the else-branch
    // below) use the same timestamp. Guard against re-entrant calls via track.onended.
    if (recordingEndedAtRef.current === 0) {
      // eslint-disable-next-line react-hooks/purity -- Date.now() is inside event handler, not render
      recordingEndedAtRef.current = Date.now();
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      // Tracks are stopped inside onstop to avoid re-entrancy via track.onended.
      mediaRecorderRef.current.stop();
    } else {
      // Recorder already inactive (e.g. track.onended fired after stop) — clean up directly.
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => {
          track.onended = null;
          track.stop();
        });
      }
      stopTimer();
      // If no chunks were recorded, go back to idle so UI doesn't get stuck.
      if (chunksRef.current.length === 0) {
        setRecordingState("idle");
      } else {
        // Assemble what we have and transition to stopped.
        // Compute duration here too — onstop may not have fired (Firefox edge case
        // where stop() on an already-inactive recorder skips the onstop callback).
        const durSec = (recordingEndedAtRef.current - recordingStartedAtRef.current) / 1000;
        if (durSec > 0 && Number.isFinite(durSec)) {
          recordedDurationSecRef.current = durSec;
        }
        const blob = new Blob(chunksRef.current, { type: "video/webm" });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setRecordingState("stopped");
      }
    }
  };

  // ── handleTrimVideoLoaded ─────────────────────────────────────────────────
  const handleTrimVideoLoaded = () => {
    // Use the duration we tracked during recording (or the post-trim duration).
    // This avoids relying on WebM Duration metadata, which is absent in
    // MediaRecorder-produced blobs — causing video.duration === Infinity on Firefox.
    let dur = recordedDurationSecRef.current;
    if (!dur || !Number.isFinite(dur)) {
      // Fallback: use the 1-second interval timer count (integer seconds, less
      // precise but sufficient for trim range calculations).
      dur = recordingTime;
    }
    if (!dur || !Number.isFinite(dur)) {
      showToast("Could not determine video duration. Try recording again.", "err");
      setErrorKind("failed");
      setRecordingState("error");
      return;
    }
    setVideoDuration(dur);
    setTrimEnd(100);
  };

  // Don't flip isPlaying optimistically — let onPlay/onPause from the video element
  // drive the UI, otherwise a play() rejection (autoplay policy, AbortError) leaves
  // the button label out of sync with actual playback.
  const togglePlay = () => {
    const v = trimVideoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => { /* swallow autoplay/abort rejections */ });
    } else {
      v.pause();
    }
  };

  const handleTimeUpdate = () => {
    if (trimVideoRef.current) {
      setCurrentTime(trimVideoRef.current.currentTime);
    }
  };

  // ── handleTrim ────────────────────────────────────────────────────────────
  const handleTrim = async () => {
    if (!recordedBlob) return;
    if (!videoDuration || !Number.isFinite(videoDuration)) {
      showToast("Could not determine video duration. Try recording again.", "err");
      return;
    }
    // Guard against double-click spawning two parallel trim pipelines.
    if (isTrimmingRef.current) return;
    isTrimmingRef.current = true;
    setIsTrimmingProcessing(true);
    setTrimProgress(0);

    const startTime = (trimStart / 100) * videoDuration;
    const endTime = (trimEnd / 100) * videoDuration;

    // Declare outside try so cleanup can reference them even on early failure.
    let video: HTMLVideoElement | null = null;
    let audioContext: AudioContext | null = null;
    let captureStream: MediaStream | null = null;

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        if (document.body.contains(video)) document.body.removeChild(video);
      }
      if (captureStream) {
        captureStream.getTracks().forEach((t) => t.stop());
      }
      if (audioContext) {
        audioContext.close().catch(() => {});
      }
      isTrimmingRef.current = false;
      setIsTrimmingProcessing(false);
      setTrimProgress(0);
      trimCleanupRef.current = null;
    };
    // Expose so resetRecording / unmount can tear down mid-flight.
    trimCleanupRef.current = cleanup;
    trimAbortedRef.current = false;

    try {
      video = document.createElement("video");
      video.src = recordedUrl!;
      video.muted = true;
      // Attach to DOM so autoplay policy allows play() and rAF fires correctly.
      video.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;";
      document.body.appendChild(video);

      await new Promise((resolve) => {
        video!.onloadedmetadata = resolve;
      });

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      captureStream = canvas.captureStream(30);
      audioContext = new AudioContext();
      const source = audioContext.createMediaElementSource(video);
      const dest = audioContext.createMediaStreamDestination();
      source.connect(dest);

      dest.stream.getAudioTracks().forEach((track) => {
        captureStream!.addTrack(track);
      });

      // Build trim MIME list dynamically based on whether captureStream has audio.
      // Same VP8-first rationale as the recording MIME list.
      const trimHasAudio = captureStream.getAudioTracks().length > 0;
      const trimMimeTypes = trimHasAudio
        ? [
            "video/webm;codecs=vp8,opus",
            "video/webm;codecs=vp9,opus",
            "video/webm;codecs=h264,opus",
            "video/webm",
          ]
        : [
            "video/webm;codecs=vp8",
            "video/webm;codecs=vp9",
            "video/webm",
          ];

      let selectedTrimMimeType = "";
      for (const mimeType of trimMimeTypes) {
        if (MediaRecorder.isTypeSupported(mimeType)) {
          selectedTrimMimeType = mimeType;
          break;
        }
      }

      if (!selectedTrimMimeType) {
        throw new Error("No supported MIME type found for trimming");
      }

      const trimRecorder = new MediaRecorder(captureStream, {
        mimeType: selectedTrimMimeType,
      });

      const chunks: Blob[] = [];
      trimRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      trimRecorder.onerror = (event) => {
        const name = (event as ErrorEvent).error?.name ?? "UnknownError";
        cleanup();
        if (trimAbortedRef.current) {
          trimAbortedRef.current = false;
          return;
        }
        showToast(`Trim error: ${name}. Please try again.`, "err");
      };

      trimRecorder.onstop = () => {
        cleanup();
        // Skip state writes if the trim was aborted (resetRecording/unmount).
        if (trimAbortedRef.current) {
          trimAbortedRef.current = false;
          return;
        }
        const blob = new Blob(chunks, { type: "video/webm" });
        // Update tracked duration to the trimmed length so a second trim uses the
        // correct (post-trim) duration rather than the original recording length.
        recordedDurationSecRef.current = endTime - startTime;
        setRecordedBlob(blob);
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setTrimStart(0);
        setTrimEnd(100);
        setRecordingState("stopped");
        showToast("Trim applied");
      };

      video.currentTime = startTime;
      await new Promise((resolve) => {
        video!.onseeked = resolve;
      });

      trimRecorder.start(100);
      // play() returns a Promise; swallow autoplay/abort rejections so they
      // don't surface as unhandled-rejection warnings in stricter envs.
      video.play().catch(() => { /* ignore */ });

      const duration = endTime - startTime;

      // Continuously draw frames via rAF while the tab is active.
      // onTimeUpdate handles the stop condition reliably even when the tab loses focus.
      const rafId = { current: 0 };
      const loop = () => {
        if (!video!.paused && !video!.ended) {
          ctx.drawImage(video!, 0, 0);
          rafId.current = requestAnimationFrame(loop);
        }
      };
      rafId.current = requestAnimationFrame(loop);

      const onTimeUpdate = () => {
        const elapsed = video!.currentTime - startTime;
        if (duration > 0) {
          setTrimProgress(Math.min(100, Math.round((elapsed / duration) * 100)));
        }
        if (video!.currentTime >= endTime || video!.ended) {
          video!.removeEventListener("timeupdate", onTimeUpdate);
          cancelAnimationFrame(rafId.current);
          if (trimRecorder.state !== "inactive") trimRecorder.stop();
        }
      };
      video.addEventListener("timeupdate", onTimeUpdate);
    } catch (err) {
      cleanup();
      console.error("Error trimming video:", err);
      showToast("Failed to trim video. Please try again.", "err");
    }
  };

  // ── downloadVideo ─────────────────────────────────────────────────────────
  const downloadVideo = () => {
    if (recordedUrl && recordedBlob) {
      const a = document.createElement("a");
      a.href = recordedUrl;
      // Use the blob's actual MIME type to determine extension
      const mimeType = recordedBlob.type || "video/webm";
      const extension = mimeType.includes("mp4") ? "mp4" : "webm";
      a.download = `screen-recording-${new Date().toISOString().replace(/:/g, "-")}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("Downloaded recording.webm");
    }
  };

  // ── shareVideo ────────────────────────────────────────────────────────────
  const shareVideo = async () => {
    if (!recordedBlob) return;
    try {
      const mimeType = recordedBlob.type || "video/webm";
      const extension = mimeType.includes("mp4") ? "mp4" : "webm";
      const file = new File([recordedBlob], `screen-recording.${extension}`, {
        type: mimeType,
      });
      await navigator.share({ files: [file], title: "Screen Recording" });
    } catch (err) {
      // AbortError = user dismissed the share sheet — not an error to surface.
      if ((err as DOMException)?.name === "AbortError") return;
      console.error("Error sharing:", err);
    }
  };

  // ── resetRecording ────────────────────────────────────────────────────────
  const resetRecording = () => {
    // Abort any in-flight trim so its onstop doesn't yank the user back to "stopped".
    if (isTrimmingRef.current && trimCleanupRef.current) {
      trimAbortedRef.current = true;
      trimCleanupRef.current();
    }
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordingState("idle");
    setRecordingTime(0);
    setTrimStart(0);
    setTrimEnd(100);
    setVideoDuration(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setIsTrimmingProcessing(false);
    setTrimProgress(0);
    recordingStartedAtRef.current = 0;
    recordingEndedAtRef.current = 0;
    recordedDurationSecRef.current = 0;
  };

  // ─── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="page">
      <TopBar />

      <main className="container" style={{ flex: 1 }}>
        <section className="hero">
          <h1 className="hero-title">
            Record your screen. <span className="accent">Free.</span>
          </h1>
          <p className="hero-sub">
            No downloads, no sign-ups. Click record, trim, share. Everything runs locally.
          </p>

          <Stage state={recordingState}>
            {recordingState === "idle" && (
              <IdleView onStart={startRecording} />
            )}

            {recordingState === "recording" && (
              <RecordingView
                elapsed={recordingTime}
                onStop={stopRecording}
                previewVideoRef={previewVideoRef}
              />
            )}

            {recordingState === "stopped" && recordedUrl && (
              <PreviewView
                recordedUrl={recordedUrl}
                videoRef={videoRef}
                onTrim={() => setRecordingState("trimming")}
                onDownload={downloadVideo}
                onShare={shareVideo}
                onRecordNew={resetRecording}
                canShareFiles={canShareFiles}
              />
            )}

            {recordingState === "trimming" && recordedUrl && (
              <TrimView
                recordedUrl={recordedUrl}
                videoDuration={videoDuration}
                trimVideoRef={trimVideoRef}
                trimStart={trimStart}
                trimEnd={trimEnd}
                onTrimStartChange={setTrimStart}
                onTrimEndChange={setTrimEnd}
                currentTime={currentTime}
                isPlaying={isPlaying}
                onTogglePlay={togglePlay}
                onApply={handleTrim}
                onCancel={() => {
                  setRecordingState("stopped");
                  setTrimStart(0);
                  setTrimEnd(100);
                }}
                isTrimmingProcessing={isTrimmingProcessing}
                trimProgress={trimProgress}
                waveform={waveform}
                onLoadedMetadata={handleTrimVideoLoaded}
                onTimeUpdate={handleTimeUpdate}
                onEnded={() => setIsPlaying(false)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
              />
            )}

            {recordingState === "error" && (
              <ErrorView
                kind={errorKind}
                onRetry={() => { setRecordingState("idle"); startRecording(); }}
                onDismiss={() => setRecordingState("idle")}
              />
            )}
          </Stage>


          {recordingState === "idle" && (
            <p style={{ marginTop: 14, color: "var(--comment)", fontSize: 12 }}>
              runs locally · no upload · no watermark
            </p>
          )}
        </section>

        {/* Marketing sections — only shown in idle state */}
        {recordingState === "idle" && (
          <>
            <section id="how" className="section">
              <h2>How it works</h2>
              <div className="steps">
                {[
                  { t: "Click record", d: "Hit the record button and pick what you want to capture." },
                  { t: "Capture your screen", d: "Record your entire screen, a window, or a browser tab." },
                  { t: "Trim & share", d: "Edit your recording and download or share it instantly." },
                ].map((s, i) => (
                  <div className="step" key={i}>
                    <div className="num">{String(i + 1).padStart(2, "0")}</div>
                    <div>
                      <h3>{s.t}</h3>
                      <p>{s.d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section id="features" className="section">
              <h2>Features</h2>
              <div className="features">
                {[
                  { l: "free", h: "100% free", p: "No paywalls, no premium tier, no nonsense." },
                  { l: "no install", h: "Browser-based", p: "Works directly in Chrome, Edge, and Firefox." },
                  { l: "quality", h: "Full HD output", p: "Crystal-clear 1080p screen recordings." },
                  { l: "audio", h: "System + mic audio", p: "Capture tab audio and your microphone together." },
                  { l: "edit", h: "Instant trimming", p: "Cut the start and end without leaving the page." },
                  { l: "private", h: "Local only", p: "Recordings stay on your device. We never see them." },
                ].map((f, i) => (
                  <div className="feature" key={i}>
                    <div className="label"><span className="check">✓</span> {f.l}</div>
                    <h3>{f.h}</h3>
                    <p>{f.p}</p>
                  </div>
                ))}
              </div>
            </section>

            <section id="faq" className="section">
              <h2>Frequently asked</h2>
              <div className="faq">
                {[
                  { q: "Is this screen recorder really free?", a: "Yes. No hidden fees, no watermark, no account required. It's free because it runs entirely in your browser." },
                  { q: "Do I need to install anything?", a: "No. Everything works directly in your web browser via the standard Screen Capture API." },
                  { q: "What can I record?", a: "Your entire screen, a specific application window, or a single browser tab. Audio capture is supported on tabs." },
                  { q: "Where are my recordings stored?", a: "Locally, in your browser's memory. Nothing is uploaded to a server. Close the tab and the recording is gone unless you've downloaded it." },
                  { q: "What format do recordings download as?", a: "WebM (VP8 or VP9 video, Opus audio). It plays in any modern browser and most video editors." },
                ].map((f, i) => (
                  <details key={i} open={i === 0}>
                    <summary><span className="marker">▸</span> {f.q}</summary>
                    <div className="answer">{f.a}</div>
                  </details>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <footer>
        <div className="container row">
          <span>© 2026 badfd explorations · recorder</span>
          <span className="spacer" />
          <a href="https://github.com/ebadfd/sr-web" target="_blank" rel="noopener noreferrer">github</a>
          <a href="https://ebadfd.tech/privacy-policy" target="_blank" rel="noopener noreferrer">privacy</a>
          <a href="https://ebadfd.tech/contact" target="_blank" rel="noopener noreferrer">contact</a>
          <span className="dim">v0.4.2</span>
        </div>
      </footer>

      {/* Toast notification */}
      {toast && (
        <div className="toast">
          <span className="ok">●</span> {toast.msg}
        </div>
      )}

      {/* Sponsored ad — dismissible, persisted in localStorage */}
      <AdCard />
    </div>
  );
}
