import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import { requireTenant } from "../middleware/tenant.middleware.js";
import { uploadSingleFile } from "../middleware/upload.middleware.js";

import {
  uploadNewVersion,
  getDocumentVersions,
  restoreDocumentVersion
} from "../controllers/version.controller.js";

const router = Router();

router.use(authMiddleware, requireTenant);

router.post(
  "/:id",
  uploadSingleFile,
  uploadNewVersion
);

router.get(
  "/:id",
  getDocumentVersions
);

router.post(
  "/:id/restore/:versionNumber",
  restoreDocumentVersion
);

export default router;
