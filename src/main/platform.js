const os = require('os');
const path = require('path');

const GCS_BASE = 'https://storage.googleapis.com/claude-code-dist-86c565f3-f756-42ad-8dfa-d59b1c096819/claude-code-releases';
const STABLE_VERSION_URL = `${GCS_BASE}/stable`;

function getPlatformInfo() {
  const platform = process.platform; // 'win32', 'darwin', 'linux'
  const arch = process.arch;         // 'x64', 'arm64'

  let platformKey;
  if (platform === 'win32') {
    platformKey = arch === 'arm64' ? 'win32-arm64' : 'win32-x64';
  } else if (platform === 'darwin') {
    platformKey = arch === 'arm64' ? 'darwin-arm64' : 'darwin-x64';
  } else {
    platformKey = `linux-${arch}`;
  }

  return { platform, arch, platformKey };
}

function getInstallDir() {
  const home = os.homedir();
  return path.join(home, '.local', 'bin');
}

function getBinaryName() {
  return process.platform === 'win32' ? 'claude.exe' : 'claude';
}

function getInstalledBinaryPath() {
  return path.join(getInstallDir(), getBinaryName());
}

function getDesktopPath() {
  const home = os.homedir();
  if (process.platform === 'win32') {
    return path.join(home, 'Desktop');
  } else if (process.platform === 'darwin') {
    return path.join(home, 'Desktop');
  }
  return path.join(home, 'Desktop');
}

function getTempDir() {
  return os.tmpdir();
}

function getMinDiskSpaceMB() {
  return 200; // 200 MB minimum
}

module.exports = {
  GCS_BASE,
  STABLE_VERSION_URL,
  getPlatformInfo,
  getInstallDir,
  getBinaryName,
  getInstalledBinaryPath,
  getDesktopPath,
  getTempDir,
  getMinDiskSpaceMB,
};
