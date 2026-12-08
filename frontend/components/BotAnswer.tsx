"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatIps, shortCitation } from "@/lib/citations";
import type { AskResponse, Source } from "@/lib/types";
import type { Turn } from "./turn";
import styles from "./answer.module.css";

interface Props {
  turn: Turn;
  result: AskResponse;
  onOpenPasal: (nomor: string) => void;
  onOpenGraph: (ids: string[]) => void;
}

const DOC_NAME = "Peraturan Akademik ITS";

function nomorFromId(id: string): string {
  return id.match(/:P(\d+[A-Z]?)$/)?.[1] ?? id;
}

function Node({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  if (!onClick) return <span className={styles.node}>{children}</span>;
  return (
    <button type="button" className={`${styles.node} ${styles.nodeLink}`} onClick={onClick}>
      {children}
    </button>
  );
}

function Edge({ label }: { label: string }) {
  return <span className={styles.edge}>— {label} —</span>;
}

/** How retrieval reached a source pasal, in graph terms. */
function SourcePath({ source, onOpenPasal }: { source: Source; onOpenPasal: (nomor: string) => void }) {
  const target = <Node onClick={() => onOpenPasal(source.nomor)}>Pasal {source.nomor}</Node>;
  if (source.sumber === "vector") {
    const score = source.score === null ? "" : ` ${source.score.toFixed(2).replace(".", ",")}`;
    return (
      <>
        <Node>Pertanyaan</Node>
        <Edge label={`MIRIP${score}`} />
        {target}
      </>
    );
  }
  const from = source.dari ? nomorFromId(source.dari) : "?";
  return (
    <>
      <Node onClick={() => onOpenPasal(from)}>Pasal {from}</Node>
      <Edge label={source.sumber === "rujukan" ? "MERUJUK_KE" : "KONSEP_SAMA"} />
      {target}
    </>
  );
}

export default function BotAnswer({ turn, result, onOpenPasal, onOpenGraph }: Props) {
  const [copied, setCopied] = useState(false);
  const cited = result.sources.filter((s) => s.dikutip);
  const others = result.sources.filter((s) => !s.dikutip);
  const rule = turn.rule;
  const ruleCitation = rule ? shortCitation(rule.sumber) : "";
  const ruleNomor = ruleCitation.match(/\d+[A-Z]?/)?.[0];

  const copy = async () => {
    const parts = [rule ? `Maksimal ${rule.max_sks} SKS (${rule.sumber}).` : "", result.answer];
    await navigator.clipboard.writeText(parts.filter(Boolean).join("\n\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={styles.bubble}>
      {rule && (
        <div className={styles.verdict}>
          <div className={styles.verdictCopy}>
            <p className={styles.verdictLabel}>RULE ENGINE · HASIL DETERMINISTIK</p>
            <p className={styles.verdictValue}>Maksimal {rule.max_sks} SKS</p>
            <p className={styles.verdictNote}>
              {rule.sumber}. {rule.catatan}
            </p>
          </div>
          <span className={styles.badge} title="Dihitung oleh rule engine Z3, bukan LLM">
            ✓ Pasti
          </span>
        </div>
      )}

      <div className={styles.reply}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.answer}</ReactMarkdown>
      </div>

      {result.error && (
        <p className={styles.warning} role="note">
          Text2Cypher gagal: {result.error}
        </p>
      )}

      {result.cypher && (
        <details className={styles.collapsible}>
          <summary>Query Cypher yang ditulis LLM</summary>
          <pre className={styles.code}>
            <code>{result.cypher}</code>
          </pre>
        </details>
      )}

      {(rule || cited.length > 0) && (
        <div className={styles.reasoning}>
          <p className={styles.sectionLabel}>JALUR PENALARAN DI KNOWLEDGE GRAPH</p>
          {rule && turn.ips != null && (
            <div className={styles.path}>
              <Node>IPS {formatIps(turn.ips)}</Node>
              <Edge label="MENENTUKAN" />
              <Node>Beban Studi</Node>
              <Edge label="DIATUR_OLEH" />
              <Node onClick={ruleNomor ? () => onOpenPasal(ruleNomor) : undefined}>{ruleCitation}</Node>
            </div>
          )}
          {cited.map((s) => (
            <div key={s.id} className={styles.path}>
              <SourcePath source={s} onOpenPasal={onOpenPasal} />
            </div>
          ))}
        </div>
      )}

      {result.sources.length > 0 && (
        <div className={styles.citations}>
          {cited.map((s) => (
            <button key={s.id} type="button" className={styles.chip} onClick={() => onOpenPasal(s.nomor)}>
              Sumber: {DOC_NAME} · Pasal {s.nomor}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.chip} ${styles.chipAccent}`}
            onClick={() => onOpenGraph(result.sources.map((s) => s.id))}
          >
            Lihat subgraf ›
          </button>
        </div>
      )}

      {others.length > 0 && (
        <details className={styles.collapsible}>
          <summary>Pasal lain yang diambil ({others.length})</summary>
          <ul className={styles.otherList}>
            {others.map((s) => (
              <li key={s.id}>
                <button type="button" className={styles.otherItem} onClick={() => onOpenPasal(s.nomor)}>
                  <span className={styles.otherTitle}>Pasal {s.nomor}</span>
                  <span className={styles.otherMeta}>
                    {s.sumber === "vector" ? `kemiripan ${s.score?.toFixed(2) ?? "-"}` : `lewat ${s.sumber}`}
                  </span>
                  <span className={styles.otherExcerpt}>{s.isi}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.outlineChip} onClick={copy}>
          {copied ? "Jawaban tersalin" : "Salin jawaban"}
        </button>
        <span className={styles.meta}>
          Mode {result.mode} · {(result.elapsed_ms / 1000).toFixed(1).replace(".", ",")} detik
        </span>
      </div>
    </div>
  );
}
