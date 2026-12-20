import mongoose from "mongoose";

const tenantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    invite_code: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    legacy_user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    quota_bytes: {
      type: Number,
      default: 15 * 1024 * 1024,
      min: 1
    },
    is_active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

tenantSchema.index(
  { legacy_user: 1 },
  { unique: true, sparse: true }
);

const Tenant = mongoose.model("Tenant", tenantSchema);

export default Tenant;
