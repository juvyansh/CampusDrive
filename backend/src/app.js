import versionRoutes from "./routes/version.routes.js";
import shareRoutes from "./routes/share.routes.js";
import documentRoutes from "./routes/document.routes.js";
import authRoutes from "./routes/auth.routes.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { config } from "./config/config.js";
import healthRoutes from "./routes/health.routes.js";

const app = express();

// Security headers
app.use(helmet());

// Frontend connection
app.use(cors({
  origin: config.FRONTEND_URL
}));

// JSON request handling
app.use(express.json({ limit: "1mb" }));

// Health-check API
app.use("/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/share", shareRoutes);
app.use("/api/versions", versionRoutes);

// Root API
app.get("/", (req, res) => {
  res.json({
    message: "CampusDrive API is running",
    problem: config.PROBLEM_NUMBER
  });
});

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);

  res.status(err.status || 500).json({
    success: false,
    message: err.status
      ? err.message
      : "Internal server error"
  });
});

export default app;
