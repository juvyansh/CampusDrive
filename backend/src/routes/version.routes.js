
import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import { uploadSingleFile } from "../middleware/upload.middleware.js";

import {
  uploadNewVersion,
  getDocumentVersions
} from "../controllers/version.controller.js";

const router = Router();

router.post(
  "/:id",
  authMiddleware,
  uploadSingleFile,
  uploadNewVersion
);

router.get(
  "/:id",
  authMiddleware,
  getDocumentVersions
);

export default router;
