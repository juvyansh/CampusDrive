


import multer from "multer";
import path from "node:path";

const MAX_FILE_SIZE = 15 * 1024 * 1024;

const allowedTypes = {
  ".pdf": ["application/pdf"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ]
};

const storage = multer.memoryStorage();

const fileFilter = (req, file, callback) => {
  const extension = path
    .extname(file.originalname)
    .toLowerCase();

  const allowedMimeTypes = allowedTypes[extension];

  if (
    !allowedMimeTypes ||
    !allowedMimeTypes.includes(file.mimetype)
  ) {
    return callback(null, false);
  }

  callback(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 5
  }
});

// Handle Multer errors before reaching the controller
export const uploadSingleFile = (req, res, next) => {
  upload.single("file")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          message: "File exceeds the 15 MB limit"
        });
      }

      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    if (error) {
      return next(error);
    }

    next();
  });
};

export default upload;
