// Generates sample.pcd: a torus with rgb-tinted points by height
const fs = require('fs');
const path = require('path');

const N = 50000;
const R = 3, r = 1;
const pts = [];
for (let i = 0; i < N; i++) {
  const u = Math.random() * Math.PI * 2;
  const v = Math.random() * Math.PI * 2;
  const x = (R + r * Math.cos(v)) * Math.cos(u);
  const y = (R + r * Math.cos(v)) * Math.sin(u);
  const z = r * Math.sin(v);
  // pack rgb as float (PCL convention: uint32 0xRRGGBB reinterpreted as float32)
  const t = (z + r) / (2 * r);
  const R8 = Math.round(255 * t);
  const G8 = Math.round(255 * (1 - Math.abs(t - 0.5) * 2));
  const B8 = Math.round(255 * (1 - t));
  const u32 = (R8 << 16) | (G8 << 8) | B8;
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(u32, 0);
  const rgbF = buf.readFloatLE(0);
  pts.push(`${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)} ${rgbF}`);
}

const header =
`# .PCD v0.7 - Point Cloud Data file format
VERSION 0.7
FIELDS x y z rgb
SIZE 4 4 4 4
TYPE F F F F
COUNT 1 1 1 1
WIDTH ${N}
HEIGHT 1
VIEWPOINT 0 0 0 1 0 0 0
POINTS ${N}
DATA ascii
`;

fs.writeFileSync(path.join(__dirname, 'sample.pcd'), header + pts.join('\n') + '\n');
console.log(`Wrote sample/sample.pcd with ${N} points`);
