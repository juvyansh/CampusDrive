import ActivityLog from "../models/ActivityLog.js";

export const getTenantActivity = async (req, res) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 50)
    );

    const filter = {
      tenant: req.tenant.id
    };

    const [activities, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate("user", "name email roll_no")
        .populate("document", "file_name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      ActivityLog.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
      activities
    });
  } catch (error) {
    console.error("Activity history error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch workspace activity"
    });
  }
};
