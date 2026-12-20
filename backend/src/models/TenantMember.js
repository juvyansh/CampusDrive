import mongoose from "mongoose";

const tenantMemberSchema = new mongoose.Schema(
  {
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    role: {
      type: String,
      enum: ["owner", "member"],
      default: "member",
      required: true
    },
    joined_at: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

tenantMemberSchema.index(
  { tenant: 1, user: 1 },
  { unique: true }
);

tenantMemberSchema.index({ user: 1 });

const TenantMember = mongoose.model(
  "TenantMember",
  tenantMemberSchema
);

export default TenantMember;
