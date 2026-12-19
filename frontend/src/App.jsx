
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import "./App.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5050";

// Upload helper with progress tracking
function uploadFileWithProgress({ url, token, file, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.timeout = 120000;

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      let data;

      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("Invalid server response"));
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.success) {
        resolve(data);
      } else {
        reject(new Error(data.message || "Upload failed"));
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Network error during upload"));
    });

    xhr.addEventListener("timeout", () => {
      reject(new Error("Upload timed out. Please try again."));
    });

    const formData = new FormData();
    formData.append("file", file);
    xhr.send(formData);
  });
}

function App() {
  // Authentication
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Restore saved session
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem("campusdrive_token");
      const savedUser = localStorage.getItem("campusdrive_user");

      return token && savedUser ? JSON.parse(savedUser) : null;
    } catch {
      localStorage.removeItem("campusdrive_token");
      localStorage.removeItem("campusdrive_user");
      return null;
    }
  });

  // Dashboard data
  const [documents, setDocuments] = useState([]);
  const [storage, setStorage] = useState(null);

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [docsLoading, setDocsLoading] = useState(() => {
    return Boolean(
      localStorage.getItem("campusdrive_token") &&
      localStorage.getItem("campusdrive_user")
    );
  });

  // Upload states
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  const fileInputRef = useRef(null);

  // Search, filter and sorting
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");

  // Sharing and versions
  const [shareLinks, setShareLinks] = useState({});
  const [versionHistories, setVersionHistories] = useState({});
  const [loadingVersionId, setLoadingVersionId] = useState(null);
  const [versionUploadProgress, setVersionUploadProgress] = useState({});

  // Clear invalid session
  const clearSession = useCallback(() => {
    localStorage.removeItem("campusdrive_token");
    localStorage.removeItem("campusdrive_user");

    setUser(null);
    setDocuments([]);
    setStorage(null);
    setDocsLoading(false);
    setMessage("Your session has expired. Please sign in again.");
  }, []);

  // Fetch documents
  const fetchDocuments = useCallback(async (token) => {
    try {
      const response = await fetch(`${API_URL}/api/documents`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (response.status === 401 || response.status === 403) {
        clearSession();
        return;
      }

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load documents");
      }

      setDocuments(data.documents || []);

    } catch (error) {
      setMessage(error.message);
    } finally {
      setDocsLoading(false);
    }
  }, [clearSession]);

  // Fetch storage usage
  const fetchStorage = useCallback(async (token) => {
    try {
      const response = await fetch(
        `${API_URL}/api/documents/storage/usage`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (response.status === 401 || response.status === 403) {
        clearSession();
        return;
      }

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load storage usage");
      }

      setStorage(data.storage);

    } catch (error) {
      setMessage(error.message);
    }
  }, [clearSession]);

  // Restore dashboard after login or refresh
  useEffect(() => {
    if (!user) return;

    const token = localStorage.getItem("campusdrive_token");

    if (!token) return;

    let active = true;
    const controller = new AbortController();

    const loadDashboard = async () => {
      try {
        const requestOptions = {
          headers: {
            Authorization: `Bearer ${token}`
          },
          signal: controller.signal
        };

        const [documentsResponse, storageResponse] = await Promise.all([
          fetch(`${API_URL}/api/documents`, requestOptions),
          fetch(
            `${API_URL}/api/documents/storage/usage`,
            requestOptions
          )
        ]);

        if (
          documentsResponse.status === 401 ||
          documentsResponse.status === 403 ||
          storageResponse.status === 401 ||
          storageResponse.status === 403
        ) {
          const error = new Error("Your session has expired.");
          error.name = "SessionExpiredError";
          throw error;
        }

        const [documentsData, storageData] = await Promise.all([
          documentsResponse.json(),
          storageResponse.json()
        ]);

        if (!documentsResponse.ok || !documentsData.success) {
          throw new Error(
            documentsData.message || "Could not load documents"
          );
        }

        if (!storageResponse.ok || !storageData.success) {
          throw new Error(
            storageData.message || "Could not load storage usage"
          );
        }

        if (!active) return;

        setDocuments(documentsData.documents || []);
        setStorage(storageData.storage);

      } catch (error) {
        if (!active || error.name === "AbortError") return;

        if (error.name === "SessionExpiredError") {
          clearSession();
          return;
        }

        setMessage(error.message);

      } finally {
        if (active) {
          setDocsLoading(false);
        }
      }
    };

    loadDashboard();

    return () => {
      active = false;
      controller.abort();
    };
  }, [user, clearSession]);

  // Login and registration
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const endpoint = isLogin ? "login" : "register";

      const body = isLogin
        ? { email, password }
        : { name, roll_no: rollNo, email, password };

      const response = await fetch(
        `${API_URL}/api/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(body)
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Request failed");
      }

      if (isLogin) {
        if (!data.token || !data.user) {
          throw new Error("Invalid login response");
        }

        localStorage.setItem("campusdrive_token", data.token);
        localStorage.setItem(
          "campusdrive_user",
          JSON.stringify(data.user)
        );

        setDocsLoading(true);
        setUser(data.user);
        setMessage("Login successful!");

      } else {
        setMessage("Registration successful! Please sign in.");
        setIsLogin(true);
        setName("");
        setRollNo("");
        setPassword("");
      }

    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Refresh dashboard
  const refreshDashboard = async () => {
    const token = localStorage.getItem("campusdrive_token");

    if (!token) {
      clearSession();
      return;
    }

    setDocsLoading(true);

    await Promise.all([
      fetchDocuments(token),
      fetchStorage(token)
    ]);
  };

  // Upload document
  const handleUpload = async (e) => {
    e.preventDefault();

    if (!selectedFile) {
      setMessage("Please select a file first.");
      return;
    }

    try {
      setUploading(true);
      setUploadProgress(0);
      setMessage("");

      const token = localStorage.getItem("campusdrive_token");

      const data = await uploadFileWithProgress({
        url: `${API_URL}/api/documents/upload`,
        token,
        file: selectedFile,
        onProgress: setUploadProgress
      });

      setMessage(data.message || "Document uploaded successfully!");

      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      await refreshDashboard();

    } catch (error) {
      setMessage(error.message);
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  // Create sharing link
  const handleShare = async (documentId) => {
    try {
      setMessage("");

      const token = localStorage.getItem("campusdrive_token");

      const response = await fetch(
        `${API_URL}/api/share/${documentId}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not create sharing link");
      }

      const shareToken = new URL(data.share_url).pathname
        .split("/")
        .filter(Boolean)
        .pop();

      if (!shareToken) {
        throw new Error("Invalid sharing link");
      }

      const frontendShareUrl =
        `${window.location.origin}/share/${shareToken}`;

      setShareLinks((previous) => ({
        ...previous,
        [documentId]: {
          ...data,
          share_url: frontendShareUrl
        }
      }));

      setMessage("Sharing link created successfully!");

    } catch (error) {
      setMessage(error.message);
    }
  };

  // Copy sharing link
  const handleCopyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Sharing link copied successfully!");
    } catch {
      setMessage("Could not copy link. Please copy it manually.");
    }
  };

  // Revoke sharing link
  const handleRevokeShare = async (documentId) => {
    const share = shareLinks[documentId];

    if (!share?.share_link_id) {
      setMessage("Sharing link ID is unavailable.");
      return;
    }

    if (!window.confirm("Are you sure you want to revoke this link?")) {
      return;
    }

    try {
      const token = localStorage.getItem("campusdrive_token");

      const response = await fetch(
        `${API_URL}/api/share/${share.share_link_id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not revoke link");
      }

      setShareLinks((previous) => {
        const updated = { ...previous };
        delete updated[documentId];
        return updated;
      });

      setMessage("Sharing link revoked successfully!");

    } catch (error) {
      setMessage(error.message);
    }
  };

  // Fetch version history
  const handleViewVersions = async (documentId) => {
    try {
      setLoadingVersionId(documentId);

      const token = localStorage.getItem("campusdrive_token");

      const response = await fetch(
        `${API_URL}/api/versions/${documentId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load versions");
      }

      setVersionHistories((previous) => ({
        ...previous,
        [documentId]: data.versions
      }));

    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoadingVersionId(null);
    }
  };

  // Upload new version
  const handleUploadVersion = async (documentId, file) => {
    if (!file) return;

    try {
      setVersionUploadProgress((previous) => ({
        ...previous,
        [documentId]: 0
      }));

      const token = localStorage.getItem("campusdrive_token");

      const data = await uploadFileWithProgress({
        url: `${API_URL}/api/versions/${documentId}`,
        token,
        file,
        onProgress: (percentage) => {
          setVersionUploadProgress((previous) => ({
            ...previous,
            [documentId]: percentage
          }));
        }
      });

      setMessage(
        `Version ${data.current_version} uploaded successfully!`
      );

      await refreshDashboard();
      await handleViewVersions(documentId);

    } catch (error) {
      setMessage(error.message);
    } finally {
      setVersionUploadProgress((previous) => {
        const updated = { ...previous };
        delete updated[documentId];
        return updated;
      });
    }
  };

  // Delete document
  const handleDelete = async (id) => {
    if (!window.confirm("Delete this document and its complete history?")) {
      return;
    }

    try {
      const token = localStorage.getItem("campusdrive_token");

      const response = await fetch(
        `${API_URL}/api/documents/${id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Deletion failed");
      }

      setMessage("Document deleted successfully!");

      setShareLinks((previous) => {
        const updated = { ...previous };
        delete updated[id];
        return updated;
      });

      setVersionHistories((previous) => {
        const updated = { ...previous };
        delete updated[id];
        return updated;
      });

      await refreshDashboard();

    } catch (error) {
      setMessage(error.message);
    }
  };

  // Logout
  const handleLogout = () => {
    localStorage.removeItem("campusdrive_token");
    localStorage.removeItem("campusdrive_user");

    setUser(null);
    setDocuments([]);
    setStorage(null);
    setDocsLoading(false);
    setPassword("");
    setMessage("");
    setSearchTerm("");
    setTypeFilter("all");
    setSortOrder("newest");
    setShareLinks({});
    setVersionHistories({});
    setSelectedFile(null);
  };

  // Format file size
  const formatSize = (bytes) => {
    return bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Determine file category
  const getFileCategory = (doc) => {
    const type = (doc.file_type || "").toLowerCase();
    const fileName = (doc.file_name || "").toLowerCase();

    if (type === "application/pdf" || fileName.endsWith(".pdf")) {
      return "pdf";
    }

    if (
      type.startsWith("image/") ||
      /\.(png|jpg|jpeg)$/i.test(fileName)
    ) {
      return "image";
    }

    if (
      fileName.endsWith(".docx") ||
      type.includes("wordprocessingml")
    ) {
      return "docx";
    }

    return "other";
  };

  // Filter documents
  const filteredDocuments = documents.filter((doc) => {
    const matchesName = doc.file_name
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());

    const category = getFileCategory(doc);
    const matchesType =
      typeFilter === "all" || category === typeFilter;

    return matchesName && matchesType;
  });

  // Sort documents
  const sortedDocuments = [...filteredDocuments].sort((a, b) => {
    switch (sortOrder) {
      case "oldest":
        return new Date(a.createdAt) - new Date(b.createdAt);

      case "az":
        return a.file_name.localeCompare(b.file_name);

      case "za":
        return b.file_name.localeCompare(a.file_name);

      case "largest":
        return (b.file_size || 0) - (a.file_size || 0);

      case "smallest":
        return (a.file_size || 0) - (b.file_size || 0);

      case "newest":
      default:
        return new Date(b.createdAt) - new Date(a.createdAt);
    }
  });

  // Login and registration
  if (!user) {
    return (
      <div className="app-container">
        <nav className="navbar">
          <div className="logo">
            <span className="logo-icon">C</span>
            CampusDrive
          </div>
          <span className="nav-tag">Student Workspace</span>
        </nav>

        <main className="main-content">
          <section className="hero-section">
            <span className="eyebrow">YOUR ACADEMIC CLOUD</span>
            <h1>
              Everything you need.
              <br />
              <span>One secure space.</span>
            </h1>
            <p>
              Store, organize, share and manage all your academic
              documents in one place.
            </p>
            <div className="features">
              <div>✓ Secure cloud storage</div>
              <div>✓ Easy document sharing</div>
              <div>✓ Version history</div>
            </div>
          </section>

          <section className="auth-card">
            <div className="auth-heading">
              <h2>{isLogin ? "Welcome back" : "Create your account"}</h2>
              <p>
                {isLogin
                  ? "Sign in to access your documents."
                  : "Join CampusDrive and manage your files."}
              </p>
            </div>

            <div className="auth-tabs">
              <button
                className={isLogin ? "active" : ""}
                onClick={() => {
                  setIsLogin(true);
                  setMessage("");
                }}
              >
                Sign In
              </button>
              <button
                className={!isLogin ? "active" : ""}
                onClick={() => {
                  setIsLogin(false);
                  setMessage("");
                }}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {!isLogin && (
                <>
                  <label>Full Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    required
                  />

                  <label>Roll Number</label>
                  <input
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    placeholder="Enter your roll number"
                    required
                  />
                </>
              )}

              <label>Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                required
              />

              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                minLength={8}
              />

              <button
                className="submit-button"
                type="submit"
                disabled={loading}
              >
                {loading
                  ? "Please wait..."
                  : isLogin
                    ? "Sign In to CampusDrive"
                    : "Create Account"}
                <span>→</span>
              </button>

              {message && (
                <p className="form-message">{message}</p>
              )}
            </form>

            <div className="auth-footer">
              Your academic files, protected and organized.
            </div>
          </section>
        </main>

        <footer>© 2026 CampusDrive. Built for students.</footer>
      </div>
    );
  }

  // Dashboard
  return (
    <div className="app-container">
      <nav className="navbar">
        <div className="logo">
          <span className="logo-icon">C</span>
          CampusDrive
        </div>
        <button className="logout-button" onClick={handleLogout}>
          Logout
        </button>
      </nav>

      <main className="dashboard">
        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">STUDENT WORKSPACE</span>
            <h1>Welcome, {user.name}!</h1>
            <p>Manage all your academic documents in one place.</p>
          </div>
          <button
            className="refresh-button"
            onClick={refreshDashboard}
            disabled={docsLoading}
          >
            {docsLoading ? "Loading..." : "↻ Refresh"}
          </button>
        </div>

        <div className="dashboard-stats">
          <div className="stat-card">
            <span>Total Documents</span>
            <h2>{documents.length}</h2>
          </div>
          <div className="stat-card">
            <span>Storage Used</span>
            <h2>{storage ? `${storage.used_mb} MB` : "Loading..."}</h2>
          </div>
          <div className="stat-card">
            <span>Available Storage</span>
            <h2>
              {storage ? `${storage.available_mb} MB` : "Loading..."}
            </h2>
          </div>
        </div>

        {storage && (
          <div className="storage-progress">
            <div className="storage-progress-heading">
              <strong>Storage Usage</strong>
              <span>
                {storage.used_mb} MB / {storage.quota_mb} MB
                {" · "}
                {storage.usage_percentage}% used
              </span>
            </div>
            <div className="storage-progress-track">
              <div
                className="storage-progress-fill"
                style={{ width: `${storage.usage_percentage}%` }}
              />
            </div>
            <p className="upload-hint">
              {storage.previous_versions} previous versions retained.
            </p>
          </div>
        )}

        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}

        {/* Upload */}
        <section className="upload-section">
          <h2>Upload a Document</h2>
          <p>Select a PDF, image or DOCX file.</p>

          <form onSubmit={handleUpload} className="upload-form">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.docx"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setUploadProgress(null);
              }}
              disabled={uploading}
            />

            {selectedFile && (
              <p className="selected-file">
                Selected: {selectedFile.name} · {formatSize(selectedFile.size)}
              </p>
            )}

            <button
              type="submit"
              className="submit-button upload-button"
              disabled={uploading || !selectedFile}
            >
              {uploading ? "Uploading..." : "Upload Document"}
            </button>
          </form>

          {uploadProgress !== null && (
            <div className="upload-progress">
              <div className="upload-progress-heading">
                <span>Uploading your document...</span>
                <strong>{uploadProgress}%</strong>
              </div>
              <div className="upload-progress-track">
                <div
                  className="upload-progress-fill"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <p className="upload-hint">
            Maximum file size: 15 MB. Supported: PDF, PNG, JPG and DOCX.
          </p>
        </section>

        {/* Documents */}
        <section className="documents-section">
          <div className="section-heading">
            <div>
              <h2>My Documents</h2>
              <p>
                Showing {sortedDocuments.length} of {documents.length} documents
              </p>
            </div>
          </div>

          <div className="document-filters">
            <input
              type="search"
              placeholder="Search document name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">All file types</option>
              <option value="pdf">PDF</option>
              <option value="image">Images</option>
              <option value="docx">DOCX</option>
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="az">Name: A to Z</option>
              <option value="za">Name: Z to A</option>
              <option value="largest">Largest first</option>
              <option value="smallest">Smallest first</option>
            </select>

            <button
              type="button"
              className="refresh-button"
              onClick={() => {
                setSearchTerm("");
                setTypeFilter("all");
                setSortOrder("newest");
              }}
            >
              Reset
            </button>
          </div>

          {docsLoading ? (
            <p>Loading documents...</p>
          ) : sortedDocuments.length === 0 ? (
            <div className="empty-state">
              <h3>
                {documents.length === 0
                  ? "No documents yet"
                  : "No matching documents"}
              </h3>
              <p>
                {documents.length === 0
                  ? "Your uploaded files will appear here."
                  : "Try another search term or file type."}
              </p>
            </div>
          ) : (
            <div className="document-list">
              {sortedDocuments.map((doc) => (
                <div className="document-card" key={doc.id}>
                  <div className="document-icon">FILE</div>

                  <div className="document-info">
                    <h3>{doc.file_name}</h3>
                    <p>
                      {formatSize(doc.file_size)} ·{" "}
                      {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="document-actions">
                    <a
                      href={doc.download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="download-button"
                    >
                      Download
                    </a>

                    <button
                      className="action-button"
                      onClick={() => handleShare(doc.id)}
                    >
                      Share
                    </button>

                    <button
                      className="action-button"
                      onClick={() => handleViewVersions(doc.id)}
                      disabled={loadingVersionId === doc.id}
                    >
                      {loadingVersionId === doc.id ? "Loading..." : "Versions"}
                    </button>

                    <button
                      className="delete-button"
                      onClick={() => handleDelete(doc.id)}
                    >
                      Delete
                    </button>
                  </div>

                  {shareLinks[doc.id] && (
                    <div className="share-panel">
                      <p>Sharing link created:</p>
                      <input
                        readOnly
                        value={shareLinks[doc.id].share_url}
                        onClick={(e) => e.target.select()}
                      />
                      <p className="upload-hint">
                        Expires:{" "}
                        {new Date(
                          shareLinks[doc.id].expires_at
                        ).toLocaleString()}
                      </p>
                      <div className="document-actions">
                        <button
                          className="action-button"
                          onClick={() =>
                            handleCopyLink(shareLinks[doc.id].share_url)
                          }
                        >
                          Copy Link
                        </button>
                        <button
                          className="delete-button"
                          onClick={() => handleRevokeShare(doc.id)}
                        >
                          Revoke Link
                        </button>
                      </div>
                    </div>
                  )}

                  {versionHistories[doc.id] && (
                    <div className="version-panel">
                      <h3>Version History</h3>

                      {versionHistories[doc.id].map((version) => (
                        <div
                          className="version-row"
                          key={version.version_number}
                        >
                          <div>
                            <strong>
                              Version {version.version_number}
                            </strong>
                            {version.is_current && (
                              <span className="current-badge">Current</span>
                            )}
                            <p>{formatSize(version.file_size)}</p>
                          </div>

                          <a
                            href={version.download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="download-button"
                          >
                            Download
                          </a>
                        </div>
                      ))}

                      <label className="version-upload-label">
                        Upload a new version
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.docx"
                          disabled={loadingVersionId === doc.id}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              handleUploadVersion(doc.id, file);
                              e.target.value = "";
                            }
                          }}
                        />
                      </label>

                      {versionUploadProgress[doc.id] !== undefined && (
                        <div className="upload-progress">
                          <div className="upload-progress-heading">
                            <span>Uploading new version...</span>
                            <strong>
                              {versionUploadProgress[doc.id]}%
                            </strong>
                          </div>
                          <div className="upload-progress-track">
                            <div
                              className="upload-progress-fill"
                              style={{
                                width: `${versionUploadProgress[doc.id]}%`
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
