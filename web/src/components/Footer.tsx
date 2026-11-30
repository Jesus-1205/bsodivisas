import { AUTHOR_NAME, AUTHOR_PORTFOLIO_URL } from "../config";
import type { UseInstallPromptResult } from "../hooks/useInstallPrompt";

interface FooterProps {
  install?: UseInstallPromptResult;
}

export function Footer({ install }: FooterProps) {
  const isInstalled = install?.isInstalled ?? false;
  const platformHint = install?.platformHint ?? "manual";
  const promptInstall = install?.promptInstall ?? (() => {});

  return (
    <footer style={{ marginTop: "auto", padding: "16px 0 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--text-dim)" }}>
      {!isInstalled && (
        <button
          type="button"
          className="btn"
          onClick={promptInstall}
          style={{ fontSize: "13px", height: "36px", padding: "0 12px", color: "var(--emerald)" }}
        >
          {platformHint === "ios" ? "Cómo instalar en iOS" : "Instalar app"}
        </button>
      )}
      <p style={{ margin: 0 }}>
        Hecho por{" "}
        <a
          href={AUTHOR_PORTFOLIO_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "var(--text-muted)", textDecoration: "underline" }}
        >
          {AUTHOR_NAME}
        </a>
      </p>
    </footer>
  );
}
