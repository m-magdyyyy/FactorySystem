#!/usr/bin/env node
/*
  Obfuscate all .js files in the current directory (recursively) using javascript-obfuscator.
  - Source: current working directory
  - Output: ./protected-src
  - Exclude: node_modules, dist, protected-src, .git
*/

const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const sourceDir = process.cwd();
const outputDir = path.join(sourceDir, 'protected-src');

const EXCLUDE_DIRS = new Set(['node_modules', 'dist', 'protected-src', '.git']);

function isExcluded(relPath) {
  const parts = relPath.split(path.sep);
  return parts.some(p => EXCLUDE_DIRS.has(p));
}

function getJsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const rel = path.relative(sourceDir, fullPath);
    if (isExcluded(rel)) continue;
    if (entry.isDirectory()) {
      files.push(...getJsFiles(fullPath));
    } else if (entry.isFile() && fullPath.toLowerCase().endsWith('.js')) {
      files.push(fullPath);
    }
  }
  return files;
}

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

function obfuscateAll() {
  fs.mkdirSync(outputDir, { recursive: true });
  const files = getJsFiles(sourceDir);
  if (files.length === 0) {
    console.log('No .js files found to obfuscate.');
    return;
  }

  for (const file of files) {
    const rel = path.relative(sourceDir, file);
    console.log('Obfuscating:', rel);
    const code = fs.readFileSync(file, 'utf8');
    const obfuscated = JavaScriptObfuscator.obfuscate(code, {
      compact: true,
      controlFlowFlattening: true,
      controlFlowFlatteningThreshold: 1,
      selfDefending: true,
      stringArray: true,
      stringArrayThreshold: 1,
    }).getObfuscatedCode();
    const outPath = path.join(outputDir, rel);
    ensureDir(outPath);
    fs.writeFileSync(outPath, obfuscated, 'utf8');
  }

  console.log(`\nDone. Obfuscated files written to ${path.relative(sourceDir, outputDir)}`);
}

obfuscateAll();
