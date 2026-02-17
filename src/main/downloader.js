const https = require('https');
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { GCS_BASE, STABLE_VERSION_URL, getPlatformInfo, getTempDir } = require('./platform');

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, { headers: { 'User-Agent': 'ClaudeCodeInstaller/1.0' } }, (res) => {
      // Follow redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return httpsGet(res.headers.location).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} fetching ${url}`));
      }
      resolve(res);
    }).on('error', reject);
  });
}

async function fetchText(url) {
  const res = await httpsGet(url);
  return new Promise((resolve, reject) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => resolve(data.trim()));
    res.on('error', reject);
  });
}

async function fetchJSON(url) {
  const text = await fetchText(url);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Failed to parse JSON from ${url}`);
  }
}

async function fetchStableVersion() {
  return fetchText(STABLE_VERSION_URL);
}

async function fetchManifest(version) {
  const url = `${GCS_BASE}/${version}/manifest.json`;
  return fetchJSON(url);
}

function getBinaryInfo(manifest) {
  const { platformKey } = getPlatformInfo();
  const entry = manifest.platforms && manifest.platforms[platformKey];

  if (!entry) {
    const available = manifest.platforms ? Object.keys(manifest.platforms).join(', ') : 'none';
    throw new Error(
      `No binary found for platform "${platformKey}". Available: ${available}`
    );
  }

  const version = manifest.version;
  const binaryName = entry.binary;
  const url = `${GCS_BASE}/${version}/${platformKey}/${binaryName}`;

  return {
    url,
    sha256: entry.checksum || null,
    size: entry.size || null,
    version,
  };
}

async function downloadBinary(binaryInfo, onProgress) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const tempPath = path.join(getTempDir(), `claude-download-${Date.now()}${ext}`);
  const res = await httpsGet(binaryInfo.url);

  const totalBytes = parseInt(res.headers['content-length'], 10) || binaryInfo.size || 0;
  let downloadedBytes = 0;

  return new Promise((resolve, reject) => {
    const fileStream = fs.createWriteStream(tempPath);

    res.on('data', (chunk) => {
      downloadedBytes += chunk.length;
      if (onProgress) {
        onProgress({
          downloadedBytes,
          totalBytes,
          percent: totalBytes > 0 ? Math.round((downloadedBytes / totalBytes) * 100) : -1,
        });
      }
    });

    res.pipe(fileStream);

    fileStream.on('finish', () => {
      fileStream.close();
      resolve({ tempPath, downloadedBytes, totalBytes });
    });

    fileStream.on('error', (err) => {
      fs.unlink(tempPath, () => {});
      reject(err);
    });

    res.on('error', (err) => {
      fs.unlink(tempPath, () => {});
      reject(err);
    });
  });
}

async function verifySha256(filePath, expectedHash) {
  if (!expectedHash) return true;

  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => {
      const actual = hash.digest('hex');
      if (actual.toLowerCase() === expectedHash.toLowerCase()) {
        resolve(true);
      } else {
        reject(new Error(`SHA256 mismatch: expected ${expectedHash}, got ${actual}`));
      }
    });
    stream.on('error', reject);
  });
}

module.exports = {
  fetchStableVersion,
  fetchManifest,
  getBinaryInfo,
  downloadBinary,
  verifySha256,
};
