import { useState, useEffect, useRef, useCallback } from "react";
import "./App.css";

const API = "http://localhost:3001";

const LANG_OPTIONS = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ja", label: "Japanese" },
  { code: "zh", label: "Chinese" },
  { code: "pt", label: "Portuguese" },
  { code: "ar", label: "Arabic" },
  { code: "hi", label: "Hindi" },
  { code: "ko", label: "Korean" },
  { code: "ru", label: "Russian" },
  { code: "it", label: "Italian" },
];

export default function App() {
  const [page, setPage] = useState("upload"); // "upload" | "projects" | "viewer"
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
  const [language, setLanguage] = useState("en");
  const [error, setError] = useState("");
  const fileRef = useRef();

  const fetchProjects = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/projects`);
      const data = await res.json();
      setProjects(data);
    } catch {
      /* backend may not be running yet */
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  /* ── Upload ── */
  const handleFile = async (file) => {
    if (!file) return;
    setError("");
    setUploading(true);
    setUploadProgress(5);
    setUploadStage("Uploading video…");

    const formData = new FormData();
    formData.append("video", file);
    formData.append("language", language);

    try {
      // Fake progress ticks while waiting
      const ticker = setInterval(() => {
        setUploadProgress((p) => {
          if (p < 30) { setUploadStage("Uploading video…"); return p + 2; }
          if (p < 55) { setUploadStage("Extracting audio…"); return p + 1; }
          if (p < 80) { setUploadStage("Transcribing with Whisper AI…"); return p + 0.5; }
          setUploadStage("Burning subtitles into video…");
          return Math.min(p + 0.3, 92);
        });
      }, 400);

      const res = await fetch(`${API}/api/upload`, { method: "POST", body: formData });
      clearInterval(ticker);

      if (!res.ok) throw new Error((await res.json()).error || "Upload failed");
      const { project } = await res.json();

      setUploadProgress(100);
      setUploadStage("Done!");
      await new Promise((r) => setTimeout(r, 700));

      setProjects((prev) => [project, ...prev]);
      setActiveProject(project);
      setPage("viewer");
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadStage("");
    }
  };
// ... existing handleFile function ...

  const deleteProject = async (e, id) => {
    e.stopPropagation(); 
    if (window.confirm("Are you sure you want to delete this project?")) {
      try {
        const res = await fetch(`${API}/api/projects/${id}`, { method: "DELETE" });
        if (res.ok) {
          // Update the UI state to remove the deleted project
          setProjects((prev) => prev.filter((p) => p._id !== id));
          
          // If the deleted project was being viewed, go back to the upload page
          if (activeProject && activeProject._id === id) {
            setActiveProject(null);
            setPage("upload");
          }
        }
      } catch (err) {
        console.error("Failed to delete:", err);
      }
    }
  };

// ... existing onDrop function ...
  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  /* ── Views ── */
  return (
    <div className="app">
      <Nav page={page} setPage={setPage} onUploadClick={() => { setPage("upload"); setError(""); }} />
      {page === "upload" && (
        <UploadPage
          isDragging={isDragging}
          setIsDragging={setIsDragging}
          onDrop={onDrop}
          fileRef={fileRef}
          handleFile={handleFile}
          uploading={uploading}
          uploadProgress={uploadProgress}
          uploadStage={uploadStage}
          language={language}
          setLanguage={setLanguage}
          error={error}
        />
      )}
      {page === "projects" && (
  <ProjectsPage
    projects={projects}
    onOpen={(p) => { setActiveProject(p); setPage("viewer"); }}
    onDelete={deleteProject} // <-- ADD THIS LINE
  />
)}
      {page === "viewer" && activeProject && (
        <ViewerPage project={activeProject} onBack={() => setPage("projects")} />
      )}
    </div>
  );
}

/* ════════════════════════════════════════
   NAV
════════════════════════════════════════ */
function Nav({ page, setPage, onUploadClick }) {
  return (
    <nav className="nav">
      <div className="nav-brand">
        <div className="nav-logo">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
            <rect width="22" height="22" rx="6" fill="url(#lg)" />
            <path d="M5 14h12M5 11h8M5 8h10" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            <defs>
              <linearGradient id="lg" x1="0" y1="0" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                <stop stopColor="#9B5DE5" />
                <stop offset="1" stopColor="#6930C3" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div>
          <div className="nav-title">SubtitleAI</div>
          <div className="nav-sub">Auto Subtitle Generator</div>
        </div>
      </div>
      <div className="nav-actions">
        <button
          className={`btn-outline ${page === "upload" ? "active" : ""}`}
          onClick={onUploadClick}
        >
          <UploadIcon /> Upload
        </button>
        <button
          className={`btn-solid ${page === "projects" ? "active" : ""}`}
          onClick={() => setPage("projects")}
        >
          <FolderIcon /> Projects
        </button>
      </div>
    </nav>
  );
}

/* ════════════════════════════════════════
   UPLOAD PAGE
════════════════════════════════════════ */
function UploadPage({
  isDragging, setIsDragging, onDrop, fileRef, handleFile,
  uploading, uploadProgress, uploadStage, language, setLanguage, error,
}) {
  return (
    <main className="page upload-page">
      {/* Drop Zone */}
      <div
        className={`drop-zone ${isDragging ? "dragging" : ""} ${uploading ? "uploading-state" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => !uploading && fileRef.current.click()}
      >
        <input
          ref={fileRef}
          type="file"
          accept="video/mp4,video/mov,video/avi,video/mkv,.mp4,.mov,.avi,.mkv"
          style={{ display: "none" }}
          onChange={(e) => handleFile(e.target.files[0])}
        />

        {uploading ? (
          <div className="upload-progress-wrap">
            <div className="spinner-ring" />
            <p className="stage-label">{uploadStage}</p>
            <div className="progress-bar-track">
              <div className="progress-bar-fill" style={{ width: `${uploadProgress}%` }} />
            </div>
            <p className="progress-pct">{Math.round(uploadProgress)}%</p>
          </div>
        ) : (
          <>
            <div className="drop-icon-circle">
              <UploadIcon size={28} />
            </div>
            <h2 className="drop-title">Drop your video here</h2>
            <p className="drop-sub">or click to browse • Supports MP4, MOV, AVI, MKV</p>
            <button className="btn-solid select-btn" onClick={(e) => { e.stopPropagation(); fileRef.current.click(); }}>
              <VideoIcon /> Select Video
            </button>
          </>
        )}
      </div>

      {/* Language Selector */}
      {!uploading && (
        <div className="lang-row">
          <label className="lang-label">Transcription Language</label>
          <select
            className="lang-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANG_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>
      )}

      {error && <div className="error-banner">⚠ {error}</div>}

      {/* Feature Cards */}
      <div className="features-row">
        <FeatureCard icon={<SparkleIcon />} color="#7B2FBE" title="AI-Powered" sub="Advanced speech recognition" />
        <FeatureCard icon={<GlobeIcon />} color="#6930C3" title="Multi-Language" sub="100+ languages supported" />
        <FeatureCard icon={<FilmIcon />} color="#C03B8E" title="Fast Export" sub="SRT, VTT, ASS formats" />
      </div>
    </main>
  );
}

function FeatureCard({ icon, color, title, sub }) {
  return (
    <div className="feature-card">
      <div className="feature-icon" style={{ background: color }}>{icon}</div>
      <p className="feature-title">{title}</p>
      <p className="feature-sub">{sub}</p>
    </div>
  );
}

/* ════════════════════════════════════════
   PROJECTS PAGE
════════════════════════════════════════ */
function ProjectsPage({ projects, onOpen, onDelete }) { // <-- ADD onDelete HERE
  return (
    <main className="page projects-page">
      {/* ... header code ... */}
      <div className="projects-grid">
        {projects.map((p) => (
          <ProjectCard 
            key={p._id} // Ensure this is _id for MongoDB!
            project={p} 
            onOpen={onOpen} 
            onDelete={onDelete} // <-- ADD THIS LINE
          />
        ))}
      </div>
    </main>
  );
}

function ProjectCard({ project, onOpen, onDelete }) { // 1. Added onDelete prop
  const langLabel = LANG_OPTIONS.find((l) => l.code === project.language)?.label || project.language;
  const ago = timeAgo(project.createdAt);

  return (
    // 2. Changed key/reference logic to use project._id for MongoDB
    <div className="project-card" onClick={() => onOpen(project)}>
      <div className="card-thumb">
        {/* Use the subtitled version for the thumbnail if available, else original */}
        <video 
          src={`${API}${project.subtitledVideoUrl || project.videoUrl}`} 
          className="card-video-thumb" 
          muted 
        />
        <div className="card-duration">{project.subtitleCount} subs</div>
      </div>
      <div className="card-body">
        <div className="card-name-row">
          <span className="card-name">{project.name}</span>
          
          {/* 3. Updated button to trigger the delete function */}
          <button 
            className="card-menu delete-btn" 
            onClick={(e) => onDelete(e, project._id)}
            title="Delete Project"
          >
            <TrashIcon /> {/* Changed to TrashIcon for clarity, or keep DotsIcon */}
          </button>
        </div>
        <div className="card-meta">
          <span className="meta-chip"><LangIcon /> {langLabel}</span>
          <span className="meta-chip"><SubIcon /> {project.subtitleCount} subtitles</span>
        </div>
        <div className="card-time">
          <ClockIcon /> {project.status === 'Completed' ? `Created ${ago}` : project.status}
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════
   VIEWER PAGE
════════════════════════════════════════ */
function ViewerPage({ project, onBack }) {
  const langLabel = LANG_OPTIONS.find((l) => l.code === project.language)?.label || project.language;

  const downloadSrt = () => {
    const a = document.createElement("a");
    a.href = `${API}${project.srtUrl}`;
    a.download = project.name.replace(/\.[^.]+$/, "") + ".srt";
    a.click();
  };

  const downloadVideo = () => {
    const a = document.createElement("a");
    a.href = `${API}${project.subtitledVideoUrl}`;
    a.download = project.name.replace(/\.[^.]+$/, "") + "_subtitled.mp4";
    a.click();
  };

  return (
    <main className="page viewer-page">
      <div className="viewer-header">
        <button className="back-btn" onClick={onBack}>
          <BackIcon /> Back
        </button>
        <div className="viewer-title-group">
          <h1 className="viewer-title">{project.name}</h1>
          <span className="viewer-badge">{langLabel} • {project.subtitleCount} subtitles</span>
        </div>
        <div className="viewer-actions">
          <button className="btn-outline" onClick={downloadSrt}><DownloadIcon /> Export SRT</button>
          <button className="btn-solid" onClick={downloadVideo}><DownloadIcon /> Download Video</button>
        </div>
      </div>

      <div className="viewer-body">
        <div className="video-wrap">
          <video
            src={`${API}${project.subtitledVideoUrl}`}
            controls
            className="main-video"
          />
        </div>

        <div className="sidebar">
          <h3 className="sidebar-heading">Subtitle Preview</h3>
          <p className="sidebar-sub">Subtitles are burned into the video</p>
          <div className="export-options">
            <h4>Export Formats</h4>
            <div className="export-btns">
              <button className="export-btn" onClick={downloadSrt}>SRT</button>
              <button className="export-btn disabled" disabled>VTT</button>
              <button className="export-btn disabled" disabled>ASS</button>
            </div>
          </div>
          <div className="project-info">
            <InfoRow label="Language" value={langLabel} />
            <InfoRow label="Subtitles" value={project.subtitleCount} />
            <InfoRow label="Format" value="MP4" />
            <InfoRow label="Created" value={timeAgo(project.createdAt)} />
          </div>
        </div>
      </div>
    </main>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="info-row">
      <span className="info-label">{label}</span>
      <span className="info-value">{value}</span>
    </div>
  );
}

/* ════════════════════════════════════════
   UTILS
════════════════════════════════════════ */
function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? "s" : ""} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

/* ════════════════════════════════════════
   ICONS
════════════════════════════════════════ */
const UploadIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);
const FolderIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);
const VideoIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" /><line x1="17" y1="17" x2="22" y2="17" /><line x1="17" y1="7" x2="22" y2="7" />
  </svg>
);
const SparkleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
  </svg>
);
const GlobeIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);
const FilmIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" />
  </svg>
);
const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
  </svg>
);
const LangIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z" />
  </svg>
);
const SubIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" />
  </svg>
);
const ClockIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
  </svg>
);
const BackIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
);
const DownloadIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);
const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="red" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    <line x1="10" y1="11" x2="10" y2="17"></line>
    <line x1="14" y1="11" x2="14" y2="17"></line>
  </svg>
);