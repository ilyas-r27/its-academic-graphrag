import Image from "next/image";
import styles from "./shell.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerLogo}>
        <Image src="/brand/logo-its.png" alt="Institut Teknologi Sepuluh Nopember" width={200} height={48} />
      </div>
      <div className={styles.footerText}>
        <p className={styles.footerTitle}>GraphRAG Peraturan Akademik ITS · Final Project RSBP</p>
        <p className={styles.footerCopy}>© 2026 Institut Teknologi Sepuluh Nopember · Advancing Humanity</p>
      </div>
    </footer>
  );
}
