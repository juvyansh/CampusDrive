import mongoose from "mongoose";

const fileVersionSchema = new mongoose.Schema(
  {
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      default: null,
      index: true
    },
    document: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true
    },
    version_number: {
      type: Number,
      required: true
    },
    storage_path: {
      type: String,
      required: true
    },
    file_name: {
      type: String,
      default: ""
    },
    file_type: {
      type: String,
      required: true
    },
    file_size: {
      type: Number,
      required: true
    },
    uploaded_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

fileVersionSchema.index(
  { document: 1, version_number: 1 },
  { unique: true }
);

fileVersionSchema.index({ tenant: 1, document: 1 });

const FileVersion = mongoose.model("FileVersion", fileVersionSchema);

export default FileVersion;
