const express = require("express");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const fsPromises = require("fs").promises; // Add this line
const { exec } = require("child_process");

const mongoose = require('mongoose');
const Project = require('./models/Project'); 

mongoose.connect('mongodb://localhost:27017/subtitleai')
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.error("❌ MongoDB Connection Error:", err));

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

  // --- NEW: Create initial database entry ---
  const projectEntry = new Project({
    filename: baseName,
    name: videoName,
    language: language,
    status: 'Processing'
  });
  await projectEntry.save();

  try {
    // Step 1: Extract audio
    await runCmd(`ffmpeg -i "${videoPath}" -vn -ar 16000 -ac 1 -q:a 0 "${audioPath}" -y`);

    // Step 2: Transcribe with Whisper
    await runCmd(`whisper "${audioPath}" --model base --language ${language} --output_format srt --output_dir outputs/`);

    const transcription = fs.readFileSync(`outputs/${baseName}.srt`, 'utf-8');

    // Step 5: Burn subtitles into video
    const srtPathEscaped = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
    await runCmd(
      `ffmpeg -i "${videoPath}" -vf "subtitles=${srtPathEscaped}:force_style='FontSize=24,PrimaryColour=&H00ffffff,OutlineColour=&H00000000,Outline=2,Alignment=2'" -c:a copy "${outputVideo}" -y`
    );

    // Parse subtitle count from SRT
    const subtitleCount = (transcription.match(/^\d+$/gm) || []).length;

    // --- NEW: Update MongoDB record to 'Completed' ---
    const updatedProject = await Project.findByIdAndUpdate(
      projectEntry._id,
      {
        videoUrl: `/${videoPath}`,
        subtitledVideoUrl: `/${outputVideo}`,
        srtUrl: `/${srtPath}`,
        subtitleCount: subtitleCount,
        status: 'Completed',
        transcription: transcription // Store the text in DB if needed
      },
      { new: true } // returns the updated document
    );

    res.json({ success: true, project: updatedProject });

  } catch (err) {
    // --- NEW: Update MongoDB record to 'Error' ---
    await Project.findByIdAndUpdate(projectEntry._id, { status: 'Error' });
    
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/projects - Fetch all from MongoDB */
app.get("/api/projects", async (req, res) => {
  try {
    // Find all projects and sort by newest first
    const allProjects = await Project.find().sort({ createdAt: -1 });
    res.json(allProjects);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch projects" });
  }
});

/** GET /api/projects/:id - Fetch single project by ID */
app.get("/api/projects/:id", async (req, res) => {
  try {
    // MongoDB uses _id by default
    const p = await Project.findById(req.params.id);
    if (!p) return res.status(404).json({ error: "Project not found" });
    res.json(p);
  } catch (err) {
    res.status(500).json({ error: "Error retrieving project" });
  }
});

/** GET /api/projects/:id/srt — download SRT from disk */
app.get("/api/projects/:id/srt", async (req, res) => {
  try {
    const p = await Project.findById(req.params.id);
    if (!p || !p.srtUrl) return res.status(404).json({ error: "SRT not found" });
    
    // .slice(1) removes the leading '/' to get the local path
    const filePath = p.srtUrl.startsWith('/') ? p.srtUrl.slice(1) : p.srtUrl;
    res.download(filePath);
  } catch (err) {
    res.status(500).json({ error: "Error downloading SRT" });
  }
});
/** DELETE /api/projects/:id — Remove from DB and Disk */
app.delete("/api/projects/:id", async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Delete physical files from local folders using fsPromises
    const pathsToDelete = [
        project.videoUrl, 
        project.subtitledVideoUrl, 
        project.srtUrl,
        `audio/${project.filename}.mp3` // Cleanup extracted audio too
    ];

    for (let p of pathsToDelete) {
        if (p) {
            const localPath = p.startsWith('/') ? p.slice(1) : p;
            await fsPromises.unlink(localPath).catch(() => {}); // Ignore error if file doesn't exist
        }
    }

    // Delete the entry from MongoDB
    await Project.findByIdAndDelete(req.params.id);
    
    res.json({ success: true, message: "Project and associated files deleted" });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({ error: "Delete failed" });
  }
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
