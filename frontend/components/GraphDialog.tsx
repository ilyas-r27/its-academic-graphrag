"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ApiError, getGraph } from "@/lib/api";
import type { GraphData } from "@/lib/types";
import { NODE_COLORS } from "./graphColors";
import { useModal } from "./useModal";
import styles from "./panels.module.css";

// react-force-graph reads `window` when imported, so it only loads in the browser.
const ForceGraph = dynamic(() => import("./ForceGraph"), {
  ssr: false,
  loading: () => <p className={styles.muted}>Menyiapkan visualisasi…</p>,
});

interface Props {
  /** null = closed, [] = open without an answer yet. */
  ids: string[] | null;
  onClose: () => void;
  onOpenPasal: (nomor: string) => void;
}

type State = { key: string; data?: GraphData; error?: string };

export default function GraphDialog({ ids, onClose, onOpenPasal }: Props) {
  const dialog = useModal(ids !== null, onClose);
  const [state, setState] = useState<State | null>(null);
  const key = ids?.join(",") ?? "";

  useEffect(() => {
    if (!key) return;
    let active = true;
    getGraph(key.split(","))
      .then((data) => active && setState({ key, data }))
      .catch((err) => active && setState({ key, error: err instanceof ApiError ? err.message : "Subgraf gagal dimuat." }));
    return () => {
      active = false;
    };
  }, [key]);

  const current = state?.key === key ? state : null;

  return (
    <dialog {...dialog} className={styles.graphDialog} aria-labelledby="graph-title">
      <div className={styles.drawerHead}>
        <div>
          <h2 id="graph-title" className={styles.drawerTitle}>
            Subgraf jawaban
          </h2>
          <p className={styles.drawerSub}>
            Pasal yang diambil retrieval, bab induknya, rujukan satu langkah, dan konsep yang diatur. Klik pasal untuk
            membaca isinya.
          </p>
        </div>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Tutup subgraf">
          ×
        </button>
      </div>

      <ul className={styles.legend}>
        <li>
          <span className={styles.swatch} style={{ background: NODE_COLORS.requested }} /> Pasal sumber
        </li>
        <li>
          <span className={styles.swatch} style={{ background: NODE_COLORS.Pasal }} /> Pasal terkait
        </li>
        <li>
          <span className={styles.swatch} style={{ background: NODE_COLORS.Bab }} /> Bab
        </li>
        <li>
          <span className={styles.swatch} style={{ background: NODE_COLORS.Konsep }} /> Konsep
        </li>
      </ul>

      <div className={styles.graphArea}>
        {ids !== null && ids.length === 0 && (
          <p className={styles.muted}>Ajukan pertanyaan dulu. Subgraf dari pasal yang dipakai jawaban akan tampil di sini.</p>
        )}
        {key && !current && <p className={styles.muted}>Memuat subgraf…</p>}
        {current?.error && (
          <p className={styles.errorText} role="alert">
            {current.error}
          </p>
        )}
        {current?.data && <ForceGraph data={current.data} onOpenPasal={onOpenPasal} />}
      </div>
    </dialog>
  );
}
