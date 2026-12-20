import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import Tenant from "../models/Tenant.js";
import TenantMember from "../models/TenantMember.js";
import ActivityLog from "../models/ActivityLog.js";

const recordActivity = async (data) => {
  try {
    await ActivityLog.create(data);
  } catch (error) {
    console.error("Tenant activity log error:", error.message);
  }
};

// Create a workspace.
export const createTenant = async (req, res) => {
  let tenant;

  try {
    const name = String(req.body.name || "").trim();

    if (!name || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Workspace name is required and must be under 100 characters"
      });
    }

    tenant = await Tenant.create({
      name,
      invite_code: randomBytes(5).toString("hex").toUpperCase(),
      owner: req.user.id,
      quota_bytes: 15 * 1024 * 1024
    });

    await TenantMember.create({
      tenant: tenant._id,
      user: req.user.id,
      role: "owner"
    });

    await recordActivity({
      tenant: tenant._id,
      user: req.user.id,
      action: "invite",
      details: { event: "workspace_created" }
    });

    return res.status(201).json({
      success: true,
      message: "Workspace created successfully",
      tenant: {
        id: tenant._id,
        name: tenant.name,
        invite_code: tenant.invite_code,
        role: "owner",
        quota_bytes: tenant.quota_bytes
      }
    });
  } catch (error) {
    console.error("Create tenant error:", error.message);

    if (tenant?._id) {
      await TenantMember.deleteOne({
        tenant: tenant._id,
        user: req.user.id
      }).catch(() => {});

      await Tenant.deleteOne({
        _id: tenant._id
      }).catch(() => {});
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create workspace"
    });
  }
};


// Join using an invite code.
export const joinTenant = async (req, res) => {
  try {
    const inviteCode = String(req.body.invite_code || "")
      .trim()
      .toUpperCase();

    if (!inviteCode) {
      return res.status(400).json({
        success: false,
        message: "Invite code is required"
      });
    }

    const tenant = await Tenant.findOne({
      invite_code: inviteCode,
      is_active: true
    });

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Invalid invite code or inactive workspace"
      });
    }

    const existing = await TenantMember.findOne({
      tenant: tenant._id,
      user: req.user.id
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You are already a member of this workspace"
      });
    }

    await TenantMember.create({
      tenant: tenant._id,
      user: req.user.id,
      role: "member"
    });

    await recordActivity({
      tenant: tenant._id,
      user: req.user.id,
      action: "join",
      details: { event: "member_joined" }
    });

    return res.status(200).json({
      success: true,
      message: "Joined workspace successfully",
      tenant: {
        id: tenant._id,
        name: tenant.name,
        role: "member",
        quota_bytes: tenant.quota_bytes
      }
    });
  } catch (error) {
    console.error("Join tenant error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to join workspace"
    });
  }
};


// List the user's workspaces.
export const getMyTenants = async (req, res) => {
  try {
    const memberships = await TenantMember.find({
      user: req.user.id
    })
      .populate("tenant", "name invite_code quota_bytes is_active")
      .sort({ createdAt: -1 });

    const tenants = memberships
      .filter((item) => item.tenant && item.tenant.is_active)
      .map((item) => ({
        id: item.tenant._id,
        name: item.tenant.name,
        role: item.role,
        invite_code: item.role === "owner"
          ? item.tenant.invite_code
          : undefined,
        quota_bytes: item.tenant.quota_bytes,
        joined_at: item.joined_at
      }));

    return res.status(200).json({
      success: true,
      count: tenants.length,
      tenants
    });
  } catch (error) {
    console.error("Fetch tenants error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch workspaces"
    });
  }
};


// List workspace members.
export const getTenantMembers = async (req, res) => {
  try {
    const members = await TenantMember.find({
      tenant: req.tenant.id
    })
      .populate("user", "name email roll_no")
      .sort({ joined_at: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: members.length,
      members: members.map((item) => ({
        user_id: item.user?._id,
        name: item.user?.name,
        email: item.user?.email,
        roll_no: item.user?.roll_no,
        role: item.role,
        joined_at: item.joined_at
      }))
    });
  } catch (error) {
    console.error("List members error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch workspace members"
    });
  }
};


// Remove a member. Only workspace owners can call this.
export const removeTenantMember = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID"
      });
    }

    if (String(userId) === String(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: "Workspace owners cannot remove themselves"
      });
    }

    const membership = await TenantMember.findOne({
      tenant: req.tenant.id,
      user: userId,
      role: "member"
    });

    if (!membership) {
      return res.status(404).json({
        success: false,
        message: "Workspace member not found"
      });
    }

    await membership.deleteOne();

    await recordActivity({
      tenant: req.tenant.id,
      user: req.user.id,
      action: "member_removed",
      details: { removed_user_id: userId }
    });

    return res.status(200).json({
      success: true,
      message: "Member removed from workspace"
    });
  } catch (error) {
    console.error("Remove member error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to remove workspace member"
    });
  }
};


// Regenerate the workspace invite code.
export const regenerateInviteCode = async (req, res) => {
  try {
    const inviteCode = randomBytes(5).toString("hex").toUpperCase();

    const tenant = await Tenant.findByIdAndUpdate(
      req.tenant.id,
      { $set: { invite_code: inviteCode } },
      { new: true }
    ).select("name invite_code");

    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found"
      });
    }

    await recordActivity({
      tenant: req.tenant.id,
      user: req.user.id,
      action: "invite",
      details: { event: "invite_code_regenerated" }
    });

    return res.status(200).json({
      success: true,
      message: "Invite code regenerated",
      invite_code: tenant.invite_code
    });
  } catch (error) {
    console.error("Invite regeneration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to regenerate invite code"
    });
  }
};
