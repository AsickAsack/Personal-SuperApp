import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { openStorage } from "./data";
import { DEFAULT_SPACE } from "./data/spaces";
import "./index.css";

const root = createRoot(document.getElementById("root")!);

openStorage().then(
  (storage) =>
    root.render(
      <StrictMode>
        <App repos={storage.openSpace(DEFAULT_SPACE)} />
      </StrictMode>,
    ),
  (error) =>
    root.render(
      <div className="p-6 text-sm">
        <p className="font-medium">저장소를 열지 못했습니다.</p>
        <pre className="mt-2 whitespace-pre-wrap text-muted-foreground">{String(error)}</pre>
      </div>,
    ),
);
