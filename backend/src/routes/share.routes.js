import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import { requireTenant } from "../middleware/tenant.middleware.js";

import {
  createShareLink,
  accessSharedDocument,
  revokeShareLink
} from "../controllers/share.controller.js";

const router = Router();

// Creating and revoking links require workspace membership.
router.post("/:id", authMiddleware, requireTenant, createShareLink);
router.delete("/:id", authMiddleware, requireTenant, revokeShareLink);

// Accessing an existing valid public link does not require login.
router.get("/:token", accessSharedDocument);

export default router;
