import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    actor_type: {
      type: String,
      enum: ["user", "public_link"],
      default: "user"
    },
    action: {
      type: String,
      enum: [
        "upload",
        "download",
        "share",
        "restore",
        "delete",
        "join",
        "invite",
        "member_removed"
      ],
      required: true
    },
    document: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      default: null
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
);

activityLogSchema.index({ tenant: 1, createdAt: -1 });

const ActivityLog = mongoose.model("ActivityLog", activityLogSchema);

export default ActivityLog;
