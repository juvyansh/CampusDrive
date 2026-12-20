
import mongoose from "mongoose";

import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";
import ShareLink from "../models/Sharelink.js";

import { config } from "../config/config.js";

import {
  uploadToSupabase,
  deleteFromSupabase,
  createDownloadUrl
} from "../services/storage.service.js";

// ==========================================
// CALCULATE TOTAL STORAGE USED BY A STUDENT
// ==========================================

const getUsedStorageBytes = async (ownerId) => {
  const [documents, versions] = await Promise.all([
    Document.find({ owner: ownerId }).select("file_size"),

    FileVersion.find({ uploaded_by: ownerId }).select("file_size")
  ]);

  const documentBytes = documents.reduce(
    (total, file) => total + Number(file.file_size || 0),
    0
  );

  const versionBytes = versions.reduce(
    (total, file) => total + Number(file.file_size || 0),
    0
  );

  return documentBytes + versionBytes;
};


// ==========================================
// UPLOAD DOCUMENT WITH STORAGE QUOTA CHECK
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

    const ownerId = req.user.id;

    // Read configured storage quota
    const quotaBytes = Number(config.TENANT_QUOTA_BYTES);

    if (!Number.isSafeInteger(quotaBytes) || quotaBytes <= 0) {
      console.error("Invalid storage quota configuration");

      return res.status(500).json({
        success: false,
        message: "Storage configuration error"
      });
    }

    // Get actual file size
    const fileSize = Number(req.file.size);

    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid or empty file"
      });
    }

    // Calculate current storage usage
    const usedBytes = await getUsedStorageBytes(ownerId);

    // Calculate projected storage after upload
    const projectedBytes = usedBytes + fileSize;

    const availableBytes = Math.max(
      0,
      quotaBytes - usedBytes
    );

    // Diagnostic logging
    console.log("[STORAGE QUOTA CHECK]", {
      uploadedFileBytes: fileSize,
      existingStorageBytes: usedBytes,
      quotaBytes,
      availableBytes,
      projectedBytes,
      shouldReject: projectedBytes > quotaBytes
    });

    // Reject uploads that exceed total account storage
    if (projectedBytes > quotaBytes) {
      console.log("Upload rejected: storage quota exceeded");

      return res.status(413).json({
        success: false,
        code: "STORAGE_QUOTA_EXCEEDED",
        message: "Storage quota exceeded. Please delete some files before uploading.",
        storage: {
          used_bytes: usedBytes,
          file_size_bytes: fileSize,
          quota_bytes: quotaBytes,
          available_bytes: availableBytes
        }
      });
    }

    // Upload file to Supabase only after quota validation
    storagePath = await uploadToSupabase(ownerId, req.file);

    // Save document metadata
    const document = await Document.create({
      owner: ownerId,
      file_name: req.file.originalname,
      storage_path: storagePath,
      file_type: req.file.mimetype,
      file_size: fileSize
    });

    console.log("Document uploaded successfully:", document._id);

    return res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      document
    });

  } catch (error) {
    console.error("Document upload error:", error.message);

    // Remove uploaded file if database operation fails
    if (storagePath) {
      try {
        await deleteFromSupabase(storagePath);
      } catch (cleanupError) {
        console.error(
          "Cleanup error:",
          cleanupError.message
        );
      }
    }

    return res.status(500).json({
      success: false,
      message: "File upload failed"
    });
  }
};


// ==========================================
// GET USER'S DOCUMENTS
// ==========================================

export const getMyDocuments = async (req, res) => {
  try {
    const documents = await Document.find({
      owner: req.user.id
    }).sort({ createdAt: -1 });

    const result = await Promise.all(
      documents.map(async (doc) => ({
        id: doc._id,
        file_name: doc.file_name,
        file_type: doc.file_type,
        file_size: doc.file_size,
        createdAt: doc.createdAt,

        download_url: await createDownloadUrl(
          doc.storage_path
        )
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
      message: "Failed to fetch documents"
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
      owner: req.user.id
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    const versions = await FileVersion.find({
      document: document._id
    });

    const storagePaths = [
      document.storage_path,
      ...versions.map(version => version.storage_path)
    ];

    // Remove files from Supabase
    for (const storagePath of storagePaths) {
      await deleteFromSupabase(storagePath);
    }

    // Remove all associated sharing links
    await ShareLink.deleteMany({
      document: document._id
    });

    // Remove version history
    await FileVersion.deleteMany({
      document: document._id
    });

    // Remove document metadata
    await document.deleteOne();

    console.log("Document and history deleted:", id);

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
