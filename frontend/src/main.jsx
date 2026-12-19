
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";

import App from "./App.jsx";
import SharedDocument from "./SharedDocument.jsx";

const isSharedPage = window.location.pathname.startsWith("/share/");

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {isSharedPage ? <SharedDocument /> : <App />}
  </StrictMode>
);
