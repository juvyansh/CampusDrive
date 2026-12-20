import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import { config } from "../config/config.js";
import User from "../models/user.js";
import Tenant from "../models/Tenant.js";
import TenantMember from "../models/TenantMember.js";
import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";

const APPLY = process.argv.includes("--apply");
const QUOTA_BYTES = 15 * 1024 * 1024;

const runMigration = async () => {
  if (!config.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing.");
  }

  await mongoose.connect(config.MONGODB_URI);
  console.log("Connected to MongoDB.");

  const users = await User.find()
    .select("_id name email")
    .lean();

  console.log(`Mode: ${APPLY ? "APPLY CHANGES" : "DRY RUN (no database changes)"}`);
  console.log(`Users found: ${users.length}`);

  let totalDocuments = 0;
  let totalVersions = 0;
  let createdWorkspaces = 0;

  for (const user of users) {
    let tenant = await Tenant.findOne({
      legacy_user: user._id
    });

    const userDocuments = await Document.find({
      owner: user._id
    })
      .select("_id tenant")
      .lean();

    const documentsToMigrate = userDocuments.filter(
      (document) =>
        !document.tenant ||
        (
          tenant &&
          String(document.tenant) === String(tenant._id)
        )
    );

    const documentIds = documentsToMigrate.map(
      (document) => document._id
    );

    const versionsToMigrate = documentIds.length
      ? await FileVersion.countDocuments({
          document: { $in: documentIds },
          $or: [
            { tenant: null },
            { tenant: { $exists: false } }
          ]
        })
      : 0;

    const unassignedDocuments = userDocuments.filter(
      (document) => !document.tenant
    ).length;

    console.log("\n--------------------------------");
    console.log(`User: ${user.name} (${user.email})`);
    console.log(`Existing documents: ${userDocuments.length}`);
    console.log(`Documents to assign: ${unassignedDocuments}`);
    console.log(`Versions to assign: ${versionsToMigrate}`);
    console.log(
      `Workspace: ${tenant ? "Existing migration workspace" : "New personal workspace"}`
    );

    totalDocuments += unassignedDocuments;
    totalVersions += versionsToMigrate;

    if (!APPLY) continue;

    if (!tenant) {
      tenant = await Tenant.create({
        name: `${user.name || "Personal"}'s Workspace`,
        invite_code: randomBytes(5).toString("hex").toUpperCase(),
        owner: user._id,
        legacy_user: user._id,
        quota_bytes: QUOTA_BYTES
      });

      createdWorkspaces += 1;
      console.log(`Created workspace: ${tenant._id}`);
    }

    await TenantMember.updateOne(
      {
        tenant: tenant._id,
        user: user._id
      },
      {
        $set: { role: "owner" }
      },
      { upsert: true }
    );

    if (unassignedDocuments > 0) {
      await Document.updateMany(
        {
          owner: user._id,
          $or: [
            { tenant: null },
            { tenant: { $exists: false } }
          ]
        },
        {
          $set: { tenant: tenant._id }
        }
      );
    }

    if (documentIds.length > 0) {
      await FileVersion.updateMany(
        {
          document: { $in: documentIds },
          $or: [
            { tenant: null },
            { tenant: { $exists: false } }
          ]
        },
        {
          $set: { tenant: tenant._id }
        }
      );
    }

    console.log("Migration completed for this user.");
  }

  console.log("\n========== MIGRATION SUMMARY ==========");
  console.log(`Users processed: ${users.length}`);
  console.log(`Documents to assign: ${totalDocuments}`);
  console.log(`Versions to assign: ${totalVersions}`);

  if (APPLY) {
    console.log(`New workspaces created: ${createdWorkspaces}`);
    console.log("Migration finished. No Supabase objects were moved or deleted.");
  } else {
    console.log("DRY RUN ONLY. No database records were changed.");
    console.log("Review the report before running with --apply.");
  }
};

runMigration()
  .catch((error) => {
    console.error("Migration error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
