import { Router } from "express";
import { getStorageUsage } from "../controllers/storage.controller.js";

import authMiddleware from "../middleware/auth.middleware.js";
import {
  requireTenant,
  requireTenantOwner
} from "../middleware/tenant.middleware.js";

import {
  createTenant,
  joinTenant,
  getMyTenants,
  getTenantMembers,
  removeTenantMember,
  regenerateInviteCode
} from "../controllers/tenant.controller.js";

const router = Router();

router.use(authMiddleware);

router.post("/", createTenant);
router.post("/join", joinTenant);
router.get("/", getMyTenants);

router.get("/:id/usage", requireTenant, (req, res, next) => {
  if (String(req.params.id) !== String(req.tenant.id)) {
    return res.status(404).json({
      success: false,
      message: "Workspace not found"
    });
  }
  return getStorageUsage(req, res, next);
});


router.get(
  "/members",
  requireTenant,
  getTenantMembers
);

router.delete(
  "/members/:userId",
  requireTenant,
  requireTenantOwner,
  removeTenantMember
);

router.post(
  "/invite-code/regenerate",
  requireTenant,
  requireTenantOwner,
  regenerateInviteCode
);

export default router;
