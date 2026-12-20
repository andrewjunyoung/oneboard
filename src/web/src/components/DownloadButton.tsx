import type { JSX } from "react";
import styles from "./DownloadButton.module.css";

const CIRCLE_PATH = [
  "M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12",
  "C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z",
].join("");

interface DownloadButtonProps {
  file: string;
  label: string;
}

async function download(file: string): Promise<void> {
  const response = await fetch(`/${file}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = file;
  link.click();
  URL.revokeObjectURL(url);
}

export default function DownloadButton({ file, label }: DownloadButtonProps): JSX.Element {
  return (
    <button type="button" className={styles.downloadButton} onClick={() => download(file)}>
      <span className={styles.buttonText}>{label}</span>
      <span className={styles.buttonIcon}>
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M12 16L12 8M12 16L8 12M12 16L16 12"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d={CIRCLE_PATH} stroke="currentColor" strokeWidth="2" />
        </svg>
      </span>
    </button>
  );
}
