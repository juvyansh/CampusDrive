
import { Router } from "express";
import { execFileSync } from "node:child_process";
import { config } from "../config/config.js";

const router = Router();

function getCommitHash() {
  if (process.env.RENDER_GIT_COMMIT) {
    return process.env.RENDER_GIT_COMMIT.slice(0, 7);
  }

  try {
    return execFileSync(
      "git",
      ["rev-parse", "--short", "HEAD"],
      { encoding: "utf8" }
    ).trim();
  } catch {
    return "uncommitted";
  }
}

router.get("/", (req, res) => {
  res.status(200).json({
    roll_no: config.ROLL_NO,
    problem: config.PROBLEM_NUMBER,
    commit: getCommitHash()
  });
});

export default router;
