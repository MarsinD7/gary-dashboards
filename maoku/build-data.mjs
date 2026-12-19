#!/usr/bin/env node
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const VAULT_DIR = path.join(DIR, "vault");
const DEFAULT_PROJECT = process.env.GCP_PROJECT || "bright-insight-0skhn";
const DEFAULT_SECRET = process.env.MAOKU_SECRET_NAME || "maoku-vault-key";

function getKeyBytes() {
  let rawB64 = (process.env.MAOKU_VAULT_KEY || "").trim();
  if (!rawB64) {
    rawB64 = execFileSync(
      "gcloud",
      [
        "secrets",
        "versions",
        "access",
        "latest",
        `--secret=${DEFAULT_SECRET}`,
        `--project=${DEFAULT_PROJECT}`,
        "--quiet",
      ],
      { encoding: "utf8" }
    ).trim();
  }
  const key = Buffer.from(rawB64, "base64");
  if (key.length !== 32) {
    throw new Error(`Expected 32-byte AES-256 key, got ${key.length} bytes`);
  }
  return key;
}

export function encryptBuffer(plainBuf, keyBytes) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, encrypted, tag]);
}

export function decryptBuffer(packedBuf, keyBytes) {
  if (packedBuf.length < 28) throw new Error("Ciphertext too short");
  const iv = packedBuf.subarray(0, 12);
  const tag = packedBuf.subarray(packedBuf.length - 16);
  const ciphertext = packedBuf.subarray(12, packedBuf.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", keyBytes, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function opaqueAssetName(relPath) {
  return createHash("sha256").update(relPath).digest("hex").slice(0, 16) + ".enc";
}

function encryptVault(sourceDir = DIR) {
  const jsonPath = path.resolve(sourceDir, "data.json");
  if (!existsSync(jsonPath)) {
    throw new Error(`Source data.json not found at ${jsonPath}`);
  }
  const keyBytes = getKeyBytes();
  const parsed = JSON.parse(readFileSync(jsonPath, "utf8"));
  for (const k of ["meta", "ideas", "stories", "artworks"]) {
    if (!parsed[k]) throw new Error(`Missing required key "${k}" in data.json`);
  }

  rmSync(VAULT_DIR, { recursive: true, force: true });
  mkdirSync(VAULT_DIR, { recursive: true });

  const assetMap = new Map();
  let encryptedAssets = 0;

  function encryptAsset(relPath) {
    if (!relPath) return "";
    if (relPath.startsWith("vault/")) return relPath;
    if (assetMap.has(relPath)) return assetMap.get(relPath);
    const absSrc = path.resolve(sourceDir, relPath);
    if (!existsSync(absSrc)) {
      throw new Error(`Referenced artwork file not found: ${absSrc}`);
    }
    const encName = opaqueAssetName(relPath);
    const encRel = `vault/${encName}`;
    const plain = readFileSync(absSrc);
    writeFileSync(path.join(VAULT_DIR, encName), encryptBuffer(plain, keyBytes));
    assetMap.set(relPath, encRel);
    encryptedAssets++;
    return encRel;
  }

  const rewritten = structuredClone(parsed);
  for (const art of rewritten.artworks) {
    if (art.src) {
      art.origSrc = art.src;
      art.src = encryptAsset(art.src);
    }
    if (art.thumb) {
      art.origThumb = art.thumb;
      art.thumb = encryptAsset(art.thumb);
    }
    art.mime = "image/webp";
  }

  const dataPlain = Buffer.from(JSON.stringify(rewritten), "utf8");
  writeFileSync(path.join(VAULT_DIR, "data.enc"), encryptBuffer(dataPlain, keyBytes));

  const manifest = {
    version: 1,
    alg: "AES-GCM",
    ivBytes: 12,
    data: "vault/data.enc",
    assetCount: encryptedAssets,
    encryptedAt: new Date().toISOString(),
  };
  writeFileSync(path.join(VAULT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log(
    `[maoku/build-data] Encrypted vault: ${rewritten.ideas.length} ideas, ${rewritten.stories.length} stories, ${rewritten.artworks.length} artworks (${encryptedAssets} encrypted image blobs).`
  );
}

function decryptVault(outDir) {
  if (!outDir) throw new Error("Provide target directory: node maoku/build-data.mjs --decrypt /tmp/maoku-plain");
  const target = path.resolve(outDir);
  const keyBytes = getKeyBytes();
  const dataEnc = readFileSync(path.join(VAULT_DIR, "data.enc"));
  const data = JSON.parse(decryptBuffer(dataEnc, keyBytes).toString("utf8"));

  mkdirSync(path.join(target, "img"), { recursive: true });
  for (const art of data.artworks || []) {
    if (art.src?.startsWith("vault/")) {
      const destRel = art.origSrc || `img/${art.id}.webp`;
      const plain = decryptBuffer(readFileSync(path.join(DIR, art.src)), keyBytes);
      const destAbs = path.join(target, destRel);
      mkdirSync(path.dirname(destAbs), { recursive: true });
      writeFileSync(destAbs, plain);
      art.src = destRel;
      delete art.origSrc;
    }
    if (art.thumb?.startsWith("vault/")) {
      const destRel = art.origThumb || `img/${art.id}-thumb.webp`;
      const plain = decryptBuffer(readFileSync(path.join(DIR, art.thumb)), keyBytes);
      const destAbs = path.join(target, destRel);
      mkdirSync(path.dirname(destAbs), { recursive: true });
      writeFileSync(destAbs, plain);
      art.thumb = destRel;
      delete art.origThumb;
    }
    delete art.mime;
  }

  writeFileSync(path.join(target, "data.json"), JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log(`[maoku/build-data] Decrypted vault into ${target}`);
}

function verifyVault() {
  const manifestPath = path.join(VAULT_DIR, "manifest.json");
  if (!existsSync(manifestPath)) throw new Error("Missing maoku/vault/manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (!existsSync(path.join(DIR, manifest.data))) throw new Error(`Missing ${manifest.data}`);
  const encFiles = readdirSync(VAULT_DIR).filter((f) => f.endsWith(".enc"));
  if (encFiles.length < 2) throw new Error("Vault appears incomplete");
  if (existsSync(path.join(DIR, "data.json")) || existsSync(path.join(DIR, "data.js"))) {
    throw new Error("Privacy guard: plaintext maoku/data.json or maoku/data.js must not remain in repo");
  }
  const imgDir = path.join(DIR, "img");
  if (existsSync(imgDir)) {
    const plainImgs = readdirSync(imgDir).filter((f) => /\.(webp|png|jpe?g|gif)$/i.test(f));
    if (plainImgs.length > 0) {
      throw new Error(`Privacy guard: plaintext images remain in maoku/img: ${plainImgs.join(", ")}`);
    }
  }
  console.log(`[maoku/build-data] Vault verified OK (${encFiles.length} encrypted files, zero plaintext files).`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const args = process.argv.slice(2);
  if (args[0] === "--decrypt") {
    decryptVault(args[1]);
  } else if (args[0] === "--check") {
    verifyVault();
  } else if (args[0] === "--encrypt") {
    encryptVault(args[1] || DIR);
  } else {
    encryptVault(DIR);
  }
}
