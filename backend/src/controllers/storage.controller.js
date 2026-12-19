
import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";
import { config } from "../config/config.js";

export const getStorageUsage = async (req, res) => {
  try {
    const ownerId = req.user.id;

    // Get current documents
    const documents = await Document.find({
      owner: ownerId
    }).select("file_size");

    // Get retained previous versions
    const versions = await FileVersion.find({
      uploaded_by: ownerId
    }).select("file_size");

    // Calculate total storage used
    const usedBytes = [
      ...documents,
      ...versions
    ].reduce((total, file) => total + file.file_size, 0);

    const quotaBytes = Number(config.TENANT_QUOTA_BYTES);

    const availableBytes = Math.max(
      0,
      quotaBytes - usedBytes
    );

    const usagePercentage = quotaBytes > 0
      ? Math.min(100, (usedBytes / quotaBytes) * 100)
      : 0;

    return res.status(200).json({
      success: true,
      storage: {
        used_bytes: usedBytes,
        quota_bytes: quotaBytes,
        available_bytes: availableBytes,
        used_mb: Number((usedBytes / (1024 * 1024)).toFixed(2)),
        quota_mb: Number((quotaBytes / (1024 * 1024)).toFixed(2)),
        available_mb: Number((availableBytes / (1024 * 1024)).toFixed(2)),
        usage_percentage: Number(usagePercentage.toFixed(2)),
        total_documents: documents.length,
        previous_versions: versions.length
      }
    });

  } catch (error) {
    console.error("Storage usage error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to calculate storage usage"
    });
  }
};
