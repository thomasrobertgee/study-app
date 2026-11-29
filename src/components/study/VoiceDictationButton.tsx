"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface VoiceDictationButtonProps {
  disabled?: boolean;
  onTranscript: (text: string) => void;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function VoiceDictationButton({
  disabled = false,
  onTranscript,
}: VoiceDictationButtonProps) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    setSupported(getSpeechRecognitionConstructor() !== null);
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  function toggleListening() {
    if (disabled) {
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      setStatusNote(null);
      return;
    }

    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      setStatusNote("Voice dictation is not supported in this browser.");
      return;
    }

    setStatusNote(null);
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-AU";

    recognition.onresult = (event) => {
      const chunks: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal && result[0]?.transcript) {
          chunks.push(result[0].transcript.trim());
        }
      }
      if (chunks.length > 0) {
        onTranscript(chunks.join(" "));
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === "not-allowed") {
        setStatusNote("Microphone permission denied.");
      } else if (event.error !== "aborted") {
        setStatusNote(`Dictation stopped (${event.error}).`);
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setStatusNote("Could not start microphone dictation.");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={disabled || !supported}
        onClick={toggleListening}
        title={
          supported
            ? listening
              ? "Stop voice dictation"
              : "Dictate answer using microphone"
            : "Web Speech API not supported in this browser"
        }
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
          listening
            ? "border-signal bg-signal-muted/50 text-white"
            : "border-surface-700 bg-surface-850 text-ink-secondary hover:text-ink-primary"
        } disabled:cursor-not-allowed disabled:opacity-45`}
      >
        {listening ? (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-signal" />
            <MicOff className="h-3.5 w-3.5 text-signal" />
            <span>Stop Dictation</span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5" />
            <span>{supported ? "Voice Input" : "Mic Unavailable"}</span>
          </>
        )}
      </button>
      {statusNote && (
        <span className="text-[11px] text-amber-alert">{statusNote}</span>
      )}
    </div>
  );
}
