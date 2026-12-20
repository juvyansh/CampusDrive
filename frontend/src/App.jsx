          
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5050";

const ICON_PATHS = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
  files: "M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2h7.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z",
  pdf: "M6 2.75h8l4 4V21H6a2 2 0 0 1-2-2V4.75a2 2 0 0 1 2-2z M14 3v4h4 M7 13h10 M7 16h7",
  image: "M4 4h16v16H4z M4 16l5-5 4 4 3-3 4 4 M15.5 8.5h.01",
  word: "M6 2.75h8l4 4V21H6a2 2 0 0 1-2-2V4.75a2 2 0 0 1 2-2z M14 3v4h4 M7 12l1.2 5 1.8-3 1.8 3L13 12",
  search: "m20 20-4.5-4.5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z",
  upload: "M12 16V4 M7 9l5-5 5 5 M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3",
  download: "M12 4v12 M7 11l5 5 5-5 M4 20h16",
  share: "M12 16V4 M7 9l5-5 5 5 M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6",
  history: "M3 12a9 9 0 1 0 2.64-6.36L3 8 M3 3v5h5 M12 7v5l3 2",
  trash: "M4 7h16 M10 11v6 M14 11v6 M5 7l1 14h12l1-14 M9 7V4h6v3",
  grid: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
  list: "M8 6h13 M8 12h13 M8 18h13 M3.5 6h.01 M3.5 12h.01 M3.5 18h.01",
  close: "M18 6 6 18 M6 6l12 12",
  check: "m5 12 4 4L19 6",
  cloud: "M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 8a4 4 0 0 0 1 10z",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  plus: "M12 5v14 M5 12h14",
  menu: "M4 6h16 M4 12h16 M4 18h16"
};

function Icon({ name, size = 18, strokeWidth = 1.8 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name] || ICON_PATHS.files} />
    </svg>
  );
}

function uploadFileWithProgress({ url, token, tenantId, file, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("X-Tenant-ID", tenantId || "");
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

    xhr.addEventListener("error", () => reject(new Error("Network error during upload")));
    xhr.addEventListener("timeout", () => reject(new Error("Upload timed out. Please try again.")));

    const formData = new FormData();
    formData.append("file", file);
    xhr.send(formData);
  });
}

function getDocumentId(doc) {
  return doc.id || doc._id;
}

function getFileCategory(doc) {
  const type = (doc.file_type || "").toLowerCase();
  const fileName = (doc.file_name || "").toLowerCase();

  if (type === "application/pdf" || fileName.endsWith(".pdf")) return "pdf";
  if (type.startsWith("image/") || /\.(png|jpg|jpeg|webp)$/i.test(fileName)) return "image";
  if (fileName.endsWith(".docx") || type.includes("wordprocessingml")) return "docx";
  return "other";
}

function getFileExtension(fileName = "") {
  const parts = fileName.split(".");
  return parts.length > 1 ? parts.pop().toUpperCase() : "FILE";
}

function formatSize(bytes = 0) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(date) {
  if (!date) return "Recently added";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? "Recently added"
    : parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function FileTypeIcon({ doc }) {
  const category = getFileCategory(doc);
  const icon = category === "pdf" ? "pdf" : category === "image" ? "image" : category === "docx" ? "word" : "files";
  const extension = getFileExtension(doc.file_name);

  return (
    <div className={`file-type-icon file-type-${category}`}>
      <Icon name={icon} size={23} />
      <span>{extension}</span>
    </div>
  );
}


function WorkspacePanel({ token, activeTenant, onSelect, onMessage }) {
  const [tenants, setTenants] = useState([]);
  const [workspaceName, setWorkspaceName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);

  const loadTenants = async (preferredId = "") => {
    const response = await fetch(`${API_URL}/api/tenants`, {
      headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
    });
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Could not load workspaces");
    }

    const list = data.tenants || [];
    setTenants(list);

    const savedId = preferredId ||
      localStorage.getItem("campusdrive_tenant");

    const selected =
      list.find(item => String(item.id) === String(savedId)) ||
      list[0] || null;

    if (selected) {
      localStorage.setItem("campusdrive_tenant", selected.id);
    } else {
      localStorage.removeItem("campusdrive_tenant");
    }

    onSelect(selected);
  };

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await fetch(`${API_URL}/api/tenants`, {
          headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
        });
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Could not load workspaces");
        }

        if (!active) return;

        const list = data.tenants || [];
        setTenants(list);

        const savedId = localStorage.getItem("campusdrive_tenant");
        const selected =
          list.find(item => String(item.id) === String(savedId)) ||
          list[0] || null;

        if (selected) {
          localStorage.setItem("campusdrive_tenant", selected.id);
        } else {
          localStorage.removeItem("campusdrive_tenant");
        }

        onSelect(selected);
      } catch (error) {
        if (active) onMessage(error.message, "error");
      }
    };

    if (token) load();

    return () => {
      active = false;
    };
  }, [token, onMessage, onSelect]);

  const handleCreate = async (event) => {
    event.preventDefault();

    try {
      setBusy(true);

      const response = await fetch(`${API_URL}/api/tenants`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ name: workspaceName.trim() })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not create workspace");
      }

      await loadTenants(data.tenant.id);
      setWorkspaceName("");
      onMessage("Workspace created successfully.");
    } catch (error) {
      onMessage(error.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (event) => {
    event.preventDefault();

    try {
      setBusy(true);

      const response = await fetch(`${API_URL}/api/tenants/join`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ invite_code: inviteCode.trim() })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not join workspace");
      }

      await loadTenants(data.tenant.id);
      setInviteCode("");
      onMessage("Successfully joined workspace.");
    } catch (error) {
      onMessage(error.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    width: "100%",
    minWidth: 0,
    padding: "8px",
    borderRadius: "7px",
    border: "1px solid #ddd",
    fontSize: "12px",
    boxSizing: "border-box"
  };

  const buttonStyle = {
    width: "100%",
    padding: "8px",
    borderRadius: "7px",
    border: "1px solid #ddd",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: 600
  };

  return (
    <div style={{ padding: "10px 12px", display: "grid", gap: "9px" }}>
      <select
        aria-label="Select workspace"
        value={activeTenant?.id || ""}
        onChange={(event) => {
          const selected = tenants.find(
            item => String(item.id) === event.target.value
          );
          if (selected) onSelect(selected);
        }}
        style={inputStyle}
        disabled={tenants.length === 0}
      >
        {tenants.length === 0 && <option value="">No workspace yet</option>}
        {tenants.map(tenant => (
          <option key={tenant.id} value={tenant.id}>
            {tenant.name} ({tenant.role})
          </option>
        ))}
      </select>

      {activeTenant?.invite_code && (
        <div style={{ fontSize: "11px", overflowWrap: "anywhere" }}>
          <strong>Invite code:</strong> {activeTenant.invite_code}
        </div>
      )}

      <form onSubmit={handleCreate} style={{ display: "grid", gap: "6px" }}>
        <input
          value={workspaceName}
          onChange={event => setWorkspaceName(event.target.value)}
          placeholder="New workspace name"
          aria-label="New workspace name"
          maxLength={100}
          style={inputStyle}
        />
        <button
          type="submit"
          disabled={busy || !workspaceName.trim()}
          style={buttonStyle}
        >
          + Create workspace
        </button>
      </form>

      <form onSubmit={handleJoin} style={{ display: "grid", gap: "6px" }}>
        <input
          value={inviteCode}
          onChange={event => setInviteCode(event.target.value.toUpperCase())}
          placeholder="Enter invite code"
          aria-label="Workspace invite code"
          style={inputStyle}
        />
        <button
          type="submit"
          disabled={busy || !inviteCode.trim()}
          style={buttonStyle}
        >
          Join workspace
        </button>
      </form>
    </div>
  );
}

function App() {
  // Authentication
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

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

  const [activeTenant, setActiveTenant] = useState(null);

  // Dashboard state
  const [documents, setDocuments] = useState([]);
  const [storage, setStorage] = useState(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [loading, setLoading] = useState(false);
  const [docsLoading, setDocsLoading] = useState(() => Boolean(
    localStorage.getItem("campusdrive_token") && localStorage.getItem("campusdrive_user")
  ));

  // Upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  // File manager state
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [viewMode, setViewMode] = useState("grid");
  const [activeSection, setActiveSection] = useState("overview");

  // Sharing and versions
  const [shareLinks, setShareLinks] = useState({});
  const [versionHistories, setVersionHistories] = useState({});
  const [loadingVersionId, setLoadingVersionId] = useState(null);
  const [versionUploadProgress, setVersionUploadProgress] = useState({});
  const [activities, setActivities] = useState([]);
  const [members, setMembers] = useState([]);
  const [panelLoading, setPanelLoading] = useState(false);

  const clearSession = useCallback(() => {
    localStorage.removeItem("campusdrive_token");
    localStorage.removeItem("campusdrive_user");
    localStorage.removeItem("campusdrive_tenant");
    setActiveTenant(null);
    setUser(null);
    setDocuments([]);
    setStorage(null);
    setDocsLoading(false);
    setMessage("Your session has expired. Please sign in again.");
    setMessageType("error");
  }, []);

  const showMessage = useCallback((text, type = "success") => {
    setMessage(text);
    setMessageType(type);
  }, []);

  const selectTenant = useCallback((tenant) => {
    if (!tenant) {
      setActiveTenant(null);
      setDocuments([]);
      setStorage(null);
      return;
    }
    if (String(activeTenant?.id) === String(tenant.id)) return;
    localStorage.setItem("campusdrive_tenant", tenant.id);
    setActiveTenant(tenant);
    setDocuments([]);
    setStorage(null);
    setShareLinks({});
    setVersionHistories({});
    setDocsLoading(true);
  }, [activeTenant?.id]);

  const fetchDocuments = useCallback(async (token) => {
    try {
      const response = await fetch(`${API_URL}/api/documents`, {
        headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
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
      showMessage(error.message, "error");
    } finally {
      setDocsLoading(false);
    }
  }, [clearSession, activeTenant]);

  const fetchStorage = useCallback(async (token) => {
    try {
      const response = await fetch(`${API_URL}/api/documents/storage/usage`, {
        headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
      });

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
      showMessage(error.message, "error");
    }
  }, [clearSession, activeTenant]);

  // Initial dashboard load
  useEffect(() => {
    if (!user || !activeTenant?.id) return undefined;

    const token = localStorage.getItem("campusdrive_token");
    if (!token) return undefined;

    let active = true;
    const controller = new AbortController();

    const loadDashboard = async () => {
      try {
        const options = {
          headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" },
          signal: controller.signal
        };

        const [documentsResponse, storageResponse] = await Promise.all([
          fetch(`${API_URL}/api/documents`, options),
          fetch(`${API_URL}/api/documents/storage/usage`, options)
        ]);

        if ([documentsResponse.status, storageResponse.status].some((status) => status === 401 || status === 403)) {
          const error = new Error("Your session has expired. Please sign in again.");
          error.name = "SessionExpiredError";
          throw error;
        }

        const [documentsData, storageData] = await Promise.all([
          documentsResponse.json(),
          storageResponse.json()
        ]);

        if (!documentsResponse.ok || !documentsData.success) {
          throw new Error(documentsData.message || "Could not load documents");
        }
        if (!storageResponse.ok || !storageData.success) {
          throw new Error(storageData.message || "Could not load storage usage");
        }

        if (!active) return;
        setDocuments(documentsData.documents || []);
        setStorage(storageData.storage);
      } catch (error) {
        if (!active || error.name === "AbortError") return;
        if (error.name === "SessionExpiredError") {
          clearSession();
        } else {
          setMessage(error.message);
          setMessageType("error");
        }
      } finally {
        if (active) setDocsLoading(false);
      }
    };

    loadDashboard();
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, activeTenant, clearSession]);

  const refreshDashboard = async () => {
    const token = localStorage.getItem("campusdrive_token");
    if (!token) {
      clearSession();
      return;
    }
    if (!activeTenant?.id) {
      showMessage("Please select a workspace first.", "error");
      return;
    }
    setDocsLoading(true);
    await Promise.all([fetchDocuments(token), fetchStorage(token)]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const endpoint = isLogin ? "login" : "register";
      const body = isLogin
        ? { email, password }
        : { name, roll_no: rollNo, email, password };

      const response = await fetch(`${API_URL}/api/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Request failed");
      }

      if (isLogin) {
        if (!data.token || !data.user) throw new Error("Invalid login response");
        localStorage.setItem("campusdrive_token", data.token);
        localStorage.setItem("campusdrive_user", JSON.stringify(data.user));
        setDocsLoading(true);
        setUser(data.user);
        showMessage("Welcome back! Your workspace is ready.");
      } else {
        showMessage("Account created successfully. Please sign in.");
        setIsLogin(true);
        setName("");
        setRollNo("");
        setPassword("");
      }
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const chooseFile = (file) => {
    if (!file) return;
    setSelectedFile(file);
    setUploadProgress(null);
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!selectedFile) {
      showMessage("Choose a document before uploading.", "error");
      return;
    }
    if (!activeTenant?.id) {
      showMessage("Please select a workspace first.", "error");
      return;
    }

    try {
      setUploading(true);
      setUploadProgress(0);
      setMessage("");
      const token = localStorage.getItem("campusdrive_token");
      if (!token) throw new Error("Please sign in again.");

      const data = await uploadFileWithProgress({
        url: `${API_URL}/api/documents/upload`,
        token,
        tenantId: activeTenant.id,
        file: selectedFile,
        onProgress: setUploadProgress
      });

      showMessage(data.message || "Document uploaded successfully.");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await refreshDashboard();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleShare = async (documentId) => {
    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(`${API_URL}/api/share/${documentId}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not create sharing link");
      }

      const shareToken = new URL(data.share_url).pathname.split("/").filter(Boolean).pop();
      if (!shareToken) throw new Error("Invalid sharing link");
      const frontendShareUrl = `${window.location.origin}/share/${shareToken}`;

      setShareLinks((previous) => ({
        ...previous,
        [documentId]: { ...data, share_url: frontendShareUrl }
      }));
      showMessage("A secure sharing link has been created.");
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleCopyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      showMessage("Sharing link copied to clipboard.");
    } catch {
      showMessage("Could not copy the link. Please copy it manually.", "error");
    }
  };

  const handleRevokeShare = async (documentId) => {
    const share = shareLinks[documentId];
    if (!share?.share_link_id) {
      showMessage("Sharing link ID is unavailable.", "error");
      return;
    }
    if (!window.confirm("Revoke this sharing link? Anyone using it will lose access.")) return;

    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(`${API_URL}/api/share/${share.share_link_id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Could not revoke link");

      setShareLinks((previous) => {
        const updated = { ...previous };
        delete updated[documentId];
        return updated;
      });
      showMessage("Sharing link revoked.");
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleViewVersions = async (documentId) => {
    try {
      setLoadingVersionId(documentId);
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(`${API_URL}/api/versions/${documentId}`, {
        headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Could not load versions");

      setVersionHistories((previous) => ({ ...previous, [documentId]: data.versions || [] }));
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setLoadingVersionId(null);
    }
  };


  const fetchActivities = async () => {
    try {
      setPanelLoading(true);
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(`${API_URL}/api/activity?limit=50`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Tenant-ID": activeTenant?.id || ""
        }
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load activity");
      }
      setActivities(data.activities || []);
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setPanelLoading(false);
    }
  };

  const fetchMembers = async () => {
    try {
      setPanelLoading(true);
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(`${API_URL}/api/tenants/members`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Tenant-ID": activeTenant?.id || ""
        }
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load members");
      }
      setMembers(data.members || []);
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setPanelLoading(false);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!window.confirm(`Remove ${member.name} from this workspace?`)) return;
    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(
        `${API_URL}/api/tenants/members/${member.user_id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Tenant-ID": activeTenant?.id || ""
          }
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not remove member");
      }
      showMessage("Member removed successfully.");
      await fetchMembers();
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleRegenerateInvite = async () => {
    if (!window.confirm("Regenerate this invite code? The previous code will stop working.")) return;
    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(
        `${API_URL}/api/tenants/invite-code/regenerate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Tenant-ID": activeTenant?.id || ""
          }
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not regenerate invite code");
      }
      setActiveTenant(previous => ({
        ...previous,
        invite_code: data.invite_code
      }));
      showMessage("Invite code regenerated.");
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleRestoreVersion = async (documentId, versionNumber) => {
    if (!window.confirm(`Restore version ${versionNumber}? The current file will become a previous version.`)) return;
    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(
        `${API_URL}/api/versions/${documentId}/restore/${versionNumber}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Tenant-ID": activeTenant?.id || ""
          }
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not restore version");
      }
      showMessage(data.message || "Version restored successfully.");
      await refreshDashboard();
      await handleViewVersions(documentId);
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleUploadVersion = async (documentId, file) => {
    if (!file) return;
    try {
      setVersionUploadProgress((previous) => ({ ...previous, [documentId]: 0 }));
      const token = localStorage.getItem("campusdrive_token");
      const data = await uploadFileWithProgress({
        url: `${API_URL}/api/versions/${documentId}`,
        token,
        tenantId: activeTenant?.id,
        file,
        onProgress: (percentage) => setVersionUploadProgress((previous) => ({ ...previous, [documentId]: percentage }))
      });

      showMessage(`Version ${data.current_version} uploaded successfully.`);
      await refreshDashboard();
      await handleViewVersions(documentId);
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setVersionUploadProgress((previous) => {
        const updated = { ...previous };
        delete updated[documentId];
        return updated;
      });
    }
  };


  const handleDownload = async (documentId) => {
    const downloadWindow = window.open("", "_blank");

    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(
        `${API_URL}/api/documents/${documentId}/download`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Tenant-ID": activeTenant?.id || ""
          }
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not download document");
      }

      if (downloadWindow) {
        downloadWindow.location.href = data.download_url;
      } else {
        window.open(data.download_url, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      if (downloadWindow) downloadWindow.close();
      showMessage(error.message, "error");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this document and its complete version history? This cannot be undone.")) return;
    try {
      const token = localStorage.getItem("campusdrive_token");
      const response = await fetch(`${API_URL}/api/documents/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}`, "X-Tenant-ID": activeTenant?.id || "" }
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Deletion failed");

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
      showMessage("Document and its history deleted.");
      await refreshDashboard();
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("campusdrive_token");
    localStorage.removeItem("campusdrive_user");
    localStorage.removeItem("campusdrive_tenant");
    setActiveTenant(null);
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
    setActiveSection("overview");
  };

  const filteredDocuments = useMemo(() => {
    const filtered = documents.filter((doc) => {
      const fileName = (doc.file_name || "").toLowerCase();
      const matchesName = fileName.includes(searchTerm.trim().toLowerCase());
      const matchesType = typeFilter === "all" || getFileCategory(doc) === typeFilter;
      return matchesName && matchesType;
    });

    return [...filtered].sort((a, b) => {
      switch (sortOrder) {
        case "oldest": return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        case "az": return (a.file_name || "").localeCompare(b.file_name || "");
        case "za": return (b.file_name || "").localeCompare(a.file_name || "");
        case "largest": return (b.file_size || 0) - (a.file_size || 0);
        case "smallest": return (a.file_size || 0) - (b.file_size || 0);
        default: return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
    });
  }, [documents, searchTerm, typeFilter, sortOrder]);

  const documentCounts = useMemo(() => ({
    all: documents.length,
    pdf: documents.filter((doc) => getFileCategory(doc) === "pdf").length,
    image: documents.filter((doc) => getFileCategory(doc) === "image").length,
    docx: documents.filter((doc) => getFileCategory(doc) === "docx").length
  }), [documents]);

  const storageUsed = Number(storage?.used_mb || 0);
  const storageAvailable = Number(storage?.available_mb || 0);
  const storagePercent = Math.min(100, Math.max(0, Number(storage?.usage_percentage || 0)));
  const userInitial = (user?.name || user?.email || "U").trim().charAt(0).toUpperCase();
  const firstName = (user?.name || "there").trim().split(/\s+/)[0];

  const setSection = (section, filter = "all") => {
    setActiveSection(section);
    setTypeFilter(filter);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    chooseFile(event.dataTransfer.files?.[0]);
  };

  if (!user) {
    return (
      <div className="auth-page">
        <header className="auth-topbar">
          <div className="brand-lockup">
            <span className="brand-mark"><Icon name="cloud" size={22} /></span>
            <span>Campus<span>Drive</span></span>
          </div>
          <span className="auth-top-note">Your academic workspace</span>
        </header>

        <main className="auth-layout">
          <section className="auth-intro">
            <div className="auth-eyebrow"><span className="eyebrow-dot" /> YOUR CAMPUS, IN THE CLOUD</div>
            <h1>Every document.<br /><span>Right where you need it.</span></h1>
            <p>Keep your academic work organized, accessible, and ready to share whenever you need it.</p>
            <div className="auth-feature-list">
              <div><span className="feature-check"><Icon name="check" size={14} /></span><span><strong>One organized workspace</strong><small>All your academic files in one place.</small></span></div>
              <div><span className="feature-check"><Icon name="check" size={14} /></span><span><strong>Secure sharing</strong><small>Share documents with expiring links.</small></span></div>
              <div><span className="feature-check"><Icon name="check" size={14} /></span><span><strong>Version history</strong><small>Keep track of your document updates.</small></span></div>
            </div>
            <div className="auth-decor-card">
              <div className="decor-cloud"><Icon name="cloud" size={27} /></div>
              <div><strong>Your work, in sync.</strong><span>A calmer way to manage college life.</span></div>
              <div className="decor-mini-bars"><i /><i /><i /></div>
            </div>
          </section>

          <section className="auth-card-new">
            <div className="auth-card-heading">
              <span className="auth-card-kicker">{isLogin ? "WELCOME BACK" : "GET STARTED"}</span>
              <h2>{isLogin ? "Sign in to CampusDrive" : "Create your account"}</h2>
              <p>{isLogin ? "Enter your details to access your workspace." : "Set up your student workspace in a few steps."}</p>
            </div>

            <div className="auth-tabs-new">
              <button className={isLogin ? "active" : ""} onClick={() => { setIsLogin(true); setMessage(""); }}>Sign in</button>
              <button className={!isLogin ? "active" : ""} onClick={() => { setIsLogin(false); setMessage(""); }}>Create account</button>
            </div>

            <form onSubmit={handleSubmit} className="auth-form-new">
              {!isLogin && <>
                <label htmlFor="register-name">Full name</label>
                <input id="register-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter your full name" autoComplete="name" required />
                <label htmlFor="register-roll">Roll number</label>
                <input id="register-roll" value={rollNo} onChange={(event) => setRollNo(event.target.value)} placeholder="Enter your roll number" required />
              </>}
              <label htmlFor="auth-email">Email address</label>
              <input id="auth-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@college.edu" autoComplete="email" required />
              <label htmlFor="auth-password">Password</label>
              <input id="auth-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete={isLogin ? "current-password" : "new-password"} minLength={8} required />
              <button className="auth-submit" type="submit" disabled={loading}>
                {loading ? "Please wait..." : isLogin ? "Sign in to workspace" : "Create account"}
                {!loading && <Icon name="arrow" size={17} />}
              </button>
              {message && <p className={`notice notice-${messageType}`} role="status">{message}</p>}
            </form>
            <div className="auth-secure-note"><span><Icon name="check" size={13} /></span> Your academic files stay in your workspace.</div>
          </section>
        </main>
        <footer className="auth-footer-new">© {new Date().getFullYear()} CampusDrive <span>Built for student productivity.</span></footer>
      </div>
    );
  }

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="sidebar-brand brand-lockup">
          <span className="brand-mark"><Icon name="cloud" size={21} /></span>
          <span>Campus<span>Drive</span></span>
        </div>

        <div className="sidebar-workspace-label">WORKSPACE</div>
        <WorkspacePanel
          token={localStorage.getItem("campusdrive_token")}
          activeTenant={activeTenant}
          onSelect={selectTenant}
          onMessage={showMessage}
        />
        <nav className="sidebar-nav" aria-label="Main navigation">
          <button className={activeSection === "overview" ? "nav-item active" : "nav-item"} onClick={() => setSection("overview", "all")}>
            <Icon name="overview" size={18} /><span>Overview</span>
          </button>
          <button className={activeSection === "files" && typeFilter === "all" ? "nav-item active" : "nav-item"} onClick={() => setSection("files", "all")}>
            <Icon name="files" size={18} /><span>All files</span><span className="nav-count">{documentCounts.all}</span>
          </button>
          <button className={activeSection === "activity" ? "nav-item active" : "nav-item"} onClick={() => { setActiveSection("activity"); fetchActivities(); }}>
            <Icon name="history" size={18} /><span>Activity history</span>
          </button>
          <button className={activeSection === "members" ? "nav-item active" : "nav-item"} onClick={() => { setActiveSection("members"); fetchMembers(); }}>
            <Icon name="files" size={18} /><span>Workspace members</span>
          </button>
        </nav>

        <div className="sidebar-divider" />
        <div className="sidebar-workspace-label">FILE TYPES</div>
        <nav className="sidebar-nav" aria-label="Filter by file type">
          <button className={typeFilter === "pdf" && activeSection === "files" ? "nav-item active" : "nav-item"} onClick={() => setSection("files", "pdf")}>
            <span className="nav-file-dot dot-pdf" /><span>PDF documents</span><span className="nav-count">{documentCounts.pdf}</span>
          </button>
          <button className={typeFilter === "image" && activeSection === "files" ? "nav-item active" : "nav-item"} onClick={() => setSection("files", "image")}>
            <span className="nav-file-dot dot-image" /><span>Images</span><span className="nav-count">{documentCounts.image}</span>
          </button>
          <button className={typeFilter === "docx" && activeSection === "files" ? "nav-item active" : "nav-item"} onClick={() => setSection("files", "docx")}>
            <span className="nav-file-dot dot-word" /><span>Word documents</span><span className="nav-count">{documentCounts.docx}</span>
          </button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-storage-card">
          <div className="sidebar-storage-top"><span className="sidebar-storage-icon"><Icon name="cloud" size={16} /></span><span>Storage</span></div>
          <div className="sidebar-storage-numbers"><strong>{storage ? `${storageUsed.toFixed(2)} MB` : "—"}</strong><span>of {storage?.quota_mb ?? 15} MB</span></div>
          <div className="sidebar-storage-track"><div style={{ width: `${storagePercent}%` }} /></div>
          <small>{storage ? `${storageAvailable.toFixed(2)} MB available` : "Loading storage..."}</small>
        </div>
        <div className="sidebar-user">
          <div className="user-avatar">{userInitial}</div>
          <div className="sidebar-user-info"><strong>{user.name || "Student"}</strong><span>{user.email || "CampusDrive account"}</span></div>
          <button className="sidebar-logout" onClick={handleLogout} title="Log out" aria-label="Log out"><Icon name="arrow" size={17} /></button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="breadcrumb"><span>Workspace</span><i>/</i><strong>{activeSection === "overview" ? "Overview" : typeFilter === "all" ? "All files" : typeFilter === "pdf" ? "PDF documents" : typeFilter === "image" ? "Images" : "Word documents"}</strong></div>
          <div className="topbar-actions">
            <label className="topbar-search"><Icon name="search" size={17} /><input aria-label="Search files" value={searchTerm} onChange={(event) => { setSearchTerm(event.target.value); if (event.target.value) setActiveSection("files"); }} placeholder="Search your files..." /><kbd>⌘ K</kbd></label>
            <button className="topbar-upload-button" onClick={() => fileInputRef.current?.click()}><Icon name="plus" size={16} /> Upload file</button>
            <div className="topbar-avatar" title={user.name || user.email}>{userInitial}</div>
          </div>
        </header>

        <div className="dashboard-content">
          <section className="welcome-row">
            <div>
              <div className="welcome-eyebrow">YOUR STUDENT WORKSPACE</div>
              <h1>{activeSection === "overview" ? `Good to see you, ${firstName}` : activeSection === "activity" ? "Workspace activity" : activeSection === "members" ? "Workspace members" : "Your files"}<span className="welcome-sparkle">✦</span></h1>
              <p>{activeSection === "overview" ? "Everything you need for your academic life, neatly in one place." : "Find, organize, and manage your academic documents."}</p>
            </div>
            <button className="refresh-control" onClick={refreshDashboard} disabled={docsLoading}><span className={docsLoading ? "refresh-spinner" : ""}>↻</span> {docsLoading ? "Refreshing" : "Refresh"}</button>
          </section>

          {message && <div className={`notice notice-${messageType}`} role="status"><span className="notice-mark"><Icon name={messageType === "error" ? "close" : "check"} size={14} /></span>{message}<button onClick={() => setMessage("")} aria-label="Dismiss message"><Icon name="close" size={15} /></button></div>}


          {activeSection === "activity" && (
            <section style={{ background: "#fff", border: "1px solid #eee", borderRadius: "12px", padding: "22px", marginBottom: "22px" }}>
              <h2>Workspace activity</h2>
              <p>Recent uploads, downloads, sharing, restores and deletions.</p>
              {panelLoading ? <p>Loading activity...</p> : activities.length === 0 ? (
                <p>No activity recorded yet.</p>
              ) : activities.map((item) => (
                <div key={item._id} style={{ display: "flex", justifyContent: "space-between", gap: "15px", padding: "13px 0", borderBottom: "1px solid #eee", flexWrap: "wrap" }}>
                  <div>
                    <strong style={{ textTransform: "capitalize" }}>{(item.action || "").replace("_", " ")}</strong>
                    <div style={{ fontSize: "13px", color: "#777", marginTop: "4px" }}>
                      {item.user?.name || (item.actor_type === "public_link" ? "Public link visitor" : "Workspace user")}
                      {" · "}
                      {item.document?.file_name || item.details?.file_name || "Workspace"}
                    </div>
                  </div>
                  <small>{item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}</small>
                </div>
              ))}
              <button style={{ marginTop: "15px" }} onClick={fetchActivities}>Refresh activity</button>
            </section>
          )}

          {activeSection === "members" && (
            <section style={{ background: "#fff", border: "1px solid #eee", borderRadius: "12px", padding: "22px", marginBottom: "22px" }}>
              <h2>Workspace members</h2>
              <p>Manage access to {activeTenant?.name || "this workspace"}.</p>

              {activeTenant?.role === "owner" && (
                <div style={{ padding: "14px", background: "#f8f7ff", borderRadius: "9px", marginBottom: "18px" }}>
                  <strong>Workspace invite code</strong>
                  <div style={{ fontSize: "20px", fontWeight: 800, letterSpacing: "2px", margin: "8px 0" }}>
                    {activeTenant.invite_code || "Unavailable"}
                  </div>
                  <button onClick={handleRegenerateInvite}>Regenerate invite code</button>
                </div>
              )}

              {panelLoading ? <p>Loading members...</p> : members.length === 0 ? (
                <p>No members found.</p>
              ) : members.map((member) => (
                <div key={member.user_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", padding: "13px 0", borderBottom: "1px solid #eee", flexWrap: "wrap" }}>
                  <div>
                    <strong>{member.name || "Unknown user"}</strong>
                    <div style={{ fontSize: "12px", color: "#777" }}>{member.email}</div>
                    <small style={{ textTransform: "capitalize" }}>{member.role}</small>
                  </div>
                  {activeTenant?.role === "owner" && member.role === "member" && (
                    <button onClick={() => handleRemoveMember(member)}>Remove member</button>
                  )}
                </div>
              ))}
              <button style={{ marginTop: "15px" }} onClick={fetchMembers}>Refresh members</button>
            </section>
          )}

          {activeSection === "overview" && <>
            <section className="stats-grid" aria-label="Workspace statistics">
              <article className="stat-panel">
                <div className="stat-panel-icon stat-icon-purple"><Icon name="files" size={20} /></div>
                <div className="stat-panel-label">Total documents</div>
                <div className="stat-panel-value">{documents.length}<span>files</span></div>
                <div className="stat-panel-foot">Your complete document library</div>
              </article>
              <article className="stat-panel">
                <div className="stat-panel-icon stat-icon-blue"><Icon name="cloud" size={20} /></div>
                <div className="stat-panel-label">Storage used</div>
                <div className="stat-panel-value">{storage ? storageUsed.toFixed(2) : "—"}<span>MB</span></div>
                <div className="stat-panel-foot">of {storage?.quota_mb ?? 15} MB storage</div>
              </article>
              <article className="stat-panel">
                <div className="stat-panel-icon stat-icon-green"><Icon name="check" size={20} /></div>
                <div className="stat-panel-label">Available space</div>
                <div className="stat-panel-value">{storage ? storageAvailable.toFixed(2) : "—"}<span>MB</span></div>
                <div className="stat-panel-foot">Ready for your next upload</div>
              </article>
            </section>

            <section className="storage-overview-panel">
              <div className="storage-overview-copy">
                <div className="section-kicker">YOUR CLOUD SPACE</div>
                <h2>Room for the work that matters.</h2>
                <p>{storage ? `${storageUsed.toFixed(2)} MB of ${storage.quota_mb} MB used across your documents and saved versions.` : "Your storage information is loading."}</p>
                <div className="storage-overview-legend"><span><i className="legend-used" /> Used space</span><span><i className="legend-free" /> Available</span></div>
              </div>
              <div className="storage-ring-wrap">
                <div className="storage-ring" style={{ "--storage-progress": `${storagePercent}%` }}><div><strong>{storagePercent.toFixed(1)}%</strong><span>used</span></div></div>
              </div>
              <div className="storage-overview-detail"><strong>{storage ? `${storageAvailable.toFixed(2)} MB` : "—"}</strong><span>available</span></div>
            </section>
          </>}

          <section className="upload-workspace-section" style={{ display: ["activity", "members"].includes(activeSection) ? "none" : undefined }}>
            <div className="section-heading-row">
              <div><div className="section-kicker">ADD TO YOUR WORKSPACE</div><h2>Upload a document</h2></div>
              <span className="file-limit-label">PDF · PNG · JPG · DOCX <b>15 MB max</b></span>
            </div>
            <form onSubmit={handleUpload}>
              <div
                className={`dropzone ${isDragging ? "dragging" : ""} ${selectedFile ? "has-file" : ""}`}
                onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
                onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
                onDrop={handleDrop}
                onClick={() => !uploading && fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => { if ((event.key === "Enter" || event.key === " ") && !uploading) fileInputRef.current?.click(); }}
              >
                <input
                  ref={fileInputRef}
                  className="visually-hidden-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.docx"
                  onChange={(event) => chooseFile(event.target.files?.[0] || null)}
                  onClick={(event) => event.stopPropagation()}
                  disabled={uploading}
                />
                <div className="dropzone-icon"><Icon name={selectedFile ? "check" : "upload"} size={22} /></div>
                <div className="dropzone-copy">
                  <strong>{selectedFile ? selectedFile.name : "Drop your files here, or browse"}</strong>
                  <span>{selectedFile ? `${formatSize(selectedFile.size)} · Ready to upload` : "Choose a file from your device. Your files stay organized in one place."}</span>
                </div>
                <span className="browse-files-button">{selectedFile ? "Change file" : "Browse files"}</span>
              </div>
              {selectedFile && <div className="selected-file-row"><span><Icon name="files" size={15} /> {selectedFile.name}</span><button type="button" onClick={() => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}><Icon name="close" size={15} /> Remove</button></div>}
              {uploadProgress !== null && <div className="upload-progress-new"><div><span>{uploading ? "Uploading your document..." : "Upload complete"}</span><strong>{uploadProgress}%</strong></div><div className="progress-track-new"><i style={{ width: `${uploadProgress}%` }} /></div></div>}
              <div className="upload-bottom-row"><span><Icon name="check" size={14} /> Secure upload · 15 MB storage quota</span><button className="upload-submit-button" type="submit" disabled={uploading || !selectedFile}>{uploading ? "Uploading..." : "Upload document"}<Icon name="arrow" size={16} /></button></div>
            </form>
          </section>

          <section className="files-workspace-section" style={{ display: ["activity", "members"].includes(activeSection) ? "none" : undefined }}>
            <div className="files-section-top">
              <div><div className="section-kicker">YOUR LIBRARY</div><h2>{activeSection === "overview" ? "Recent documents" : "Browse documents"}</h2><p>{activeSection === "overview" ? "Your latest academic files, ready when you are." : `Showing ${filteredDocuments.length} of ${documents.length} documents.`}</p></div>
              <button className="view-all-button" onClick={() => setSection("files", "all")}>View all files <Icon name="arrow" size={15} /></button>
            </div>

            <div className="file-toolbar">
              <label className="file-search"><Icon name="search" size={16} /><input value={searchTerm} onChange={(event) => { setSearchTerm(event.target.value); if (event.target.value) setActiveSection("files"); }} placeholder="Search by file name..." /></label>
              <select className="file-sort-select" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} aria-label="Sort documents">
                <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="az">Name: A to Z</option><option value="za">Name: Z to A</option><option value="largest">Largest first</option><option value="smallest">Smallest first</option>
              </select>
              <select className="file-type-select" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setActiveSection("files"); }} aria-label="Filter file type">
                <option value="all">All types</option><option value="pdf">PDF</option><option value="image">Images</option><option value="docx">Word</option>
              </select>
              <div className="view-toggle" aria-label="Choose file layout"><button className={viewMode === "grid" ? "active" : ""} onClick={() => setViewMode("grid")} aria-label="Grid view"><Icon name="grid" size={16} /></button><button className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")} aria-label="List view"><Icon name="list" size={17} /></button></div>
            </div>

            {docsLoading ? <div className="files-loading"><span className="loading-spinner" /> Loading your documents...</div> : filteredDocuments.length === 0 ? (
              <div className="empty-library"><div className="empty-library-icon"><Icon name="files" size={27} /></div><h3>{documents.length === 0 ? "Your library is ready" : "No matching documents"}</h3><p>{documents.length === 0 ? "Upload your first document to get your workspace started." : "Try a different search or file type filter."}</p>{documents.length === 0 && <button onClick={() => fileInputRef.current?.click()}>Upload your first file <Icon name="arrow" size={15} /></button>}{documents.length > 0 && <button onClick={() => { setSearchTerm(""); setTypeFilter("all"); }}>Clear filters</button>}</div>
            ) : (
              <div className={viewMode === "grid" ? "file-grid" : "file-list"}>
                {(activeSection === "overview" ? filteredDocuments.slice(0, 6) : filteredDocuments).map((doc) => {
                  const id = getDocumentId(doc);
                  return (
                    <article className={`file-card ${viewMode === "list" ? "file-card-list" : ""}`} key={id}>
                      <div className="file-card-main">
                        <FileTypeIcon doc={doc} />
                        <div className="file-card-details"><h3 title={doc.file_name}>{doc.file_name}</h3><p>{formatSize(doc.file_size)} <span>·</span> {formatDate(doc.createdAt)}</p></div>
                      </div>
                      <div className="file-card-actions">
                        <button className="file-action-download" onClick={() => handleDownload(id)} title="Download"><Icon name="download" size={15} /><span>Download</span></button>
                        <button onClick={() => handleShare(id)} title="Create sharing link"><Icon name="share" size={15} /><span>Share</span></button>
                        <button onClick={() => handleViewVersions(id)} disabled={loadingVersionId === id} title="View versions"><Icon name="history" size={15} /><span>{loadingVersionId === id ? "Loading" : "Versions"}</span></button>
                        <button className="file-action-delete" onClick={() => handleDelete(id)} title="Delete document"><Icon name="trash" size={15} /><span>Delete</span></button>
                      </div>
                      {shareLinks[id] && <div className="file-expanded-panel share-expanded"><div className="expanded-heading"><strong>Sharing link is active</strong><button onClick={() => setShareLinks((previous) => { const updated = { ...previous }; delete updated[id]; return updated; })} aria-label="Close sharing details"><Icon name="close" size={15} /></button></div><input readOnly value={shareLinks[id].share_url} onClick={(event) => event.target.select()} /><div className="expanded-panel-footer"><span>Expires {shareLinks[id].expires_at ? new Date(shareLinks[id].expires_at).toLocaleString() : "according to link policy"}</span><div><button onClick={() => handleCopyLink(shareLinks[id].share_url)}>Copy link</button><button className="revoke-link-button" onClick={() => handleRevokeShare(id)}>Revoke</button></div></div></div>}
                      {versionHistories[id] && <div className="file-expanded-panel version-expanded"><div className="expanded-heading"><strong>Version history</strong><span>{versionHistories[id].length} saved version(s)</span></div>{versionHistories[id].map((version) => <div className="version-item-new" key={version.version_number}><div><strong>Version {version.version_number} {version.is_current && <em>Current</em>}</strong><span>{formatSize(version.file_size)}</span></div>{version.download_url && <a href={version.download_url} target="_blank" rel="noreferrer">Download</a>}
                        {!version.is_current && <button onClick={() => handleRestoreVersion(id, version.version_number)}>Restore</button>}</div>)}<label className="version-upload-new">Upload a new version<input type="file" accept=".pdf,.png,.jpg,.jpeg,.docx" disabled={loadingVersionId === id} onChange={(event) => { const file = event.target.files?.[0]; if (file) handleUploadVersion(id, file); event.target.value = ""; }} /></label>{versionUploadProgress[id] !== undefined && <div className="upload-progress-new"><div><span>Uploading new version</span><strong>{versionUploadProgress[id]}%</strong></div><div className="progress-track-new"><i style={{ width: `${versionUploadProgress[id]}%` }} /></div></div>}</div>}
                    </article>
                  );
                })}
              </div>
            )}
            {activeSection === "overview" && filteredDocuments.length > 6 && <button className="bottom-view-all" onClick={() => setSection("files", "all")}>See all {filteredDocuments.length} documents <Icon name="arrow" size={15} /></button>}
          </section>
          <footer className="dashboard-footer"><span>CampusDrive</span><span>Your academic workspace, organized.</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
