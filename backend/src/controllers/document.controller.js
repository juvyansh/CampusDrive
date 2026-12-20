import mongoose from "mongoose";

import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";
import ShareLink from "../models/Sharelink.js";
import ActivityLog from "../models/ActivityLog.js";

import {
  uploadToSupabase,
  deleteFromSupabase,
  createDownloadUrl
} from "../services/storage.service.js";

const getUsedStorageBytes = async (tenantId) => {
  const [documents, versions] = await Promise.all([
    Document.find({ tenant: tenantId }).select("file_size"),
    FileVersion.find({ tenant: tenantId }).select("file_size")
  ]);

  return [...documents, ...versions].reduce(
    (total, file) => total + Number(file.file_size || 0),
    0
  );
};

const recordActivity = async ({ tenant, user, action, document, details }) => {
  try {
    await ActivityLog.create({
      tenant,
      user,
      action,
      document: document || null,
      details: details || {}
    });
  } catch (error) {
    console.error("Activity log error:", error.message);
  }
};

const toMB = (bytes) => Number((bytes / (1024 * 1024)).toFixed(2));

// ==========================================
// UPLOAD DOCUMENT
// ==========================================

export const uploadDocument = async (req, res) => {
  let storagePath;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a file"
      });
    }

    const tenantId = req.tenant.id;
    const userId = req.user.id;
    const quotaBytes = Number(req.tenant.quota_bytes);
    const fileSize = Number(req.file.size);

    if (!Number.isSafeInteger(quotaBytes) || quotaBytes <= 0) {
      return res.status(500).json({
        success: false,
        message: "Workspace storage configuration error"
      });
    }

    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid or empty file"
      });
    }

    const usedBytes = await getUsedStorageBytes(tenantId);
    const availableBytes = Math.max(0, quotaBytes - usedBytes);
    const projectedBytes = usedBytes + fileSize;

    console.log("[TENANT STORAGE QUOTA CHECK]", {
      tenantId,
      uploadedFileBytes: fileSize,
      existingStorageBytes: usedBytes,
      quotaBytes,
      availableBytes,
      projectedBytes,
      shouldReject: projectedBytes > quotaBytes
    });

    if (projectedBytes > quotaBytes) {
      return res.status(413).json({
        success: false,
        code: "STORAGE_QUOTA_EXCEEDED",
        message: `Workspace quota exceeded. ${toMB(availableBytes)} MB available; selected file is ${toMB(fileSize)} MB.`,
        storage: {
          used_bytes: usedBytes,
          file_size_bytes: fileSize,
          quota_bytes: quotaBytes,
          available_bytes: availableBytes,
          used_mb: toMB(usedBytes),
          file_size_mb: toMB(fileSize),
          quota_mb: toMB(quotaBytes),
          available_mb: toMB(availableBytes)
        }
      });
    }

    // New files are stored under the tenant ID in Supabase.
    storagePath = await uploadToSupabase(tenantId, req.file);

    const document = await Document.create({
      tenant: tenantId,
      owner: userId,
      file_name: req.file.originalname,
      storage_path: storagePath,
      file_type: req.file.mimetype,
      file_size: fileSize
    });

    await recordActivity({
      tenant: tenantId,
      user: userId,
      action: "upload",
      document: document._id,
      details: {
        file_name: document.file_name,
        file_size: fileSize
      }
    });

    return res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      document
    });
  } catch (error) {
    console.error("Document upload error:", error.message);

    if (storagePath) {
      try {
        await deleteFromSupabase(storagePath);
      } catch (cleanupError) {
        console.error("Upload cleanup error:", cleanupError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: "File upload failed"
    });
  }
};


// ==========================================
// GET TENANT DOCUMENTS
// ==========================================

export const getMyDocuments = async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    const documents = await Document.find({
      tenant: tenantId
    }).sort({ createdAt: -1 });

    const result = await Promise.all(
      documents.map(async (doc) => ({
        id: doc._id,
        file_name: doc.file_name,
        file_type: doc.file_type,
        file_size: doc.file_size,
        createdAt: doc.createdAt
      }))
    );

    return res.status(200).json({
      success: true,
      count: result.length,
      documents: result
    });
  } catch (error) {
    console.error("Fetch documents error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch workspace documents"
    });
  }
};


// ==========================================
// DELETE DOCUMENT AND COMPLETE HISTORY
// ==========================================

export const deleteDocument = async (req, res) => {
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
      tenant: req.tenant.id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found in this workspace"
      });
    }

    const isUploader = String(document.owner) === String(req.user.id);
    const isWorkspaceOwner = req.tenant.role === "owner";

    if (!isUploader && !isWorkspaceOwner) {
      return res.status(403).json({
        success: false,
        message: "Only the uploader or workspace owner can delete this document"
      });
    }

    const versions = await FileVersion.find({
      document: document._id,
      tenant: req.tenant.id
    });

    const storagePaths = [
      document.storage_path,
      ...versions.map((version) => version.storage_path)
    ];

    for (const storagePath of storagePaths) {
      await deleteFromSupabase(storagePath);
    }

    await recordActivity({
      tenant: req.tenant.id,
      user: req.user.id,
      action: "delete",
      document: document._id,
      details: {
        file_name: document.file_name,
        deleted_versions: versions.length
      }
    });

    await ShareLink.deleteMany({
      document: document._id
    });

    await FileVersion.deleteMany({
      document: document._id,
      tenant: req.tenant.id
    });

    await document.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Document and its complete history deleted successfully"
    });
  } catch (error) {
    console.error("Document deletion error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Document deletion failed"
    });
  }
};

// ==========================================
// DOWNLOAD DOCUMENT WITH ACTIVITY LOGGING
// ==========================================

export const getDocumentDownloadUrl = async (req, res) => {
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
      tenant: req.tenant.id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found in this workspace"
      });
    }

    const downloadUrl = await createDownloadUrl(
      document.storage_path,
      undefined,
      document.file_name
    );

    // This records that a signed download URL was issued.
    await recordActivity({
      tenant: req.tenant.id,
      user: req.user.id,
      action: "download",
      document: document._id,
      details: {
        file_name: document.file_name,
        event: "download_url_issued"
      }
    });

    return res.status(200).json({
      success: true,
      file_name: document.file_name,
      download_url: downloadUrl
    });
  } catch (error) {
    console.error("Private download error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not prepare document download"
    });
  }
};
