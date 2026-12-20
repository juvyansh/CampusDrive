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

import { createShareLink } from "../controllers/share.controller.js";

const router = Router();

router.use(authMiddleware, requireTenant);

router.post("/", uploadSingleFile, uploadDocument);
router.get("/", getMyDocuments);
router.post("/:id/share", createShareLink);
router.get("/:id/download", getDocumentDownloadUrl);
router.delete("/:id", deleteDocument);

export default router;
