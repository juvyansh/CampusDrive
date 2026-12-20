import express from "express";
import cors from "cors";
import helmet from "helmet";

import { config } from "./config/config.js";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import documentRoutes from "./routes/document.routes.js";
import filesRoutes from "./routes/files.routes.js";
import shareRoutes from "./routes/share.routes.js";
import versionRoutes from "./routes/version.routes.js";
import tenantRoutes from "./routes/tenant.routes.js";
import activityRoutes from "./routes/activity.routes.js";
import { accessSharedDocument } from "./controllers/share.controller.js";

const app = express();

app.use(helmet());

const allowedOrigins = new Set([
  config.FRONTEND_URL,
  "https://campus-drive-nu.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173"
].filter(Boolean));

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed by CampusDrive CORS policy"));
  },
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Tenant-ID"],
  maxAge: 86400
};

app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

app.use("/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/tenants", tenantRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/files", filesRoutes);
app.use("/api/share", shareRoutes);
app.use("/api/versions", versionRoutes);
app.use("/api/activity", activityRoutes);

// Required public share-link endpoint.
app.get("/s/:token", accessSharedDocument);

app.get("/", (req, res) => {
  res.json({
    message: "CampusDrive API is running",
    problem: config.PROBLEM_NUMBER
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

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
