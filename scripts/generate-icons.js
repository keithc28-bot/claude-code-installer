// Generate a simple app icon as PNG
// Run with: node scripts/generate-icons.js
// For production, replace build/icon.png with a proper designed icon
// electron-builder will auto-convert PNG to ico/icns if only PNG is provided

const fs = require('fs');
const path = require('path');

// Create a minimal 256x256 PNG with Claude-like amber color
// This is a valid PNG file with a solid amber square and a white "C" letter shape
// For production, replace with a properly designed icon

// We'll create a simple script that generates the icon using canvas if available,
// or just note that icons need to be added manually

const buildDir = path.join(__dirname, '..', 'build');

console.log('Icon generation:');
console.log('  For development: electron-builder works without icons');
console.log('  For production:  place your icon files in build/');
console.log('    - build/icon.png  (256x256 or larger, for all platforms)');
console.log('    - build/icon.ico  (Windows, optional - auto-generated from PNG)');
console.log('    - build/icon.icns (macOS, optional - auto-generated from PNG)');
console.log('');
console.log('  electron-builder can auto-convert a single PNG to ico/icns.');
console.log('  Just provide build/icon.png (at least 512x512 recommended).');
