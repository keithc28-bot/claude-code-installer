const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const os = require('os');
const { fetchStableVersion, fetchManifest, getBinaryInfo, downloadBinary, verifySha256 } = require('./downloader');
const { getInstallDir, getInstalledBinaryPath, getMinDiskSpaceMB } = require('./platform');
const { createDesktopShortcut } = require('./shortcut');

// Steps the installer goes through
const STEPS = {
  PREFLIGHT: 'preflight',
  DOWNLOAD: 'download',
  VERIFY: 'verify',
  INSTALL: 'install',
  SHORTCUT: 'shortcut',
};

class Installer {
  constructor(sendEvent) {
    this.sendEvent = sendEvent; // function to send events to renderer
    this.state = {
      currentStep: null,
      completedSteps: [],
      error: null,
      downloadProgress: null,
    };
    // Cached values for retry
    this._manifest = null;
    this._binaryInfo = null;
    this._downloadResult = null;
  }

  emit(type, data) {
    this.sendEvent({ type, ...data });
  }

  async runPreflight() {
    this.state.currentStep = STEPS.PREFLIGHT;
    this.emit('step', { step: STEPS.PREFLIGHT, status: 'running' });

    const issues = [];

    // Check internet by fetching stable version + manifest
    try {
      this._version = await fetchStableVersion();
      this._manifest = await fetchManifest(this._version);
      this._binaryInfo = getBinaryInfo(this._manifest);
    } catch (e) {
      issues.push(`Cannot reach download server: ${e.message}`);
    }

    // Check disk space
    try {
      const installDrive = process.platform === 'win32'
        ? path.parse(os.homedir()).root
        : '/';
      // Use a simple check - try to stat the drive
      const stats = fs.statfsSync ? fs.statfsSync(installDrive) : null;
      if (stats) {
        const freeBytes = stats.bavail * stats.bsize;
        const freeMB = freeBytes / (1024 * 1024);
        if (freeMB < getMinDiskSpaceMB()) {
          issues.push(`Low disk space: ${Math.round(freeMB)} MB free, need ${getMinDiskSpaceMB()} MB`);
        }
      }
    } catch {
      // statfsSync may not exist on older Node - skip check
    }

    if (issues.length > 0) {
      throw new Error(issues.join('\n'));
    }

    this.state.completedSteps.push(STEPS.PREFLIGHT);
    this.emit('step', { step: STEPS.PREFLIGHT, status: 'done' });
  }

  async runDownload() {
    this.state.currentStep = STEPS.DOWNLOAD;
    this.emit('step', { step: STEPS.DOWNLOAD, status: 'running' });

    if (!this._binaryInfo) {
      this._version = await fetchStableVersion();
      this._manifest = await fetchManifest(this._version);
      this._binaryInfo = getBinaryInfo(this._manifest);
    }

    this._downloadResult = await downloadBinary(this._binaryInfo, (progress) => {
      this.state.downloadProgress = progress;
      this.emit('progress', {
        step: STEPS.DOWNLOAD,
        ...progress,
      });
    });

    this.state.completedSteps.push(STEPS.DOWNLOAD);
    this.emit('step', { step: STEPS.DOWNLOAD, status: 'done' });
  }

  async runVerify() {
    this.state.currentStep = STEPS.VERIFY;
    this.emit('step', { step: STEPS.VERIFY, status: 'running' });

    if (this._binaryInfo.sha256) {
      await verifySha256(this._downloadResult.tempPath, this._binaryInfo.sha256);
    }

    this.state.completedSteps.push(STEPS.VERIFY);
    this.emit('step', { step: STEPS.VERIFY, status: 'done' });
  }

  async runInstall() {
    this.state.currentStep = STEPS.INSTALL;
    this.emit('step', { step: STEPS.INSTALL, status: 'running' });

    const tempBinary = this._downloadResult.tempPath;

    // Make executable on Unix
    if (process.platform !== 'win32') {
      fs.chmodSync(tempBinary, '755');
    }

    // Run the native installer: `claude install stable` or `claude.exe install stable`
    await new Promise((resolve, reject) => {
      execFile(tempBinary, ['install', 'stable'], {
        timeout: 120000,
        env: { ...process.env },
      }, (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`Install failed: ${stderr || error.message}`));
        } else {
          resolve(stdout);
        }
      });
    });

    // Verify the binary landed in the expected location
    const installedPath = getInstalledBinaryPath();
    if (!fs.existsSync(installedPath)) {
      // The installer might put it somewhere else - check if claude is on PATH
      // by trying the temp binary's location as fallback
      const installDir = getInstallDir();
      if (!fs.existsSync(installDir)) {
        fs.mkdirSync(installDir, { recursive: true });
      }
      // Copy the binary to expected location as fallback
      fs.copyFileSync(tempBinary, installedPath);
      if (process.platform !== 'win32') {
        fs.chmodSync(installedPath, '755');
      }
    }

    // Clean up temp file
    try { fs.unlinkSync(tempBinary); } catch {}

    this.state.completedSteps.push(STEPS.INSTALL);
    this.emit('step', { step: STEPS.INSTALL, status: 'done' });
  }

  async runShortcut() {
    this.state.currentStep = STEPS.SHORTCUT;
    this.emit('step', { step: STEPS.SHORTCUT, status: 'running' });

    const shortcutPath = createDesktopShortcut();

    this.state.completedSteps.push(STEPS.SHORTCUT);
    this.emit('step', { step: STEPS.SHORTCUT, status: 'done', shortcutPath });
  }

  async run() {
    const allSteps = [
      { key: STEPS.PREFLIGHT, fn: () => this.runPreflight() },
      { key: STEPS.DOWNLOAD, fn: () => this.runDownload() },
      { key: STEPS.VERIFY, fn: () => this.runVerify() },
      { key: STEPS.INSTALL, fn: () => this.runInstall() },
      { key: STEPS.SHORTCUT, fn: () => this.runShortcut() },
    ];

    for (const step of allSteps) {
      // Skip already completed steps (for retry)
      if (this.state.completedSteps.includes(step.key)) continue;

      try {
        await step.fn();
      } catch (err) {
        this.state.error = { step: step.key, message: err.message, stack: err.stack };
        this.emit('error', {
          step: step.key,
          message: err.message,
          details: err.stack,
        });
        throw err;
      }
    }

    this.emit('complete', {});
  }

  // Resume from failed step
  async retry() {
    this.state.error = null;
    return this.run();
  }
}

function launchClaude() {
  const binaryPath = getInstalledBinaryPath();
  const { spawn } = require('child_process');

  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', 'cmd.exe', '/k', binaryPath], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', ['-a', 'Terminal', binaryPath], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  } else {
    spawn('x-terminal-emulator', ['-e', binaryPath], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  }
}

module.exports = { Installer, launchClaude, STEPS };
