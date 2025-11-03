// backend/utils/callPython.js
// Ensures FastAPI receives "files" form-data and correct upload path resolution

import axios from 'axios';
import fs from 'fs';
import FormData from 'form-data';
import path from 'path';

const BASE = process.env.FACE_SERVICE_URL || 'http://127.0.0.1:5000';

// Root upload directory (absolute path) — must match where multer stores files
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export async function pyEncode(absPaths = []) {
  const form = new FormData();

  for (let p of absPaths) {
    // Ensure file path points inside backend/uploads even if a relative path was passed
    if (!path.isAbsolute(p)) {
      p = path.join(UPLOAD_DIR, p);
    }

    // Check file existence before streaming
    if (!fs.existsSync(p)) {
      console.error('❌ pyEncode error: File not found:', p);
      continue; // Skip missing files instead of crashing
    }

    console.log('✅ pyEncode attaching file:', p);
    form.append('files', fs.createReadStream(p));
  }

  const { data } = await axios.post(`${BASE}/encode`, form, {
    headers: form.getHeaders(),
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });

  return data; // { encodings: [ [128floats] | [] , ... ] }
}

export async function pyIdentify(image_base64, candidates = [], threshold = 0.5) {
  const { data } = await axios.post(`${BASE}/identify`, {
    image_base64,
    candidates,
    threshold,
  }, { timeout: 30000 });

  return data; // { matched: boolean, userId?: string, distance?: number }
}
