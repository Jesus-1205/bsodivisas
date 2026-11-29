import { AUTHOR_NAME, AUTHOR_GITHUB_URL } from "../config";
import type { UseInstallPromptResult } from "../hooks/useInstallPrompt";

interface FooterProps {
  install: UseInstallPromptResult;
}

export function Footer({ install }: FooterProps) {
  return (
    <footer className="app-footer">
      {!install.isInstalled && (
        <button type="button" className="install-btn" onClick={install.promptInstall}>
          {install.platformHint === "ios" ? "Cómo instalar en iOS" : "Instalar app"}
        </button>
      )}
      <p>
        Hecho por <a href={AUTHOR_GITHUB_URL} className="author-link" target="_blank" rel="noopener noreferrer">{AUTHOR_NAME}</a>
      </p>
    </footer>
  );
}
