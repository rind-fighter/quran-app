import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import ErrorBoundary from "./ErrorBoundary";
import { startOfflineQuran } from "./offlineQuran";
import { registerServiceWorker } from "./pwa";

void registerServiceWorker();

// The whole Quran is stored for offline reading without waiting to be asked.
startOfflineQuran();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
