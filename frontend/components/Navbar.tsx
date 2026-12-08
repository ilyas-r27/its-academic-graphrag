import Image from "next/image";
import styles from "./shell.module.css";

export default function Navbar({ onOpenGraph }: { onOpenGraph: () => void }) {
  return (
    <header className={styles.navbar}>
      <div className={styles.brand}>
        <Image
          className={styles.navLogo}
          src="/brand/logo-its.png"
          alt="Institut Teknologi Sepuluh Nopember"
          width={226}
          height={54}
          preload
        />
        <span className={styles.brandDivider} aria-hidden="true" />
        <div className={styles.projectName}>
          <p className={styles.projectTitle}>GraphRAG Peraturan Akademik</p>
          <p className={styles.projectSub}>Final Project RSBP</p>
        </div>
      </div>
      <button type="button" className={styles.primaryButton} onClick={onOpenGraph}>
        Lihat Knowledge Graph
      </button>
    </header>
  );
}
