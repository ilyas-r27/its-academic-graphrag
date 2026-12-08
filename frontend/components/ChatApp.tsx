"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, ask, getHealth, getMaxSks, isDemo } from "@/lib/api";
import { ipsFromQuestion } from "@/lib/citations";
import type { Health, Mode } from "@/lib/types";
import type { Turn } from "./turn";
import ChatHeader, { type Connection } from "./ChatHeader";
import Composer from "./Composer";
import Conversation from "./Conversation";
import Footer from "./Footer";
import GraphDialog from "./GraphDialog";
import Navbar from "./Navbar";
import PasalDrawer from "./PasalDrawer";
import Welcome from "./Welcome";
import styles from "./shell.module.css";

function connectionFrom(health: Health | null, failed: boolean): Connection {
  if (isDemo) return "demo";
  if (failed) return "offline";
  if (!health) return "checking";
  return health.status === "ok" ? "online" : "degraded";
}

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Terjadi kesalahan yang tidak terduga. Coba kirim ulang pertanyaannya.";
}

export default function ChatApp() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [mode, setMode] = useState<Mode>("hybrid");
  const [health, setHealth] = useState<Health | null>(null);
  const [healthFailed, setHealthFailed] = useState(false);
  const [openPasal, setOpenPasal] = useState<string | null>(null);
  const [graphIds, setGraphIds] = useState<string[] | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setHealthFailed(true));
  }, []);

  const loading = turns.some((t) => t.status === "loading");

  const updateTurn = (id: string, patch: Partial<Turn>) =>
    setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const send = useCallback(
    async (question: string, askMode: Mode = mode) => {
      const text = question.trim();
      if (text.length < 3 || inFlight.current) return;

      const id = crypto.randomUUID();
      const controller = new AbortController();
      inFlight.current = controller;
      setTurns((all) => [...all, { id, question: text, mode: askMode, status: "loading" }]);

      const ips = ipsFromQuestion(text);
      const rulePromise = ips === null ? null : getMaxSks(ips, controller.signal).catch(() => null);
      try {
        const [result, rule] = await Promise.all([
          ask({ question: text, mode: askMode }, controller.signal),
          rulePromise,
        ]);
        updateTurn(id, { status: "done", result, rule, ips });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        updateTurn(id, { status: "error", error: errorText(err) });
      } finally {
        if (inFlight.current === controller) inFlight.current = null;
      }
    },
    [mode],
  );

  const retry = (turn: Turn) => {
    setTurns((all) => all.filter((t) => t.id !== turn.id));
    send(turn.question, turn.mode);
  };

  const reset = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setTurns([]);
  };

  const lastIds = [...turns].reverse().find((t) => t.result?.sources.length)?.result?.sources.map((s) => s.id);

  return (
    <div className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true">
        <Image className={styles.glow} src="/brand/glow.png" alt="" width={1440} height={454} />
        <Image className={styles.ornamentTop} src="/brand/ornament.png" alt="" width={360} height={360} />
        <Image className={styles.ornamentBottom} src="/brand/ornament.png" alt="" width={280} height={280} />
      </div>

      <Navbar onOpenGraph={() => setGraphIds(lastIds ?? [])} />

      <main className={styles.main}>
        <section className={styles.chatbot} aria-label="Asisten Peraturan Akademik ITS">
          <ChatHeader connection={connectionFrom(health, healthFailed)} canReset={turns.length > 0} onReset={reset} />

          {turns.length === 0 ? (
            <Welcome onAsk={send} />
          ) : (
            <Conversation
              turns={turns}
              loading={loading}
              onAsk={send}
              onRetry={retry}
              onOpenPasal={setOpenPasal}
              onOpenGraph={setGraphIds}
            />
          )}

          <Composer mode={mode} onModeChange={setMode} disabled={loading} onSend={send} />
        </section>
      </main>

      <Footer />

      <PasalDrawer nomor={openPasal} onNavigate={setOpenPasal} onClose={() => setOpenPasal(null)} />
      <GraphDialog
        ids={graphIds}
        onClose={() => setGraphIds(null)}
        onOpenPasal={(nomor) => {
          setGraphIds(null);
          setOpenPasal(nomor);
        }}
      />
    </div>
  );
}
