const path = require('path');
const fs = require('fs');
const { shell } = require('electron');
const { getDesktopPath, getInstalledBinaryPath } = require('./platform');

function createWindowsShortcut() {
  const desktopPath = getDesktopPath();
  const shortcutPath = path.join(desktopPath, 'Claude Code.lnk');
  const binaryPath = getInstalledBinaryPath();

  const success = shell.writeShortcutLink(shortcutPath, 'create', {
    target: process.env.COMSPEC || 'C:\\Windows\\System32\\cmd.exe',
    args: `/k "${binaryPath}"`,
    description: 'Launch Claude Code in terminal',
    icon: binaryPath,
    iconIndex: 0,
  });

  if (!success) {
    throw new Error('Failed to create desktop shortcut');
  }

  return shortcutPath;
}

function createMacShortcut() {
  const desktopPath = getDesktopPath();
  const appPath = path.join(desktopPath, 'Claude Code.app');
  const contentsPath = path.join(appPath, 'Contents');
  const macosPath = path.join(contentsPath, 'MacOS');

  // Create .app bundle structure
  fs.mkdirSync(macosPath, { recursive: true });

  // Info.plist
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Claude Code</string>
  <key>CFBundleIdentifier</key>
  <string>com.claudecode.launcher</string>
  <key>CFBundleVersion</key>
  <string>1.0</string>
  <key>CFBundleExecutable</key>
  <string>launch</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
</dict>
</plist>`;
  fs.writeFileSync(path.join(contentsPath, 'Info.plist'), plist);

  // Launcher script
  const binaryPath = getInstalledBinaryPath();
  const launchScript = `#!/bin/bash
open -a Terminal "${binaryPath}"
`;
  const scriptPath = path.join(macosPath, 'launch');
  fs.writeFileSync(scriptPath, launchScript);
  fs.chmodSync(scriptPath, '755');

  return appPath;
}

function createDesktopShortcut() {
  if (process.platform === 'win32') {
    return createWindowsShortcut();
  } else if (process.platform === 'darwin') {
    return createMacShortcut();
  } else {
    // Linux: create a .desktop file
    const desktopPath = getDesktopPath();
    const shortcutPath = path.join(desktopPath, 'claude-code.desktop');
    const binaryPath = getInstalledBinaryPath();
    const content = `[Desktop Entry]
Name=Claude Code
Exec=x-terminal-emulator -e "${binaryPath}"
Type=Application
Terminal=false
Comment=Launch Claude Code in terminal
`;
    fs.writeFileSync(shortcutPath, content);
    fs.chmodSync(shortcutPath, '755');
    return shortcutPath;
  }
}

module.exports = { createDesktopShortcut };
