
import mongoose from "mongoose";
import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";
import { config } from "../config/config.js";

import {
  uploadToSupabase,
  deleteFromSupabase,
  createDownloadUrl
} from "../services/storage.service.js";

// Upload a new document version
export const uploadNewVersion = async (req, res) => {
  let newStoragePath;
  let documentUpdated = false;

  try {
    const { id } = req.params;
    const ownerId = req.user.id;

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
      owner: ownerId
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    const currentVersion =
      document.current_version_number || 1;

    const maxVersions =
      Number(config.MAX_VERSIONS) || 3;

    // Calculate existing storage usage
    const userDocuments = await Document.find({
      owner: ownerId
    }).select("file_size");

    const oldVersions = await FileVersion.find({
      uploaded_by: ownerId
    }).select("file_size");

    const usedBytes = [
      ...userDocuments,
      ...oldVersions
    ].reduce(
      (total, file) => total + file.file_size,
      0
    );

    // Check storage quota
    if (
      usedBytes + req.file.size >
      config.TENANT_QUOTA_BYTES
    ) {
      return res.status(413).json({
        success: false,
        message: "Storage quota exceeded"
      });
    }

    // Upload new file to Supabase
    newStoragePath = await uploadToSupabase(
      ownerId,
      req.file
    );

    // Preserve the previous current version
    const existingVersion = await FileVersion.findOne({
      document: document._id,
      version_number: currentVersion
    });

    if (!existingVersion) {
      await FileVersion.create({
        document: document._id,
        version_number: currentVersion,
        storage_path: document.storage_path,
        file_name: document.file_name,
        file_type: document.file_type,
        file_size: document.file_size,
        uploaded_by: ownerId
      });
    }

    // Update the current document
    document.storage_path = newStoragePath;
    document.file_name = req.file.originalname;
    document.file_type = req.file.mimetype;
    document.file_size = req.file.size;
    document.current_version_number =
      currentVersion + 1;

    await document.save();
    documentUpdated = true;

    // Keep only the allowed previous versions
    const versions = await FileVersion.find({
      document: document._id
    }).sort({ version_number: 1 });

    while (versions.length > maxVersions - 1) {
      const oldestVersion = versions.shift();

      await deleteFromSupabase(
        oldestVersion.storage_path
      );

      await oldestVersion.deleteOne();
    }

    return res.status(200).json({
      success: true,
      message: "New document version uploaded successfully",
      current_version: document.current_version_number,
      maximum_versions: maxVersions
    });

  } catch (error) {
    console.error(
      "Version upload error:",
      error.message
    );

    // Clean up uploaded file if database update failed
    if (newStoragePath && !documentUpdated) {
      try {
        await deleteFromSupabase(newStoragePath);
      } catch (cleanupError) {
        console.error(
          "Cleanup error:",
          cleanupError.message
        );
      }
    }

    return res.status(500).json({
      success: false,
      message: "Version upload failed"
    });
  }
};


// Get document version history
export const getDocumentVersions = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID"
      });
    }

    // Verify document ownership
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

    // Get all previous versions
    const oldVersions = await FileVersion.find({
      document: document._id
    }).sort({ version_number: -1 });

    // Generate download URL for current version
    const currentVersion = {
      version_number:
        document.current_version_number || 1,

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

    // Generate download URLs for previous versions
    const previousVersions = await Promise.all(
      oldVersions.map(async (version) => {
        const fileName =
          version.file_name ||
          version.storage_path.split("/").pop() ||
          "document";

        return {
          version_number: version.version_number,
          file_name: fileName,
          file_type: version.file_type,
          file_size: version.file_size,
          is_current: false,

          download_url: await createDownloadUrl(
            version.storage_path,
            undefined,
            fileName
          )
        };
      })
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
    console.error(
      "Version history error:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch version history"
    });
  }
};
