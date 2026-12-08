"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import type { Mode } from "@/lib/types";
import styles from "./chat.module.css";

const MODES: { value: Mode; label: string }[] = [
  { value: "hybrid", label: "Hybrid" },
  { value: "vector", label: "Vector" },
  { value: "cypher", label: "Cypher" },
];

interface Props {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  disabled: boolean;
  onSend: (question: string) => void;
}

export default function Composer({ mode, onModeChange, disabled, onSend }: Props) {
  const [text, setText] = useState("");
  const tooShort = text.trim().length < 3;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (disabled || tooShort) return;
    onSend(text);
    setText("");
  };

  return (
    <form className={styles.composer} onSubmit={submit}>
      <div className={styles.inputBar}>
        <label htmlFor="question" className="visually-hidden">
          Pertanyaan
        </label>
        <input
          id="question"
          className={styles.input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tanyakan peraturan akademik ITS…"
          maxLength={500}
          autoComplete="off"
        />
        <label htmlFor="mode" className="visually-hidden">
          Mode retrieval
        </label>
        <select
          id="mode"
          className={styles.modeSelect}
          value={mode}
          onChange={(e) => onModeChange(e.target.value as Mode)}
          title="Mode retrieval"
        >
          {MODES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <button type="submit" className={styles.send} disabled={disabled || tooShort} aria-label="Kirim pertanyaan">
          <Image src="/brand/send.svg" alt="" width={46} height={46} />
        </button>
      </div>
      <p className={styles.notice}>
        <Image src="/brand/notice-dot.svg" alt="" width={6} height={6} />
        <span>
          Percakapan tidak disimpan dan akan hilang saat halaman di-refresh atau ditutup. · Untuk keputusan
          resmi, rujuk dokumen peraturan asli.
        </span>
      </p>
    </form>
  );
}
