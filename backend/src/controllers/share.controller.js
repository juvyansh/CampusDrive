import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

import Document from "../models/document.js";
import ShareLink from "../models/Sharelink.js";
import Tenant from "../models/Tenant.js";
import ActivityLog from "../models/ActivityLog.js";
import { config } from "../config/config.js";

import { createDownloadUrl } from "../services/storage.service.js";

const recordActivity = async (data) => {
  try {
    await ActivityLog.create(data);
  } catch (error) {
    console.error("Share activity logging error:", error.message);
  }
};


// ==========================================
// CREATE SHARE LINK
// ==========================================

export const createShareLink = async (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenant.id;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const document = await Document.findOne({
      _id: id,
      tenant: tenantId
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found in this workspace"
      });
    }

    const token = randomBytes(32).toString("hex");

    const expiresAt = new Date(
      Date.now() + config.SHARE_LINK_EXPIRY_MS
    );

    const shareLink = await ShareLink.create({
      document: document._id,
      created_by: req.user.id,
      token,
      expires_at: expiresAt,
      is_active: true
    });

    await recordActivity({
      tenant: tenantId,
      user: req.user.id,
      actor_type: "user",
      action: "share",
      document: document._id,
      details: {
        file_name: document.file_name,
        expires_at: expiresAt
      }
    });

    const shareUrl =
      `${req.protocol}://${req.get("host")}/api/share/${token}`;

    return res.status(201).json({
      success: true,
      message: "Share link created successfully",
      share_link_id: shareLink._id,
      share_url: shareUrl,
      expires_at: expiresAt
    });
  } catch (error) {
    console.error("Share link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create share link"
    });
  }
};


// ==========================================
// ACCESS PUBLIC SHARE LINK
// ==========================================

export const accessSharedDocument = async (req, res) => {
  try {
    const { token } = req.params;

    const shareLink = await ShareLink.findOne({
      token,
      is_active: true
    }).populate("document");

    if (!shareLink) {
      return res.status(404).json({
        success: false,
        message: "Share link not found or inactive"
      });
    }

    const remainingSeconds = Math.floor(
      (new Date(shareLink.expires_at).getTime() - Date.now()) / 1000
    );

    if (remainingSeconds <= 0) {
      shareLink.is_active = false;
      await shareLink.save();

      return res.status(410).json({
        success: false,
        message: "Share link has expired"
      });
    }

    const document = shareLink.document;

    if (!document || !document.tenant) {
      return res.status(404).json({
        success: false,
        message: "Shared document not found"
      });
    }

    const tenant = await Tenant.findOne({
      _id: document.tenant,
      is_active: true
    }).select("_id");

    if (!tenant) {
      return res.status(410).json({
        success: false,
        message: "The workspace is inactive"
      });
    }

    const downloadUrl = await createDownloadUrl(
      document.storage_path,
      remainingSeconds,
      document.file_name
    );

    // A public visitor has no authenticated user ID.
    await recordActivity({
      tenant: tenant._id,
      user: null,
      actor_type: "public_link",
      action: "download",
      document: document._id,
      details: {
        file_name: document.file_name,
        source: "public_share_link",
        event: "download_url_issued"
      }
    });

    return res.status(200).json({
      success: true,
      file_name: document.file_name,
      file_type: document.file_type,
      download_url: downloadUrl,
      expires_at: shareLink.expires_at
    });
  } catch (error) {
    console.error("Shared document access error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to access shared document"
    });
  }
};


// ==========================================
// REVOKE SHARE LINK
// ==========================================

export const revokeShareLink = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid share link ID"
      });
    }

    const shareLink = await ShareLink.findById(id).populate("document");

    if (!shareLink || !shareLink.document) {
      return res.status(404).json({
        success: false,
        message: "Share link not found"
      });
    }

    const document = shareLink.document;

    if (String(document.tenant) !== String(req.tenant.id)) {
      return res.status(404).json({
        success: false,
        message: "Share link not found in this workspace"
      });
    }

    const isCreator =
      String(shareLink.created_by) === String(req.user.id);

    const isWorkspaceOwner = req.tenant.role === "owner";

    if (!isCreator && !isWorkspaceOwner) {
      return res.status(403).json({
        success: false,
        message: "You cannot revoke this sharing link"
      });
    }

    if (!shareLink.is_active) {
      return res.status(400).json({
        success: false,
        message: "Share link is already inactive"
      });
    }

    shareLink.is_active = false;
    await shareLink.save();

    await recordActivity({
      tenant: req.tenant.id,
      user: req.user.id,
      actor_type: "user",
      action: "share",
      document: document._id,
      details: {
        event: "share_link_revoked",
        share_link_id: shareLink._id
      }
    });

    return res.status(200).json({
      success: true,
      message: "Share link revoked successfully"
    });
  } catch (error) {
    console.error("Revoke share link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to revoke share link"
    });
  }
};
