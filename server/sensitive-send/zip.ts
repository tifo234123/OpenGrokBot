// An Office file in memory: the parts of a .docx, .xlsx or .pptx read from its bytes, and a copy written back with some
// parts changed or gone. Parts left alone keep their compressed bytes. No ZIP64, no encryption, no spanning: Office
// writes none of them for a file this check reads.
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

export class ZipUnreadable extends Error {
  readonly encrypted: boolean;
  constructor(message: string, encrypted = false) {
    super(message);
    this.encrypted = encrypted;
  }
}

export interface ZipPart {
  name: string;
  method: 0 | 8;
  crc: number;
  size: number;
  compressed: Buffer;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
/** An encrypted Office file is an OLE compound file, not a ZIP. */
const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

export function readZip(bytes: Uint8Array, limits: { maxParts: number; maxBytes: number }): Map<string, ZipPart> {
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (data.subarray(0, 8).equals(OLE_MAGIC)) throw new ZipUnreadable("the file is password-protected", true);
  let eocd = -1;
  for (let at = data.length - 22; at >= Math.max(0, data.length - 22 - 0xffff); at -= 1) {
    if (data.readUInt32LE(at) === EOCD) { eocd = at; break; }
  }
  if (eocd < 0) throw new ZipUnreadable("the file is not a valid Office file");
  const count = data.readUInt16LE(eocd + 10);
  let cursor = data.readUInt32LE(eocd + 16);
  if (count > limits.maxParts) throw new ZipUnreadable("the file has too many parts");
  const parts = new Map<string, ZipPart>();
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > data.length || data.readUInt32LE(cursor) !== CENTRAL) throw new ZipUnreadable("the file is damaged");
    const flags = data.readUInt16LE(cursor + 8);
    const method = data.readUInt16LE(cursor + 10);
    const crc = data.readUInt32LE(cursor + 16);
    const compressedSize = data.readUInt32LE(cursor + 20);
    const size = data.readUInt32LE(cursor + 24);
    const nameLength = data.readUInt16LE(cursor + 28);
    const extraLength = data.readUInt16LE(cursor + 30);
    const commentLength = data.readUInt16LE(cursor + 32);
    const offset = data.readUInt32LE(cursor + 42);
    const name = data.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    cursor += 46 + nameLength + extraLength + commentLength;
    if (flags & 1) throw new ZipUnreadable("the file is password-protected", true);
    if (method !== 0 && method !== 8) throw new ZipUnreadable("the file uses a compression the check cannot read");
    if (size === 0xffffffff || offset === 0xffffffff) throw new ZipUnreadable("the file is too large to check");
    total += size;
    if (total > limits.maxBytes) throw new ZipUnreadable("the file is too large to check");
    if (offset + 30 > data.length || data.readUInt32LE(offset) !== LOCAL) throw new ZipUnreadable("the file is damaged");
    const start = offset + 30 + data.readUInt16LE(offset + 26) + data.readUInt16LE(offset + 28);
    if (start + compressedSize > data.length) throw new ZipUnreadable("the file is damaged");
    if (name.endsWith("/")) continue;
    parts.set(name, { name, method, crc, size, compressed: data.subarray(start, start + compressedSize) });
  }
  return parts;
}

export function partBytes(part: ZipPart): Buffer {
  if (part.method === 0) return part.compressed;
  try {
    return inflateRawSync(part.compressed, { maxOutputLength: Math.max(part.size, 1) });
  } catch {
    throw new ZipUnreadable("the file is damaged");
  }
}

export function partText(part: ZipPart): string {
  return partBytes(part).toString("utf8");
}

/** The parts in order, each either kept as it was read or replaced by new bytes. */
export function writeZip(parts: ReadonlyArray<ZipPart | { name: string; data: Buffer }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const part of parts) {
    const fresh = "data" in part;
    const compressed = fresh ? deflateRawSync(part.data) : part.compressed;
    const method = fresh ? 8 : part.method;
    const crc = fresh ? crc32(part.data) : part.crc;
    const size = fresh ? part.data.length : part.size;
    const name = Buffer.from(part.name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, compressed);
    centrals.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
