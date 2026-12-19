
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

// Calculate total storage used by a student
const getUsedStorageBytes = async (ownerId) => {
  const documents = await Document.find({
    owner: ownerId
  }).select("file_size");

  const versions = await FileVersion.find({
    uploaded_by: ownerId
  }).select("file_size");

  return [...documents, ...versions].reduce(
    (total, file) => total + file.file_size,
    0
  );
};

// Upload document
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

    const usedBytes = await getUsedStorageBytes(ownerId);

    if (usedBytes + req.file.size > config.TENANT_QUOTA_BYTES) {
      return res.status(413).json({
        success: false,
        message: "Total storage quota exceeded"
      });
    }

    storagePath = await uploadToSupabase(ownerId, req.file);

    const document = await Document.create({
      owner: ownerId,
      file_name: req.file.originalname,
      storage_path: storagePath,
      file_type: req.file.mimetype,
      file_size: req.file.size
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
        console.error("Cleanup error:", cleanupError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: "File upload failed"
    });
  }
};


// Get user's documents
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
        download_url: await createDownloadUrl(doc.storage_path)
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


// Delete document and complete history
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

    for (const storagePath of storagePaths) {
      await deleteFromSupabase(storagePath);
    }

    await ShareLink.deleteMany({
      document: document._id
    });

    await FileVersion.deleteMany({
      document: document._id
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
