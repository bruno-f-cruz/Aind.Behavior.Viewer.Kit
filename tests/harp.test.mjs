import { test } from "node:test";
import assert from "node:assert/strict";
import { decode, column } from "../kit/data/harp.js";

// One timestamped message: type, length, address, port, payload type, seconds (u32),
// ticks of 32 us (u16), payload, checksum.
function message(type, address, ptype, seconds, ticks, payload) {
  const size = ptype & 0x0f;
  const bytes = new Uint8Array(5 + 6 + payload.length * size + 1);
  const view = new DataView(bytes.buffer);
  bytes.set([type, bytes.length - 2, address, 0xff, ptype]);
  view.setUint32(5, seconds, true);
  view.setUint16(9, ticks, true);
  payload.forEach((v, i) => {
    const o = 11 + i * size;
    if (ptype & 0x40) view.setFloat32(o, v, true);
    else if (size === 2) ptype & 0x80 ? view.setInt16(o, v, true) : view.setUint16(o, v, true);
    else view.setUint8(o, v);
  });
  return bytes;
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) out.set(p, (o += p.length) - p.length);
  return out;
};

test("decodes signed 16-bit arrays with timestamps", () => {
  const bytes = concat(message(3, 33, 0x92, 10, 0, [1, -2, 3, 4]), message(3, 33, 0x92, 10, 31250, [5, 6, 7, -8]));
  const d = decode(bytes);
  assert.equal(d.t.length, 2);
  assert.equal(d.width, 4);
  assert.deepEqual([...d.values], [1, -2, 3, 4, 5, 6, 7, -8]);
  assert.equal(d.t[0], 10);
  assert.ok(Math.abs(d.t[1] - 11) < 1e-9);
});

test("column keeps one message type", () => {
  const bytes = concat(message(2, 48, 0x54, 1, 0, [100]), message(3, 48, 0x54, 2, 0, [99.5]));
  assert.deepEqual([...column(decode(bytes), 0, 3).v], [99.5]);
  assert.deepEqual([...column(decode(bytes), 0, 2).t], [1]);
});
