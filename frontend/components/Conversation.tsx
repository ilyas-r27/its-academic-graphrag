"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import BotAnswer from "./BotAnswer";
import BotAvatar from "./BotAvatar";
import type { Turn } from "./turn";
import styles from "./chat.module.css";

const SUGGESTIONS = [
  "Syarat cuti akademik",
  "Batas masa studi S1",
  "Evaluasi studi tahun pertama",
  "Syarat yudisium",
  "Aturan her-registrasi",
];

interface Props {
  turns: Turn[];
  loading: boolean;
  onAsk: (question: string) => void;
  onRetry: (turn: Turn) => void;
  onOpenPasal: (nomor: string) => void;
  onOpenGraph: (ids: string[]) => void;
}

function BotRow({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.botRow}>
      <BotAvatar size={34} />
      {children}
    </div>
  );
}

export default function Conversation({ turns, loading, onAsk, onRetry, onOpenPasal, onOpenGraph }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const last = turns[turns.length - 1];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns.length, last?.status]);

  return (
    <>
      <div className={styles.messages} aria-live="polite">
        <BotRow>
          <div className={styles.botBubble}>
            <p className={styles.botText}>
              Halo! Saya asisten Peraturan Akademik ITS. Tanyakan soal beban SKS, IPK, cuti akademik, evaluasi
              studi, hingga syarat kelulusan.
            </p>
          </div>
        </BotRow>

        {turns.map((turn) => (
          <div key={turn.id} className={styles.turn}>
            <div className={styles.userRow}>
              <p className={styles.userBubble}>{turn.question}</p>
            </div>
            <BotRow>
              {turn.status === "loading" && (
                <div className={styles.botBubble} aria-label="Asisten sedang menelusuri peraturan">
                  <Image className={styles.typing} src="/brand/typing.svg" alt="" width={40} height={20} />
                </div>
              )}
              {turn.status === "error" && (
                <div className={`${styles.botBubble} ${styles.errorBubble}`} role="alert">
                  <p className={styles.botText}>{turn.error}</p>
                  <button type="button" className={styles.pillButton} onClick={() => onRetry(turn)} disabled={loading}>
                    Kirim ulang
                  </button>
                </div>
              )}
              {turn.status === "done" && turn.result && (
                <BotAnswer turn={turn} result={turn.result} onOpenPasal={onOpenPasal} onOpenGraph={onOpenGraph} />
              )}
            </BotRow>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className={styles.suggestions}>
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className={styles.suggestion} onClick={() => onAsk(s)} disabled={loading}>
            {s}
          </button>
        ))}
      </div>
    </>
  );
}
