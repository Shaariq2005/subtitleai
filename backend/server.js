const express = require("express");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { exec } = require("child_process");


const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());



// Ensure upload/output dirs exist
["uploads", "outputs", "audio"].forEach((d) => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, unique + path.extname(file.originalname));
  },
});
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

// Serve uploaded videos
app.use("/uploads", express.static("uploads"));
app.use("/outputs", express.static("outputs"));

// In-memory project store (replace with DB in production)
const projects = new Map();

/**
 * POST /api/upload
 * Uploads video, extracts audio, transcribes via Whisper, generates SRT & ASS
 */
app.post("/api/upload", upload.single("video"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const videoPath = req.file.path;
  const videoName = req.file.originalname;
  const baseName = path.basename(req.file.filename, path.extname(req.file.filename));
  const audioPath = `audio/${baseName}.mp3`;
  const srtPath = `outputs/${baseName}.srt`;
  
  const outputVideo = `outputs/${baseName}_subtitled.mp4`;
  const language = req.body.language || "en";

  try {
    // Step 1: Extract audio
    await runCmd(`ffmpeg -i "${videoPath}" -vn -ar 16000 -ac 1 -q:a 0 "${audioPath}" -y`);

    // Step 2: Transcribe with Whisper
    await runCmd(
  `whisper "${audioPath}" --model base --language ${language} --output_format srt --output_dir outputs/`
);
const transcription = fs.readFileSync(
  `outputs/${path.basename(audioPath, '.mp3')}.srt`,
  'utf-8'
);

    // Step 4: Convert SRT → ASS with styled subtitles
    

    // Step 5: Burn subtitles into video using ffmpeg
 const srtPathEscaped = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
await runCmd(
  `ffmpeg -i "${videoPath}" -vf "subtitles=${srtPathEscaped}:force_style='FontSize=24,PrimaryColour=&H00ffffff,OutlineColour=&H00000000,Outline=2,Alignment=2'" -c:a copy "${outputVideo}" -y`
);

    // Parse subtitle count from SRT
    const subtitleCount = (transcription.match(/^\d+$/gm) || []).length;

    const project = {
      id: baseName,
      name: videoName,
      videoUrl: `/${videoPath}`,
      subtitledVideoUrl: `/${outputVideo}`,
      srtUrl: `/${srtPath}`,
      language,
      subtitleCount,
      createdAt: new Date().toISOString(),
    };
    projects.set(baseName, project);

    res.json({ success: true, project });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/projects */
app.get("/api/projects", (req, res) => {
  res.json([...projects.values()].reverse());
});

/** GET /api/projects/:id */
app.get("/api/projects/:id", (req, res) => {
  const p = projects.get(req.params.id);
  if (!p) return res.status(404).json({ error: "Not found" });
  res.json(p);
});

/** GET /api/projects/:id/srt  — download SRT */
app.get("/api/projects/:id/srt", (req, res) => {
  const p = projects.get(req.params.id);
  if (!p) return res.status(404).json({ error: "Not found" });
  res.download(p.srtUrl.slice(1));
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function runCmd(cmd) {
  return new Promise((resolve, reject) => {
    exec(cmd, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr || err.message));
      else resolve(stdout);
    });
  });
}

/**
 * Convert SRT string to styled ASS subtitle file
 * Places subtitles at bottom with semi-transparent box, bold white text
 */




app.listen(PORT, () => console.log(`✅  SubtitleAI backend running on http://localhost:${PORT}`));
