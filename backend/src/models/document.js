import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      default: null,
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    file_name: {
      type: String,
      required: true,
      trim: true
    },
    storage_path: {
      type: String,
      required: true
    },
    file_type: {
      type: String,
      required: true
    },
    file_size: {
      type: Number,
      required: true
    },
    current_version_number: {
      type: Number,
      default: 1,
      min: 1
    }
  },
  { timestamps: true }
);

documentSchema.index({ tenant: 1, createdAt: -1 });
documentSchema.index({ tenant: 1, owner: 1 });

const Document = mongoose.model("Document", documentSchema);

export default Document;
