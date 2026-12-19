

import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";

import {
  createShareLink,
  accessSharedDocument,
  revokeShareLink
} from "../controllers/share.controller.js";

const router = Router();

// Create a sharing link
router.post(
  "/:id",
  authMiddleware,
  createShareLink
);

// Access a shared document
router.get(
  "/:token",
  accessSharedDocument
);

// Revoke a sharing link
router.delete(
  "/:id",
  authMiddleware,
  revokeShareLink
);

export default router;
