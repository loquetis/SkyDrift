import fs from "node:fs";
import path from "node:path";

const pngPath = path.resolve("build/icon.png");
const icoPath = path.resolve("build/icon.ico");
const png = fs.readFileSync(pngPath);

// ICO with a single PNG-compressed 512x512 image (Vista+).
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // 0 means 256+ ; Windows accepts PNG payload
entry.writeUInt8(0, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4);
entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(22, 12);

fs.writeFileSync(icoPath, Buffer.concat([header, entry, png]));
console.log("Wrote", icoPath, "bytes", 22 + png.length);
