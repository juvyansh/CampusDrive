import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";

export const getStorageUsage = async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    const [documents, versions] = await Promise.all([
      Document.find({ tenant: tenantId }).select("file_size"),
      FileVersion.find({ tenant: tenantId }).select("file_size")
    ]);

    const usedBytes = [...documents, ...versions].reduce(
      (total, file) => total + Number(file.file_size || 0),
      0
    );

    const quotaBytes = Number(req.tenant.quota_bytes);
    const availableBytes = Math.max(0, quotaBytes - usedBytes);

    const usagePercentage = quotaBytes > 0
      ? Math.min(100, (usedBytes / quotaBytes) * 100)
      : 0;

    return res.status(200).json({
      success: true,
      storage: {
        used_bytes: usedBytes,
        quota_bytes: quotaBytes,
        available_bytes: availableBytes,
        used_mb: Number((usedBytes / 1048576).toFixed(2)),
        quota_mb: Number((quotaBytes / 1048576).toFixed(2)),
        available_mb: Number((availableBytes / 1048576).toFixed(2)),
        usage_percentage: Number(usagePercentage.toFixed(2)),
        total_documents: documents.length,
        previous_versions: versions.length
      }
    });
  } catch (error) {
    console.error("Storage usage error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to calculate workspace storage usage"
    });
  }
};
