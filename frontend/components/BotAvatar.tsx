import Image from "next/image";
import styles from "./chat.module.css";

// Avatar sizes from Figma: 80 (welcome), 52 (header), 34 (message row). Ornament is ~58% of the circle.
const ORNAMENT: Record<number, number> = { 80: 46, 52: 30, 34: 20 };

export default function BotAvatar({ size }: { size: 80 | 52 | 34 }) {
  const ornament = ORNAMENT[size];
  return (
    <span className={styles.avatar} style={{ width: size, height: size }} aria-hidden="true">
      <Image src="/brand/ornament.png" alt="" width={ornament} height={ornament} />
    </span>
  );
}
