
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

import Document from "../models/document.js";
import ShareLink from "../models/Sharelink.js";
import { config } from "../config/config.js";

import {
  createDownloadUrl
} from "../services/storage.service.js";

// Create sharing link
export const createShareLink = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    const document = await Document.findOne({
      _id: id,
      owner: req.user.id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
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
      expires_at: expiresAt
    });

    const shareUrl =
      `${req.protocol}://${req.get("host")}/api/share/${token}`;

    return res.status(201).json({
      success: true,
      message: "Share link created successfully",
      share_link_id: shareLink._id,
      share_url: shareUrl,
      expires_at: shareLink.expires_at
    });

  } catch (error) {
    console.error("Share link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create share link"
    });
  }
};


// Access shared document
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

    // Calculate remaining sharing-link lifetime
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

    if (!shareLink.document) {
      return res.status(404).json({
        success: false,
        message: "Shared document not found"
      });
    }

    // Download URL expires no later than the sharing link
    const downloadUrl = await createDownloadUrl(
      shareLink.document.storage_path,
      remainingSeconds
    );

    return res.status(200).json({
      success: true,
      file_name: shareLink.document.file_name,
      file_type: shareLink.document.file_type,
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


// Revoke sharing link
export const revokeShareLink = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid share link ID"
      });
    }

    const shareLink = await ShareLink.findOne({
      _id: id,
      created_by: req.user.id
    });

    if (!shareLink) {
      return res.status(404).json({
        success: false,
        message: "Share link not found"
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
