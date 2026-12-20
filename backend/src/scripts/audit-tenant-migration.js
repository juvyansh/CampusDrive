import mongoose from "mongoose";
import { config } from "../config/config.js";

import User from "../models/user.js";
import Document from "../models/document.js";
import FileVersion from "../models/FileVersion.js";
import Tenant from "../models/Tenant.js";

const QUOTA_BYTES = 15 * 1024 * 1024;

const bytesToMB = (bytes) =>
  (bytes / (1024 * 1024)).toFixed(2);

const runAudit = async () => {
  if (!config.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from environment variables.");
  }

  await mongoose.connect(config.MONGODB_URI);

  const users = await User.find()
    .select("_id name email")
    .lean();

  const documents = await Document.find()
    .select("_id owner tenant file_size file_name")
    .lean();

  const versions = await FileVersion.find()
    .select("_id document tenant file_size version_number")
    .lean();

  const tenants = await Tenant.find()
    .select("_id owner legacy_user name")
    .lean();

  const documentMap = new Map(
    documents.map((doc) => [String(doc._id), doc])
  );

  let orphanVersions = 0;
  let mismatchedTenantVersions = 0;
  let unassignedVersions = 0;

  for (const version of versions) {
    const document = documentMap.get(String(version.document));

    if (!document) {
      orphanVersions++;
      continue;
    }

    if (!version.tenant) {
      unassignedVersions++;
    }

    if (
      document.tenant &&
      version.tenant &&
      String(document.tenant) !== String(version.tenant)
    ) {
      mismatchedTenantVersions++;
    }
  }

  console.log("\n========== STORAGE AUDIT ==========");
  console.log(`Users found: ${users.length}`);
  console.log(`Documents found: ${documents.length}`);
  console.log(`Previous versions found: ${versions.length}`);
  console.log(`Existing tenants: ${tenants.length}`);

  let usersOverQuota = 0;

  for (const user of users) {
    const userDocuments = documents.filter(
      (doc) => String(doc.owner) === String(user._id)
    );

    const documentIds = new Set(
      userDocuments.map((doc) => String(doc._id))
    );

    const userVersions = versions.filter(
      (version) => documentIds.has(String(version.document))
    );

    const documentBytes = userDocuments.reduce(
      (total, doc) => total + Number(doc.file_size || 0),
      0
    );

    const versionBytes = userVersions.reduce(
      (total, version) => total + Number(version.file_size || 0),
      0
    );

    const totalBytes = documentBytes + versionBytes;

    const assignedDocuments = userDocuments.filter(
      (doc) => Boolean(doc.tenant)
    ).length;

    const assignedVersions = userVersions.filter(
      (version) => Boolean(version.tenant)
    ).length;

    const exceedsQuota = totalBytes > QUOTA_BYTES;

    if (exceedsQuota) {
      usersOverQuota++;
    }

    console.log("\n--------------------------------");
    console.log(`User: ${user.name}`);
    console.log(`Email: ${user.email}`);
    console.log(`Documents: ${userDocuments.length}`);
    console.log(`Previous versions: ${userVersions.length}`);
    console.log(`Document storage: ${bytesToMB(documentBytes)} MB`);
    console.log(`Version storage: ${bytesToMB(versionBytes)} MB`);
    console.log(`Total storage: ${bytesToMB(totalBytes)} MB`);
    console.log("Quota: 15 MB");
    console.log(`Assigned documents: ${assignedDocuments}`);
    console.log(`Assigned versions: ${assignedVersions}`);

    console.log(
      exceedsQuota
        ? "QUOTA CHECK: WARNING - EXCEEDS 15 MB"
        : "QUOTA CHECK: PASS"
    );
  }

  console.log("\n========== INTEGRITY CHECK ==========");
  console.log(`Versions without a document: ${orphanVersions}`);
  console.log(`Versions without tenant assignment: ${unassignedVersions}`);
  console.log(`Versions with conflicting tenant IDs: ${mismatchedTenantVersions}`);
  console.log(`Users exceeding quota: ${usersOverQuota}`);

  console.log("\n========== MIGRATION READINESS ==========");

  const safe =
    orphanVersions === 0 &&
    mismatchedTenantVersions === 0 &&
    usersOverQuota === 0;

  console.log(
    safe
      ? "Preliminary checks passed. Review all results before migration."
      : "WARNING: Issues detected. Migration needs review."
  );

  console.log("\nAudit completed. No database records were modified.");
};

runAudit()
  .catch((error) => {
    console.error("\nAUDIT FAILED:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
