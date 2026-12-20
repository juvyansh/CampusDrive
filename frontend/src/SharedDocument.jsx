
import { useEffect, useState } from "react";
import "./SharedDocument.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5050";

// Generate a Supabase URL that requests an actual file download
function createDownloadUrl(signedUrl, fileName) {
  if (!signedUrl) return "";

  try {
    const url = new URL(signedUrl);

    // Supabase uses this parameter to return the file as an attachment
    url.searchParams.set("download", fileName || "document");

    return url.toString();
  } catch {
    return signedUrl;
  }
}

function SharedDocument() {
  const [sharedFile, setSharedFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = window.location.pathname.split("/").pop();

    const controller = new AbortController();

    const fetchSharedDocument = async () => {
      try {
        if (!token || token === "share") {
          throw new Error("Invalid sharing link");
        }

        const response = await fetch(
          `${API_URL}/api/share/${encodeURIComponent(token)}`,
          { signal: controller.signal }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to access document");
        }

        setSharedFile(data);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchSharedDocument();

    return () => controller.abort();
  }, []);

  const fileName = sharedFile?.file_name || "";
  const extension = fileName.split(".").pop().toLowerCase();

  const isPdf = extension === "pdf";
  const isImage = ["png", "jpg", "jpeg"].includes(extension);

  // Keep preview and download URLs separate
  const previewUrl = sharedFile?.download_url || "";

  const downloadUrl = createDownloadUrl(
    previewUrl,
    fileName
  );

  return (
    <div className="shared-page">
      <nav className="shared-navbar">
        <div className="shared-logo">
          <span>C</span>
          CampusDrive
        </div>
        <span>Secure Document Sharing</span>
      </nav>

      <main className="shared-content">
        {loading ? (
          <div className="shared-card">
            <div className="shared-spinner"></div>
            <h2>Verifying your link...</h2>
            <p>Please wait while we retrieve your document.</p>
          </div>
        ) : error ? (
          <div className="shared-card">
            <div className="shared-error-icon">!</div>
            <h2>Document unavailable</h2>
            <p>{error}</p>
            <a href="/" className="shared-back-button">
              Back to CampusDrive
            </a>
          </div>
        ) : (
          <div className="shared-document-container">
            <section className="shared-card">
              <div className="shared-file-icon">
                {isPdf ? "PDF" : isImage ? "IMG" : "FILE"}
              </div>

              <span className="shared-eyebrow">
                SHARED DOCUMENT
              </span>

              <h1>{fileName}</h1>

              <p>
                This document has been securely shared with you
                through CampusDrive.
              </p>

              <div className="shared-expiry">
                Link expires:{" "}
                {new Date(
                  sharedFile.expires_at
                ).toLocaleString()}
              </div>

              <a
                href={downloadUrl}
                download={fileName}
                className="shared-download-button"
              >
                Download Document ↓
              </a>

              <p className="shared-security">
                Secure temporary access · No account required
              </p>
            </section>

            {/* Read-only document preview */}
            <section className="preview-container">
              <div className="preview-heading">
                <h2>Document Preview</h2>
                <span>Read-only</span>
              </div>

              {isPdf ? (
                <iframe
                  src={previewUrl}
                  title={`Preview of ${fileName}`}
                  className="pdf-preview"
                />
              ) : isImage ? (
                <div className="image-preview">
                  <img
                    src={previewUrl}
                    alt={fileName}
                  />
                </div>
              ) : (
                <div className="preview-unavailable">
                  <h3>Preview unavailable</h3>
                  <p>
                    This file format cannot be previewed here.
                    Please use the Download Document button.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="shared-footer">
        © 2026 CampusDrive. Secure academic document management.
      </footer>
    </div>
  );
}

export default SharedDocument;
