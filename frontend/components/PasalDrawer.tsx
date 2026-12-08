"use client";

import { useEffect, useState } from "react";
import { ApiError, getPasal } from "@/lib/api";
import type { PasalDetail } from "@/lib/types";
import { useModal } from "./useModal";
import styles from "./panels.module.css";

interface Props {
  nomor: string | null;
  onNavigate: (nomor: string) => void;
  onClose: () => void;
}

type State = { nomor: string; pasal?: PasalDetail; error?: string };

function PasalLinks({ label, items, onNavigate }: { label: string; items: string[]; onNavigate: (n: string) => void }) {
  if (items.length === 0) return null;
  return (
    <div className={styles.linkGroup}>
      <p className={styles.linkLabel}>{label}</p>
      <div className={styles.linkRow}>
        {items.map((n) => (
          <button key={n} type="button" className={styles.linkChip} onClick={() => onNavigate(n)}>
            Pasal {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function PasalDrawer({ nomor, onNavigate, onClose }: Props) {
  const dialog = useModal(nomor !== null, onClose);
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (nomor === null) return;
    let active = true;
    getPasal(nomor)
      .then((pasal) => active && setState({ nomor, pasal }))
      .catch((err) => active && setState({ nomor, error: err instanceof ApiError ? err.message : "Pasal gagal dimuat." }));
    return () => {
      active = false;
    };
  }, [nomor]);

  const current = state?.nomor === nomor ? state : null;
  const pasal = current?.pasal;

  return (
    <dialog {...dialog} className={styles.drawer} aria-labelledby="pasal-title">
      <div className={styles.drawerHead}>
        <div>
          <p className={styles.drawerEyebrow}>
            {pasal ? `BAB ${pasal.bab.nomor} · ${pasal.bab.judul}` : "Peraturan Akademik ITS"}
          </p>
          <h2 id="pasal-title" className={styles.drawerTitle}>
            Pasal {nomor}
          </h2>
          {pasal?.bagian_judul && <p className={styles.drawerSub}>Bagian {pasal.bagian_judul}</p>}
        </div>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Tutup panel pasal">
          ×
        </button>
      </div>

      <div className={styles.drawerBody}>
        {!current && <p className={styles.muted}>Memuat isi pasal…</p>}
        {current?.error && (
          <p className={styles.errorText} role="alert">
            {current.error}
          </p>
        )}
        {pasal && (
          <>
            {pasal.ayat.length > 0 ? (
              <ol className={styles.ayatList}>
                {pasal.ayat.map((a) => (
                  <li key={a.id} className={styles.ayat}>
                    <span className={styles.ayatNo}>({a.nomor})</span>
                    <p className={styles.ayatText}>{a.isi}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.ayatText}>{pasal.isi}</p>
            )}
            <PasalLinks label="Merujuk ke" items={pasal.merujuk_ke} onNavigate={onNavigate} />
            <PasalLinks label="Dirujuk oleh" items={pasal.dirujuk_oleh} onNavigate={onNavigate} />
            {pasal.konsep.length > 0 && (
              <div className={styles.linkGroup}>
                <p className={styles.linkLabel}>Konsep yang diatur</p>
                <div className={styles.linkRow}>
                  {pasal.konsep.map((k) => (
                    <span key={k} className={styles.conceptChip}>
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
