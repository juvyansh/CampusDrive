
import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import { uploadSingleFile } from "../middleware/upload.middleware.js";

import {
  uploadDocument,
  getMyDocuments,
  deleteDocument
} from "../controllers/document.controller.js";

import {
  getStorageUsage
} from "../controllers/storage.controller.js";

const router = Router();

// Upload document
router.post(
  "/upload",
  authMiddleware,
  uploadSingleFile,
  uploadDocument
);

// Get storage usage
router.get(
  "/storage/usage",
  authMiddleware,
  getStorageUsage
);

// Get all documents
router.get(
  "/",
  authMiddleware,
  getMyDocuments
);

// Delete document
router.delete(
  "/:id",
  authMiddleware,
  deleteDocument
);

export default router;
