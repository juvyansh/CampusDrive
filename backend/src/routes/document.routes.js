import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import { requireTenant } from "../middleware/tenant.middleware.js";
import { uploadSingleFile } from "../middleware/upload.middleware.js";

import {
  uploadDocument,
  getMyDocuments,
  deleteDocument,
  getDocumentDownloadUrl
} from "../controllers/document.controller.js";

import { getStorageUsage } from "../controllers/storage.controller.js";

const router = Router();

router.use(authMiddleware, requireTenant);

router.post("/upload", uploadSingleFile, uploadDocument);
router.get("/storage/usage", getStorageUsage);
router.get("/:id/download", getDocumentDownloadUrl);
router.get("/", getMyDocuments);
router.delete("/:id", deleteDocument);

export default router;
