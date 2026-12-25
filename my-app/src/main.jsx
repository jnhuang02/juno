import * as React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ThemeProvider } from "./ThemeContext";
import "./index.css";

// create a root using React 18+/19 API
// Old links used hash routing (/#/project/x). Rewrite them to the clean path
// before the router reads the URL, so shared links keep working.
if (window.location.hash.startsWith("#/")) {
  window.history.replaceState(null, "", window.location.hash.slice(1));
}

const rootElement = document.getElementById("root");
// (optional guard) if (!rootElement) throw new Error('Root element #root not found');

createRoot(rootElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);