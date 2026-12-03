// ADDITION: small helpers the domain needs to run (ids, codes, clock, QR rendering).
// No domain logic lives here.
import QRCode from 'qrcode';

let seq = 0;

/** ID type from the diagram, implemented as a readable string ("session3"). */
export function newId(prefix = 'id') {
  seq += 1;
  return `${prefix}${seq}`;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid misreading

export function randomCode(length = 6) {
  let s = '';
  for (let i = 0; i < length; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

/** Random code that the `isTaken` predicate does not reject. */
export function uniqueCode(isTaken, length = 6) {
  let code;
  do code = randomCode(length);
  while (isTaken(code));
  return code;
}

/** DateTime type from the diagram, implemented as a JS Date. */
export function now() {
  return new Date();
}

/** Course.code is not a parameter of createCourse(name, term), so derive it: "CS 101: Intro" -> "CS101". */
export function deriveCourseCode(name) {
  const m = String(name).match(/([A-Za-z]{2,5})\s*-?\s*(\d{2,4})/);
  if (m) return (m[1] + m[2]).toUpperCase();
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 6);
}

/** Image type from the diagram, implemented as an SVG markup string (synchronous). */
export function renderQrSvg(text) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const { size, data } = qr.modules;
  const margin = 4;
  const dim = size + margin * 2;
  let path = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (data[r * size + c]) path += `M${c + margin} ${r + margin}h1v1h-1z`;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges">` +
    `<rect width="${dim}" height="${dim}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
  );
}
