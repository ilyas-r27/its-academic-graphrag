import Image from "next/image";
import BotAvatar from "./BotAvatar";
import styles from "./chat.module.css";

export type Connection = "checking" | "online" | "degraded" | "offline" | "demo";

const STATUS: Record<Connection, { label: string; dot: string }> = {
  checking: { label: "Memeriksa koneksi…", dot: styles.dotIdle },
  online: { label: "Online  ·  GraphRAG: Neo4j + LLM + Rule Engine", dot: "" },
  degraded: { label: "Terbatas  ·  Neo4j atau LLM belum siap", dot: styles.dotWarn },
  offline: { label: "Offline  ·  Backend tidak bisa dihubungi", dot: styles.dotDown },
  demo: { label: "Mode demo  ·  data contoh, backend belum terhubung", dot: styles.dotWarn },
};

interface Props {
  connection: Connection;
  canReset: boolean;
  onReset: () => void;
}

export default function ChatHeader({ connection, canReset, onReset }: Props) {
  const status = STATUS[connection];
  return (
    <div className={styles.header}>
      <div className={styles.identity}>
        <BotAvatar size={52} />
        <div className={styles.identityInfo}>
          <h1 className={styles.botName}>Asisten Peraturan Akademik ITS</h1>
          <p className={styles.status} role="status">
            {connection === "online" ? (
              <Image src="/brand/status-dot.svg" alt="" width={8} height={8} />
            ) : (
              <span className={`${styles.dot} ${status.dot}`} aria-hidden="true" />
            )}
            <span>{status.label}</span>
          </p>
        </div>
      </div>
      <div className={styles.headerActions}>
        <span className={styles.docChip}>Peraturan Akademik ITS</span>
        <button type="button" className={styles.ghostButton} onClick={onReset} disabled={!canReset}>
          Mulai ulang sesi
        </button>
      </div>
    </div>
  );
}
