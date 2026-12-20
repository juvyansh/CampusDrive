import mongoose from "mongoose";
import Tenant from "../models/Tenant.js";
import TenantMember from "../models/TenantMember.js";

// Verify that the authenticated user belongs to the selected tenant.
export const requireTenant = async (req, res, next) => {
  try {
    const tenantId = req.headers["x-tenant-id"];

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: "Please select a workspace."
      });
    }

    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID."
      });
    }

    const [tenant, membership] = await Promise.all([
      Tenant.findOne({
        _id: tenantId,
        is_active: true
      }).select("_id name quota_bytes"),

      TenantMember.findOne({
        tenant: tenantId,
        user: req.user.id
      }).select("role")
    ]);

    if (!tenant || !membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace."
      });
    }

    req.tenant = {
      id: tenant._id.toString(),
      name: tenant.name,
      quota_bytes: tenant.quota_bytes,
      role: membership.role
    };

    next();
  } catch (error) {
    console.error("Tenant verification error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Workspace verification failed."
    });
  }
};

// Restrict an operation to workspace owners.
export const requireTenantOwner = (req, res, next) => {
  if (!req.tenant || req.tenant.role !== "owner") {
    return res.status(403).json({
      success: false,
      message: "Only workspace owners can perform this action."
    });
  }

  next();
};
