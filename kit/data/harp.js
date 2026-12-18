// Harp binary messages (https://harp-tech.org), decoded in JS: enough for a
// first view without Python. Verified against harp-python/harpstore.
//
// Each message: type, length (bytes after these two), address, port,
// payload type, [seconds u32, ticks u16 of 32 us when timestamped], payload,
// checksum. Payload type: low nibble = element size, 0x80 signed, 0x40 float,
// 0x10 timestamped.

export const MESSAGE = { 1: "Read", 2: "Write", 3: "Event" };

export function decode(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let count = 0;
  for (let o = 0; o + 1 < bytes.length; o += bytes[o + 1] + 2) count++;
  const t = new Float64Array(count);
  const type = new Uint8Array(count);
  let values = null;
  let width = 0;
  for (let i = 0, o = 0; i < count; i++, o += bytes[o + 1] + 2) {
    const ptype = bytes[o + 4];
    const size = ptype & 0x0f;
    const stamped = ptype & 0x10;
    const start = o + 5 + (stamped ? 6 : 0);
    const n = (o + bytes[o + 1] + 1 - start) / size; // payload elements (checksum excluded)
    if (!values) {
      width = n;
      values = new Float64Array(count * width);
    }
    type[i] = bytes[o] & 0x07;
    t[i] = stamped ? view.getUint32(o + 5, true) + view.getUint16(o + 9, true) * 32e-6 : NaN;
    const read =
      ptype & 0x40 ? (p) => view.getFloat32(p, true)
      : size === 1 ? (ptype & 0x80 ? (p) => view.getInt8(p) : (p) => view.getUint8(p))
      : size === 2 ? (ptype & 0x80 ? (p) => view.getInt16(p, true) : (p) => view.getUint16(p, true))
      : ptype & 0x80 ? (p) => view.getInt32(p, true) : (p) => view.getUint32(p, true);
    for (let k = 0; k < Math.min(n, width); k++) values[i * width + k] = read(start + k * size);
  }
  return { t, type, values, width };
}

// Element `k` of every message of one type (3 = Event, 2 = Write).
export function column(d, k = 0, messageType = 3) {
  const t = [];
  const v = [];
  for (let i = 0; i < d.t.length; i++) {
    if (d.type[i] !== messageType) continue;
    t.push(d.t[i]);
    v.push(d.values[i * d.width + k]);
  }
  return { t: Float64Array.from(t), v: Float32Array.from(v) };
}
