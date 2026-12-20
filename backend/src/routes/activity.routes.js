import { Router } from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import { requireTenant } from "../middleware/tenant.middleware.js";
import { getTenantActivity } from "../controllers/activity.controller.js";

const router = Router();

router.use(authMiddleware, requireTenant);
router.get("/", getTenantActivity);

export default router;
