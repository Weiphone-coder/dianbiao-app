#!/usr/bin/env node
/**
 * Post-build script: injects custom app icon (mipmap resources + resources.arsc)
 * into the Nitron-built APK, then re-signs with the release keystore.
 *
 * Usage: node scripts/build-icon-apk.js
 */

import { readFile, writeFile, mkdir, rm } from 'fs/promises';
import { join, dirname } from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import sharp from 'sharp';
import { createHash } from 'crypto';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_DIR = join(__dirname, '..');
const DIST_DIR = join(PROJECT_DIR, 'dist');
const INPUT_APK = join(DIST_DIR, 'app.apk');
const OUTPUT_APK = join(DIST_DIR, 'app-signed.apk');
const ICON_192 = join(PROJECT_DIR, 'icon-192.png');
const ICON_512 = join(PROJECT_DIR, 'icon-512.png');
const KEYSTORE = join(PROJECT_DIR, 'nitron-release.keystore');
const SIGNER_JAR = join(PROJECT_DIR, 'node_modules', 'nitron', 'vendor', 'uber-apk-signer.jar');

// Mipmap density configs: [dirname, size, densityCode]
const MIPMAP_CONFIGS = [
  ['res/mipmap-mdpi', 48, 160],
  ['res/mipmap-hdpi', 72, 240],
  ['res/mipmap-xhdpi', 96, 320],
  ['res/mipmap-xxhdpi', 144, 480],
  ['res/mipmap-xxxhdpi', 192, 640],
];

// ─── ARSC Generator ───────────────────────────────────────────

function writeChunkHeader(buf, pos, type, headerSize, totalSize) {
  buf.writeUInt16LE(type, pos);
  buf.writeUInt16LE(headerSize, pos + 2);
  buf.writeUInt32LE(totalSize, pos + 4);
}

function writeStringPool(buf, pos, strings, isUtf8 = true) {
  const flags = isUtf8 ? 0x100 : 0;
  const headerSize = 28;
  const count = strings.length;

  // Encode strings as UTF-8
  const encoded = strings.map(s => Buffer.from(s, 'utf-8'));
  // Each string has: 2-byte length prefix (char count + byte count) + data + null terminator
  const stringData = encoded.map(s => {
    const prefix = Buffer.alloc(4);
    // UTF-8 char count (varint-like, but for <128 it's just the length)
    const charCount = s.length;
    const byteCount = s.length;
    if (charCount < 128) {
      prefix.writeUInt8(charCount, 0);
      prefix.writeUInt8(byteCount, 1);
    } else {
      prefix.writeUInt8((charCount >> 8) | 0x80, 0);
      prefix.writeUInt8(charCount & 0xff, 1);
      prefix.writeUInt8((byteCount >> 8) | 0x80, 2);
      prefix.writeUInt8(byteCount & 0xff, 3);
    }
    return Buffer.concat([prefix, s, Buffer.from([0])]);
  });

  // Calculate offsets
  const offsetsSize = count * 4;
  const stringsStart = headerSize + offsetsSize;
  const offsets = [];
  let cur = 0;
  for (const data of stringData) {
    offsets.push(cur);
    cur += data.length;
  }
  const stringsDataSize = cur;
  const totalUnpadded = stringsStart + stringsDataSize;
  const padding = (4 - (totalUnpadded % 4)) % 4;
  const totalSize = totalUnpadded + padding;

  const buf2 = Buffer.alloc(totalSize);
  writeChunkHeader(buf2, 0, 0x0001, headerSize, totalSize);
  buf2.writeUInt32LE(count, 8);
  buf2.writeUInt32LE(0, 12);  // styleCount
  buf2.writeUInt32LE(flags, 16);
  buf2.writeUInt32LE(stringsStart, 20);
  buf2.writeUInt32LE(0, 24);  // stylesStart

  for (let i = 0; i < offsets.length; i++) {
    buf2.writeUInt32LE(offsets[i], headerSize + i * 4);
  }
  let dataPos = stringsStart;
  for (const data of stringData) {
    data.copy(buf2, dataPos);
    dataPos += data.length;
  }
  // padding
  for (let i = 0; i < padding; i++) {
    buf2.writeUInt8(0, dataPos + i);
  }

  buf2.copy(buf, pos);
  return totalSize;
}

function buildResourcesArsc(packageName) {
  const PACKAGE_ID = 0x7f;
  const TYPE_MIPMAP = 0x0e;
  const ENTRY_IC_LAUNCHER = 0x0000;

  // Encode package name as UTF-16LE (128 bytes)
  const pkgNameBuf = Buffer.alloc(128);
  const pkgUtf16 = Buffer.from(packageName, 'utf16le');
  pkgUtf16.copy(pkgNameBuf, 0);

  const typeStrings = ['mipmap'];
  const keyStrings = ['ic_launcher'];

  // Calculate sizes
  const typePoolSize = 28 + typeStrings[0].length * 4 + typeStrings[0].length + 1 + (4 - (28 + 4 + typeStrings[0].length + 1) % 4) % 4;
  // Actually let me just build the type pool to get its size
  const typePoolBuf = Buffer.alloc(256);
  const actualTypePoolSize = writeStringPoolHelper(typePoolBuf, 0, typeStrings, true);

  const keyPoolBuf = Buffer.alloc(256);
  const actualKeyPoolSize = writeStringPoolHelper(keyPoolBuf, 0, keyStrings, true);

  const typeSpecSize = 16 + 4; // header(16) + entryCount * 4

  // For each config, type entry: header(84) + offset(4) + entry(16)
  const entrySize = 16; // size(2) + flags(2) + keyIdx(4) + value_size(2) + zero(1) + dataType(1) + data(4)
  const entriesPerConfig = 84 + 4 + entrySize;
  const allConfigsSize = MIPMAP_CONFIGS.length * entriesPerConfig;

  const packageHeaderSize = 288;
  const packageContentSize = actualTypePoolSize + actualKeyPoolSize + typeSpecSize + allConfigsSize;

  // Global string pool (empty)
  const globalPoolSize = 28;

  const totalSize = 12 + globalPoolSize + packageHeaderSize + packageContentSize;

  const buf = Buffer.alloc(totalSize + 16); // some extra buffer
  let pos = 0;

  // ─── ResTable_header ───
  writeChunkHeader(buf, pos, 0x0002, 12, totalSize);
  buf.writeUInt32LE(1, pos + 8); // packageCount
  pos += 12;

  // ─── Global String Pool (empty) ───
  writeChunkHeader(buf, pos, 0x0001, 28, 28);
  buf.writeUInt32LE(0, pos + 8);  // stringCount
  buf.writeUInt32LE(0, pos + 12); // styleCount
  buf.writeUInt32LE(0, pos + 16); // flags
  buf.writeUInt32LE(0, pos + 20); // stringsStart
  buf.writeUInt32LE(0, pos + 24); // stylesStart
  pos += 28;

  // ─── ResTable_package ───
  const packageStart = pos;
  const packageTotalSize = packageHeaderSize + packageContentSize;
  writeChunkHeader(buf, pos, 0x0200, 288, packageTotalSize);
  buf.writeUInt32LE(PACKAGE_ID, pos + 8);
  // package name (128 bytes UTF-16LE)
  pkgNameBuf.copy(buf, pos + 12);
  // offsets
  const typeStringsOffset = 288; // from package start
  const keyStringsOffset = typeStringsOffset + actualTypePoolSize;
  const typeSpecOffset = keyStringsOffset + actualKeyPoolSize;
  buf.writeUInt32LE(typeStringsOffset, pos + 140); // typeStrings
  buf.writeUInt32LE(0, pos + 144); // lastPublicType
  buf.writeUInt32LE(keyStringsOffset, pos + 148); // keyStrings
  buf.writeUInt32LE(0, pos + 152); // lastPublicKey
  buf.writeUInt32LE(0, pos + 156); // typeIdOffset (for shared libs)
  pos += 288;

  // ─── Type String Pool ───
  const tps = writeStringPoolHelper(buf, pos, typeStrings, true);
  pos += tps;

  // ─── Key String Pool ───
  const kps = writeStringPoolHelper(buf, pos, keyStrings, true);
  pos += kps;

  // ─── ResTable_typeSpec ───
  const typeSpecStart = pos;
  writeChunkHeader(buf, pos, 0x0202, 16, typeSpecSize);
  buf.writeUInt8(TYPE_MIPMAP, pos + 8);
  buf.writeUInt8(0, pos + 9);
  buf.writeUInt16LE(0, pos + 10);
  buf.writeUInt32LE(1, pos + 12); // entryCount
  buf.writeUInt32LE(0, pos + 16); // flags[0] = 0
  pos += typeSpecSize;

  // ─── ResTable_type entries for each density config ───
  for (const [, , density] of MIPMAP_CONFIGS) {
    const entryStart = pos;
    const typeEntryTotalSize = entriesPerConfig;
    writeChunkHeader(buf, pos, 0x0201, 84, typeEntryTotalSize);
    buf.writeUInt8(TYPE_MIPMAP, pos + 8);
    buf.writeUInt8(0, pos + 9);     // res0
    buf.writeUInt16LE(0, pos + 10); // res1
    buf.writeUInt32LE(1, pos + 12); // entryCount
    buf.writeUInt32LE(88, pos + 16); // entriesStart (header 84 + 4 bytes offsets)

    // ResTable_config (64 bytes)
    const configPos = pos + 20;
    buf.writeUInt32LE(64, configPos);     // size
    buf.writeUInt16LE(0, configPos + 4);  // mcc
    buf.writeUInt16LE(0, configPos + 6);  // mnc
    // language[2] = 0
    buf.writeUInt16LE(0, configPos + 8);
    // country[2] = 0
    buf.writeUInt16LE(0, configPos + 10);
    buf.writeUInt8(0, configPos + 12);    // orientation
    buf.writeUInt8(0, configPos + 13);    // touchscreen
    buf.writeUInt16LE(density, configPos + 14); // density
    // Rest of config is 0 (keyboard, navigation, inputFlags, etc.)
    for (let i = configPos + 16; i < configPos + 64; i++) {
      buf.writeUInt8(0, i);
    }

    // Actually, the AOSP has sdkVersion, minorVersion at positions 60, 62
    // For SDK 34 compat, let's set screenSize info
    // Pos 16 = keyboard (0)
    // Pos 17 = navigation (0)
    // Pos 18 = inputFlags (0)
    // Pos 20 = screenWidth (0)
    // Pos 22 = screenHeight (0)
    // Pos 24 = sdkVersion (0 = any)
    // Pos 26 = minorVersion (0)
    // Pos 28... = screenLayout, uiMode, etc.

    // Actually let me just leave everything as 0 after density. The config says size=64
    // so it's a 64-byte config with most fields unset (0 = wildcard).

    // Entry offset (points to the entry data relative to entriesStart)
    buf.writeUInt32LE(0, pos + 84); // offset = 0 (first entry right after offsets)
    pos += 88; // header(84) + offsets(4)

    // ─── ResTable_entry ───
    // size=8, flags=0, key=0 (index into key string pool)
    buf.writeUInt16LE(8, pos);     // size
    buf.writeUInt16LE(0, pos + 2); // flags
    buf.writeUInt32LE(0, pos + 4); // key index (0 = "ic_launcher")
    pos += 8;

    // ─── Res_value ───
    const resourceId = (PACKAGE_ID << 24) | (TYPE_MIPMAP << 16) | ENTRY_IC_LAUNCHER;
    buf.writeUInt16LE(8, pos);     // size
    buf.writeUInt8(0, pos + 2);    // zero
    buf.writeUInt8(0x01, pos + 3); // dataType = TYPE_REFERENCE
    buf.writeUInt32LE(resourceId, pos + 4);
    pos += 8;
  }

  return buf.subarray(0, pos);
}

// Helper to write a string pool and return its size
function writeStringPoolHelper(buf, pos, strings, isUtf8) {
  const flags = isUtf8 ? 0x100 : 0;
  const headerSize = 28;
  const count = strings.length;

  const encoded = strings.map(s => {
    const utf8 = Buffer.from(s, 'utf-8');
    const charCount = s.length;  // UTF-16 char count
    const byteCount = utf8.length;
    const lenBytes = [];
    // Encode lengths
    if (charCount < 128) {
      lenBytes.push(charCount);
    } else {
      lenBytes.push((charCount >> 8) | 0x80);
      lenBytes.push(charCount & 0xff);
    }
    if (byteCount < 128) {
      lenBytes.push(byteCount);
    } else {
      lenBytes.push((byteCount >> 8) | 0x80);
      lenBytes.push(byteCount & 0xff);
    }
    const prefix = Buffer.from(lenBytes);
    return Buffer.concat([prefix, utf8, Buffer.from([0])]);
  });

  const offsetsSize = count * 4;
  const stringsStart = headerSize + offsetsSize;
  const offsets = [];
  let cur = 0;
  for (const data of encoded) {
    offsets.push(cur);
    cur += data.length;
  }
  const stringsDataSize = cur;
  const unpadded = stringsStart + stringsDataSize;
  const padding = (4 - (unpadded % 4)) % 4;
  const totalSize = unpadded + padding;

  writeChunkHeader(buf, pos, 0x0001, headerSize, totalSize);
  buf.writeUInt32LE(count, pos + 8);
  buf.writeUInt32LE(0, pos + 12);   // styleCount
  buf.writeUInt32LE(flags, pos + 16);
  buf.writeUInt32LE(stringsStart, pos + 20);
  buf.writeUInt32LE(0, pos + 24);   // stylesStart

  for (let i = 0; i < offsets.length; i++) {
    buf.writeUInt32LE(offsets[i], pos + headerSize + i * 4);
  }
  let dataPos = pos + stringsStart;
  for (const data of encoded) {
    data.copy(buf, dataPos);
    dataPos += data.length;
  }
  // Zero padding
  for (let i = 0; i < padding; i++) {
    buf.writeUInt8(0, dataPos + i);
  }

  return totalSize;
}

// ─── Main Build Logic ─────────────────────────────────────────

async function generateIcons() {
  console.log('Generating mipmap icons...');
  const workDir = join(DIST_DIR, 'icon-work');
  await mkdir(workDir, { recursive: true });

  // Use the 512px icon as source for best quality downscaling
  const sourceIcon = ICON_512;
  console.log(`  Source: ${sourceIcon}`);

  for (const [dir, size] of MIPMAP_CONFIGS) {
    const outDir = join(workDir, dir);
    await mkdir(outDir, { recursive: true });
    const outFile = join(outDir, 'ic_launcher.png');

    try {
      const resized = await sharp(sourceIcon)
        .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      await writeFile(outFile, resized);
      console.log(`  ✓ ${dir}/ic_launcher.png (${size}x${size})`);
    } catch (err) {
      console.error(`  ✗ Failed to generate ${size}x${size}: ${err.message}`);
      throw err;
    }
  }

  // Also copy the original icon as the default (no-density) version
  const defaultDir = join(workDir, 'res/mipmap');
  await mkdir(defaultDir, { recursive: true });
  const defaultIcon = await sharp(sourceIcon)
    .resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  await writeFile(join(defaultDir, 'ic_launcher.png'), defaultIcon);

  return workDir;
}

async function injectIntoApk(apkPath, workDir, outputPath) {
  console.log('Injecting icon resources into APK...');

  const apkData = await readFile(apkPath);
  const zip = await JSZip.loadAsync(apkData);

  // Add mipmap icons
  for (const [dir] of MIPMAP_CONFIGS) {
    const iconPath = join(workDir, dir, 'ic_launcher.png');
    const iconData = await readFile(iconPath);
    zip.file(`${dir}/ic_launcher.png`, iconData, { compression: 'STORE' });
    console.log(`  ✓ Added ${dir}/ic_launcher.png`);
  }

  // Add default mipmap icon
  const defaultIconPath = join(workDir, 'res/mipmap/ic_launcher.png');
  const defaultIconData = await readFile(defaultIconPath);
  zip.file('res/mipmap/ic_launcher.png', defaultIconData, { compression: 'STORE' });
  console.log('  ✓ Added res/mipmap/ic_launcher.png');

  // Generate and add resources.arsc
  const arsc = buildResourcesArsc('com.meter.app');
  zip.file('resources.arsc', arsc, { compression: 'STORE' });
  console.log(`  ✓ Added resources.arsc (${arsc.length} bytes)`);

  // Write the modified APK
  const newApkData = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  await writeFile(outputPath, newApkData);
  console.log(`  ✓ Written: ${outputPath} (${(newApkData.length / 1024).toFixed(1)} KB)`);
}

async function signApk(apkPath) {
  console.log('Signing APK with release keystore...');

  const javaBin = process.env.JAVA_HOME
    ? join(process.env.JAVA_HOME.trim(), 'bin', 'java.exe')
    : 'java';

  const args = [
    '-jar', SIGNER_JAR,
    '--apks', apkPath,
    '--out', DIST_DIR,
    '--ks', KEYSTORE,
    '--ksAlias', 'release',
    '--ksPass', 'meter123456',
    '--ksKeyPass', 'meter123456',
    '--allowResign',
  ];

  try {
    const { stdout } = await execFileAsync(javaBin, args, { timeout: 120000 });
    console.log(stdout);
  } catch (err) {
    console.error('Signing failed:', err.message);
    if (err.stderr) console.error(err.stderr);
    throw err;
  }

  // Find the signed APK
  const { readdir, copyFile } = await import('fs/promises');
  const files = await readdir(DIST_DIR);
  const signedApk = files.find(f => f.endsWith('-aligned-signed.apk'));
  if (signedApk) {
    const finalPath = join(DIST_DIR, 'app.apk');
    await copyFile(join(DIST_DIR, signedApk), finalPath);
    console.log(`  ✓ Final APK: ${finalPath}`);
  }
}

async function main() {
  console.log('=== APK Icon Injection ===\n');

  // Step 1: Generate mipmap icons
  const workDir = await generateIcons();

  // Step 2: Inject into APK
  const tempApk = join(DIST_DIR, 'app-with-icon.apk');
  await injectIntoApk(INPUT_APK, workDir, tempApk);

  // Step 3: Re-sign
  await signApk(tempApk);

  // Cleanup
  await rm(workDir, { recursive: true, force: true });
  await rm(tempApk, { force: true });
  const signingTemp = join(DIST_DIR, '.signing-temp');
  await rm(signingTemp, { recursive: true, force: true });

  console.log('\n✓ Done! APK with custom icon ready at dist/app.apk');
}

main().catch(err => {
  console.error('\n✗ Build failed:', err.message);
  process.exit(1);
});
