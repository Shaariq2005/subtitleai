# SubtitleAI – Auto Subtitle Generator

A fullstack web app that takes a video as input, transcribes speech using OpenAI Whisper, generates subtitles, and burns them into the video using FFmpeg.

---

## Stack

| Layer    | Tech                                      |
|----------|-------------------------------------------|
| Frontend | React 18 + Vite                           |
| Backend  | Node.js + Express                         |
| AI       | OpenAI Whisper API (`whisper-1` model)    |
| Video    | FFmpeg (audio extraction + subtitle burn) |
| Subtitles| SRT → ASS with styled bottom captions     |

---

## Prerequisites

1. **Node.js** ≥ 18
2. **FFmpeg** installed and on your PATH
   - macOS: `brew install ffmpeg`
   - Ubuntu: `sudo apt install ffmpeg`
   - Windows: https://ffmpeg.org/download.html
3. **OpenAI API key** — https://platform.openai.com/api-keys

---

## Setup & Run

### 1. Clone / unzip the project

```bash
cd subtitleai
```

### 2. Backend

```bash
cd backend
npm install
OPENAI_API_KEY=sk-your-key-here node server.js
```

The server runs on **http://localhost:3001**

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000**

---

## How It Works

```
User drops video
      │
      ▼
Express receives file (multer)
      │
      ▼
FFmpeg extracts audio → MP3 (16 kHz mono)
      │
      ▼
OpenAI Whisper transcribes audio → SRT
      │
      ▼
SRT converted to styled ASS (bottom captions)
      │
      ▼
FFmpeg burns ASS subtitles into video → MP4
      │
      ▼
Frontend displays subtitled video + export options
```

---

## Subtitle Style

Subtitles are rendered in **white bold Arial 52pt** with a semi-transparent black background box, positioned at the bottom of the frame — matching standard broadcast subtitle style.

---

## Export Formats

| Format | Description            | Status   |
|--------|------------------------|----------|
| SRT    | SubRip Text            | ✅ Ready |
| VTT    | WebVTT                 | 🔜 Soon  |
| ASS    | Advanced SubStation Alpha | 🔜 Soon |

---

## Environment Variables

| Variable         | Required | Description               |
|------------------|----------|---------------------------|
| `OPENAI_API_KEY` | ✅ Yes   | Your OpenAI API key       |
| `PORT`           | No       | Backend port (default 3001) |

---

## File Structure

```
subtitleai/
├── backend/
│   ├── server.js        # Express API + Whisper + FFmpeg pipeline
│   ├── package.json
│   ├── uploads/         # Temp video uploads
│   ├── audio/           # Extracted audio files
│   └── outputs/         # SRT, ASS, subtitled MP4 files
└── frontend/
    ├── src/
    │   ├── App.jsx      # Full React UI
    │   └── App.css      # Dark theme styles
    ├── index.html
    ├── vite.config.js
    └── package.json
```
