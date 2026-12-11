import BotAvatar from "./BotAvatar";
import styles from "./chat.module.css";

const STARTERS = [
  { topic: "BEBAN STUDI", question: "Berapa SKS maksimal jika IPS saya 2,40?" },
  { topic: "CUTI AKADEMIK", question: "Apa syarat mengajukan cuti akademik?" },
  { topic: "MASA STUDI", question: "Berapa lama batas maksimal masa studi S1?" },
  { topic: "KELULUSAN", question: "Apa saja syarat untuk mengikuti yudisium?" },
];

export default function Welcome({ onAsk }: { onAsk: (question: string) => void }) {
  return (
    <div className={styles.welcome}>
      <div className={styles.welcomeIntro}>
        <BotAvatar size={80} />
        <h2 className={styles.welcomeTitle}>Mau tanya aturan akademik apa?</h2>
        <p className={styles.welcomeText}>
          Jawaban ditelusuri dari knowledge graph Peraturan Akademik ITS, dan aturan pasti seperti batas SKS
          atau IPK dihitung oleh rule engine.
        </p>
      </div>
      <ul className={styles.starters}>
        {STARTERS.map((s) => (
          <li key={s.topic}>
            <button type="button" className={styles.starter} onClick={() => onAsk(s.question)}>
              <span className={styles.starterTopic}>{s.topic}</span>
              <span className={styles.starterQuestion}>{s.question}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
