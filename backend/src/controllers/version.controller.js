import mongoose from "mongoose";

import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";
import ActivityLog from "../models/ActivityLog.js";

import { config } from "../config/config.js";

import {
  uploadToSupabase,
  deleteFromSupabase,
  createDownloadUrl
} from "../services/storage.service.js";

const getTenantStorageBytes = async (tenantId) => {
  const [documents, versions] = await Promise.all([
    Document.find({ tenant: tenantId }).select("file_size"),
    FileVersion.find({ tenant: tenantId }).select("file_size")
  ]);

  return [...documents, ...versions].reduce(
    (total, file) => total + Number(file.file_size || 0),
    0
  );
};

const recordActivity = async (tenant, user, action, document, details = {}) => {
  try {
    await ActivityLog.create({
      tenant,
      user,
      action,
      document,
      details
    });
  } catch (error) {
    console.error("Activity log error:", error.message);
  }
};

const canManageDocument = (document, req) => (
  req.tenant.role === "owner" ||
  String(document.owner) === String(req.user.id)
);


// ==========================================
// UPLOAD NEW VERSION
// ==========================================

export const uploadNewVersion = async (req, res) => {
  let newStoragePath;
  let createdPreviousVersion;
  let documentUpdated = false;

  try {
    const { id } = req.params;
    const tenantId = req.tenant.id;
    const userId = req.user.id;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a file"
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

    const maxVersions = Math.max(
      1,
      Number(config.MAX_VERSIONS) || 3
    );

    const currentVersionNumber =
      document.current_version_number || 1;

    const existingVersions = await FileVersion.find({
      document: document._id,
      tenant: tenantId
    }).sort({ version_number: 1 });

    // A new upload will preserve the current file as a previous version.
    // Remove the oldest previous versions when the retention limit is reached.
    const versionsToRemoveCount = Math.max(
      0,
      existingVersions.length + 1 - (maxVersions - 1)
    );

    const versionsToRemove = existingVersions.slice(
      0,
      versionsToRemoveCount
    );

    const bytesToRemove = versionsToRemove.reduce(
      (sum, version) => sum + Number(version.file_size || 0),
      0
    );

    const usedBytes = await getTenantStorageBytes(tenantId);
    const fileSize = Number(req.file.size);
    const quotaBytes = Number(req.tenant.quota_bytes);

    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid or empty file"
      });
    }

    const projectedBytes = usedBytes + fileSize - bytesToRemove;
    const availableBytes = Math.max(0, quotaBytes - usedBytes);

    if (projectedBytes > quotaBytes) {
      return res.status(413).json({
        success: false,
        code: "STORAGE_QUOTA_EXCEEDED",
        message: "Workspace storage quota exceeded.",
        storage: {
          used_bytes: usedBytes,
          file_size_bytes: fileSize,
          quota_bytes: quotaBytes,
          available_bytes: availableBytes
        }
      });
    }

    const duplicateVersion = await FileVersion.findOne({
      document: document._id,
      tenant: tenantId,
      version_number: currentVersionNumber
    });

    if (duplicateVersion) {
      return res.status(409).json({
        success: false,
        message: "Version history needs repair before another version can be uploaded."
      });
    }

    // Save the new object under the workspace's Supabase folder.
    newStoragePath = await uploadToSupabase(
      tenantId,
      req.file
    );

    // Preserve the existing current version.
    createdPreviousVersion = await FileVersion.create({
      tenant: tenantId,
      document: document._id,
      version_number: currentVersionNumber,
      storage_path: document.storage_path,
      file_name: document.file_name,
      file_type: document.file_type,
      file_size: document.file_size,
      uploaded_by: userId
    });

    // Make the newly uploaded object current.
    document.storage_path = newStoragePath;
    document.file_name = req.file.originalname;
    document.file_type = req.file.mimetype;
    document.file_size = fileSize;
    document.current_version_number = currentVersionNumber + 1;

    await document.save();
    documentUpdated = true;

    // Remove expired versions and their objects.
    for (const oldVersion of versionsToRemove) {
      try {
        await deleteFromSupabase(oldVersion.storage_path);
        await oldVersion.deleteOne();
      } catch (cleanupError) {
        console.error(
          "Old version cleanup error:",
          cleanupError.message
        );
      }
    }

    await recordActivity(
      tenantId,
      userId,
      "upload",
      document._id,
      {
        action_type: "new_version",
        file_name: document.file_name,
        version_number: document.current_version_number
      }
    );

    return res.status(200).json({
      success: true,
      message: "New document version uploaded successfully",
      current_version: document.current_version_number,
      maximum_versions: maxVersions
    });
  } catch (error) {
    console.error("Version upload error:", error.message);

    // Roll back incomplete uploads where the document was not updated.
    if (!documentUpdated) {
      if (createdPreviousVersion) {
        await FileVersion.deleteOne({
          _id: createdPreviousVersion._id
        }).catch((cleanupError) => {
          console.error("Version rollback error:", cleanupError.message);
        });
      }

      if (newStoragePath) {
        await deleteFromSupabase(newStoragePath).catch((cleanupError) => {
          console.error("Storage rollback error:", cleanupError.message);
        });
      }
    }

    return res.status(500).json({
      success: false,
      message: "Version upload failed"
    });
  }
};


// ==========================================
// GET DOCUMENT VERSION HISTORY
// ==========================================

export const getDocumentVersions = async (req, res) => {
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

    const oldVersions = await FileVersion.find({
      document: document._id,
      tenant: tenantId
    }).sort({ version_number: -1 });

    const currentVersion = {
      version_number: document.current_version_number || 1,
      file_name: document.file_name,
      file_type: document.file_type,
      file_size: document.file_size,
      is_current: true,
      download_url: await createDownloadUrl(
        document.storage_path,
        undefined,
        document.file_name
      )
    };

    const previousVersions = await Promise.all(
      oldVersions.map(async (version) => ({
        version_number: version.version_number,
        file_name: version.file_name || "document",
        file_type: version.file_type,
        file_size: version.file_size,
        is_current: false,
        download_url: await createDownloadUrl(
          version.storage_path,
          undefined,
          version.file_name || "document"
        )
      }))
    );

    return res.status(200).json({
      success: true,
      total_versions: previousVersions.length + 1,
      versions: [
        currentVersion,
        ...previousVersions
      ]
    });
  } catch (error) {
    console.error("Version history error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch version history"
    });
  }
};


// ==========================================
// RESTORE A PREVIOUS VERSION
// ==========================================

export const restoreDocumentVersion = async (req, res) => {
  try {
    const { id, versionNumber } = req.params;
    const tenantId = req.tenant.id;
    const userId = req.user.id;

    if (
      !mongoose.isValidObjectId(id) ||
      !Number.isSafeInteger(Number(versionNumber)) ||
      Number(versionNumber) < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID or version number"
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

    if (!canManageDocument(document, req)) {
      return res.status(403).json({
        success: false,
        message: "Only the uploader or workspace owner can restore this document"
      });
    }

    const targetVersion = await FileVersion.findOne({
      document: document._id,
      tenant: tenantId,
      version_number: Number(versionNumber)
    });

    if (!targetVersion) {
      return res.status(404).json({
        success: false,
        message: "Requested previous version was not found"
      });
    }

    const currentVersionNumber =
      document.current_version_number || 1;

    const currentSnapshot = {
      storage_path: document.storage_path,
      file_name: document.file_name,
      file_type: document.file_type,
      file_size: document.file_size
    };

    const targetSnapshot = {
      storage_path: targetVersion.storage_path,
      file_name: targetVersion.file_name,
      file_type: targetVersion.file_type,
      file_size: targetVersion.file_size,
      version_number: targetVersion.version_number,
      uploaded_by: targetVersion.uploaded_by
    };

    const conflictingVersion = await FileVersion.findOne({
      document: document._id,
      tenant: tenantId,
      version_number: currentVersionNumber,
      _id: { $ne: targetVersion._id }
    });

    if (conflictingVersion) {
      return res.status(409).json({
        success: false,
        message: "Version history conflict. Restore was not performed."
      });
    }

    // Reuse the selected history record to preserve the current file.
    // This avoids duplicating storage objects or increasing quota usage.
    targetVersion.version_number = currentVersionNumber;
    targetVersion.storage_path = currentSnapshot.storage_path;
    targetVersion.file_name = currentSnapshot.file_name;
    targetVersion.file_type = currentSnapshot.file_type;
    targetVersion.file_size = currentSnapshot.file_size;
    targetVersion.uploaded_by = userId;

    await targetVersion.save();

    try {
      document.storage_path = targetSnapshot.storage_path;
      document.file_name = targetSnapshot.file_name;
      document.file_type = targetSnapshot.file_type;
      document.file_size = targetSnapshot.file_size;
      document.current_version_number = currentVersionNumber + 1;

      await document.save();
    } catch (updateError) {
      // Restore the history record if the document update fails.
      targetVersion.version_number = targetSnapshot.version_number;
      targetVersion.storage_path = targetSnapshot.storage_path;
      targetVersion.file_name = targetSnapshot.file_name;
      targetVersion.file_type = targetSnapshot.file_type;
      targetVersion.file_size = targetSnapshot.file_size;
      targetVersion.uploaded_by = targetSnapshot.uploaded_by;
      await targetVersion.save();

      throw updateError;
    }

    await recordActivity(
      tenantId,
      userId,
      "restore",
      document._id,
      {
        restored_from_version: targetSnapshot.version_number,
        new_current_version: document.current_version_number
      }
    );

    return res.status(200).json({
      success: true,
      message: "Document version restored successfully",
      restored_from_version: targetSnapshot.version_number,
      current_version: document.current_version_number
    });
  } catch (error) {
    console.error("Version restore error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to restore document version"
    });
  }
};
