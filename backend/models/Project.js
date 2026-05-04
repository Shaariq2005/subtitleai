const mongoose = require('mongoose');

const ProjectSchema = new mongoose.Schema({
  name: { type: String, required: true },
  filename: { type: String, required: true },
  status: { type: String, default: 'Processing' }, // Processing, Completed, Error
  language: { type: String, default: 'en' },
  videoUrl: { type: String },
  subtitledVideoUrl: { type: String },
  srtUrl: { type: String },
  subtitleCount: { type: Number, default: 0 },
  transcription: { type: String },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Project', ProjectSchema);