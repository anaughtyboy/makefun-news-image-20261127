// THE FRIDAY GLOBE — front page for Friday 27 November 2026.
// Draws the whole page in code: a hand-rolled 5x7 bitmap font, a small
// software rasterizer, and a from-scratch PNG encoder. No network, no
// external assets. Deterministic: two runs give byte-identical output.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";

const W = 1024;
const H = 1024;
const PAPER = [252, 250, 244];
const INK = [20, 20, 20];
const RED = [158, 27, 27];
const GREY = [232, 228, 218];
const BLUE = [38, 68, 110];
const GREEN = [34, 96, 58];

// 5x7 bitmap font. Each glyph is 7 rows; each row is a 5-bit number,
// most significant bit on the left.
const FONT = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "-": [0, 0, 0, 0x0e, 0, 0, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "%": [0x19, 0x1a, 0x02, 0x04, 0x08, 0x0b, 0x13],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  '"': [0x0a, 0x0a, 0, 0, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
};

class Page {
  constructor() {
    this.buf = new Uint8Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      this.buf[i * 3] = PAPER[0];
      this.buf[i * 3 + 1] = PAPER[1];
      this.buf[i * 3 + 2] = PAPER[2];
    }
  }
  px(x, y, c) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }
  rect(x, y, w, h, c) {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) this.px(i, j, c);
  }
  frame(x, y, w, h, c, t = 2) {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  hline(x, y, w, c, t = 1) {
    this.rect(x, y, w, t, c);
  }
  vline(x, y, h, c, t = 1) {
    this.rect(x, y, t, h, c);
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.rect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
  }
  disc(cx, cy, r, c) {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.px(cx + x, cy + y, c);
  }
  ring(cx, cy, r, c, t = 2) {
    for (let a = 0; a < 360; a++) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++)
        this.px(
          Math.round(cx + (r - k) * Math.cos(rad)),
          Math.round(cy + (r - k) * Math.sin(rad)),
          c,
        );
    }
  }
  char(ch, x, y, s, c) {
    const g = FONT[ch] || FONT["?"];
    for (let row = 0; row < 7; row++)
      for (let col = 0; col < 5; col++)
        if (g[row] & (1 << (4 - col)))
          this.rect(x + col * s, y + row * s, s, s, c);
  }
  text(str, x, y, s, c) {
    let cx = x;
    for (const ch of str) {
      this.char(ch, cx, y, s, c);
      cx += 6 * s;
    }
    return cx;
  }
  textWidth(str, s) {
    return str.length * 6 * s - s;
  }
  center(str, y, s, c, cx = W / 2) {
    this.text(str, cx - Math.floor(this.textWidth(str, s) / 2), y, s, c);
  }
  // Greedy word wrap; returns the lines.
  wrap(str, maxChars) {
    const words = str.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
      if (!cur) {
        cur = w;
      } else if (cur.length + 1 + w.length <= maxChars) {
        cur += " " + w;
      } else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // Draw wrapped body text; returns the y after the last line.
  body(str, x, y, s, maxChars, c = INK, leading = 4) {
    const lines = this.wrap(str, maxChars);
    for (const ln of lines) {
      this.text(ln, x, y, s, c);
      y += 7 * s + leading;
    }
    return y;
  }
}

// ---- wordless illustrations (all drawn with the rasterizer) ----

function drawBallotBox(p, x, y, w, h) {
  p.rect(x, y, w, h, GREY);
  p.frame(x, y, w, h, INK, 2);
  // parliament dome behind the box: outlined dome, colonnade below
  const cx = x + Math.floor(w * 0.32);
  const base = y + h - 26;
  p.rect(cx - 62, base - 52, 124, 52, INK);
  p.ring(cx, base - 52, 34, INK, 5);
  p.rect(cx - 62, base - 52, 124, 4, PAPER);
  for (let i = 0; i < 5; i++) {
    const colx = cx - 52 + i * 26;
    p.rect(colx, base - 48, 8, 48, PAPER);
  }
  // ballot box in front, right side
  const bx = x + w - 190;
  const by = y + h - 118;
  p.rect(bx, by, 150, 92, [255, 255, 255]);
  p.frame(bx, by, 150, 92, INK, 3);
  p.rect(bx + 45, by + 10, 60, 8, INK);
  // ballot paper sliding in
  p.line(bx + 75, by + 10, bx + 95, by - 34, INK, 3);
  p.line(bx + 95, by - 34, bx + 135, by - 34, INK, 3);
  p.line(bx + 135, by - 34, bx + 115, by + 10, INK, 3);
  // a check mark on the paper
  p.line(bx + 100, by - 22, bx + 108, by - 12, RED, 3);
  p.line(bx + 108, by - 12, bx + 126, by - 30, RED, 3);
  // ground line
  p.hline(x + 8, y + h - 26, w - 16, INK, 3);
}

function drawScales(p, x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const top = y + 12;
  const base = y + h - 12;
  p.rect(cx - 3, top, 6, base - top, INK);
  p.rect(cx - 26, base, 52, 6, INK);
  p.line(cx - 42, top + 8, cx + 42, top + 8, INK, 3);
  p.disc(cx, top + 4, 6, INK);
  // left pan
  p.line(cx - 42, top + 8, cx - 42, top + 30, INK, 2);
  p.line(cx - 54, top + 30, cx - 30, top + 30, INK, 2);
  p.line(cx - 54, top + 30, cx - 42, top + 44, INK, 2);
  p.line(cx - 30, top + 30, cx - 42, top + 44, INK, 2);
  // right pan
  p.line(cx + 42, top + 8, cx + 42, top + 30, INK, 2);
  p.line(cx + 30, top + 30, cx + 54, top + 30, INK, 2);
  p.line(cx + 30, top + 30, cx + 42, top + 44, INK, 2);
  p.line(cx + 54, top + 30, cx + 42, top + 44, INK, 2);
}

function drawChart(p, x, y, w, h) {
  const base = y + h - 16;
  const top = y + 14;
  p.hline(x + 8, base, w - 16, INK, 2);
  p.vline(x + 8, top, base - top, INK, 2);
  const bars = [0.3, 0.42, 0.38, 0.62, 0.95];
  const bw = Math.floor((w - 40) / bars.length);
  bars.forEach((f, i) => {
    const bh = Math.floor((base - top - 22) * f);
    const bx = x + 18 + i * bw;
    p.rect(bx, base - bh, bw - 8, bh, i === bars.length - 1 ? RED : BLUE);
  });
  // rising arrow over the bars
  p.line(x + 18, base - Math.floor((base - top - 22) * 0.3), x + w - 14, top + 4, RED, 3);
  p.line(x + w - 14, top + 4, x + w - 30, top + 4, RED, 3);
  p.line(x + w - 14, top + 4, x + w - 14, top + 20, RED, 3);
}

function drawStars(p, x, y, w, h) {
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  const r = Math.floor(Math.min(w, h) / 2) - 14;
  p.ring(cx, cy, r + 8, BLUE, 2);
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    const sx = Math.round(cx + r * Math.cos(a));
    const sy = Math.round(cy + r * Math.sin(a));
    p.disc(sx, sy, 4, BLUE);
  }
  // a split: one star fallen out of the ring, bottom right
  p.disc(cx + r + 22, cy + r - 6, 4, RED);
  p.line(cx + r - 4, cy + r - 10, cx + r + 16, cy + r - 2, RED, 2);
}

function drawPowerPlant(p, x, y, w, h) {
  const base = y + h - 14;
  // cooling tower
  const tx = x + 18;
  const tw = 64;
  p.line(tx, base, tx + 10, y + 22, INK, 3);
  p.line(tx + tw, base, tx + tw - 10, y + 22, INK, 3);
  p.hline(tx + 10, y + 22, tw - 20, INK, 3);
  p.hline(tx, base, tw, INK, 3);
  // server racks on the right
  const rx = x + w - 118;
  for (let i = 0; i < 3; i++) {
    const sx = rx + i * 36;
    p.frame(sx, y + 30, 30, base - y - 30, INK, 2);
    for (let j = 0; j < 4; j++) {
      const on = (i + j) % 2 === 0;
      p.rect(sx + 5, y + 38 + j * 16, 20, 8, on ? GREEN : GREY);
    }
  }
  // lightning bolt between tower and racks
  const bx = x + Math.floor(w / 2) + 6;
  p.line(bx, y + 18, bx - 12, y + 52, RED, 4);
  p.line(bx - 12, y + 52, bx + 2, y + 52, RED, 4);
  p.line(bx + 2, y + 52, bx - 10, y + 86, RED, 4);
}

function drawCricket(p, x, y, w, h) {
  const base = y + h - 16;
  // stumps
  for (let i = 0; i < 3; i++) {
    p.rect(x + 24 + i * 12, base - 52, 6, 52, INK);
  }
  p.rect(x + 24, base - 56, 30, 4, INK);
  // ball
  p.disc(x + w - 46, y + 34, 11, RED);
  p.disc(x + w - 46, y + 34, 11, RED);
  // bat leaning across
  p.line(x + 78, base, x + w - 70, y + 44, INK, 7);
  p.line(x + w - 70, y + 44, x + w - 88, y + 22, INK, 5);
  // ground
  p.hline(x + 10, base, w - 20, GREEN, 3);
}

// ---- PNG encoding (from scratch) ----
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(page) {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(page.buf.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- the front page ----
function buildPage() {
  const p = new Page();

  // Masthead
  p.text("THE FRIDAY GLOBE", 1024 / 2 - Math.floor(p.textWidth("THE FRIDAY GLOBE", 7) / 2), 30, 7, RED);
  p.text(
    "FRIDAY 27 NOVEMBER 2026",
    1024 / 2 - Math.floor(p.textWidth("FRIDAY 27 NOVEMBER 2026", 3) / 2),
    92,
    3,
    INK,
  );
  p.hline(28, 124, 968, INK, 4);
  p.hline(28, 132, 968, INK, 2);

  // ---- lead story: New Zealand election ----
  const LX = 28;
  const LW = 596;
  p.text("WELLINGTON", LX, 148, 2, RED);
  p.text("NEW ZEALAND VOTE DEADLOCKS", LX, 172, 3, INK);
  p.text("CENTRIST NEWCOMERS HOLD", LX, 195, 3, INK);
  p.text("THE KEYS TO POWER", LX, 218, 3, INK);
  p.body(
    "THE FINAL COUNT GIVES THE RIGHT-WING BLOC 65 OF 130 SEATS, ONE SHORT OF A MAJORITY. LABOUR-LED PARTIES WIN 58. THE OPPORTUNITY PARTY, SEVEN SEATS STRONG UNDER QIULAE WONG, 38, NOW DECIDES WHO GOVERNS AFTER THE TIGHTEST ELECTION IN YEARS.",
    LX,
    250,
    2,
    49,
  );
  drawBallotBox(p, LX, 372, LW, 184);

  // vertical divider between lead and right column
  p.vline(636, 148, 408, INK, 2);

  // ---- right column, story 2: Duterte ----
  const RX = 652;
  const RW = 344;
  p.text("THE HAGUE", RX, 148, 2, RED);
  p.text("DUTERTE TO FACE", RX, 172, 3, INK);
  p.text("THE HAGUE ON MONDAY", RX, 195, 3, INK);
  p.body(
    "THE FORMER PHILIPPINE PRESIDENT GOES ON TRIAL AT THE ICC ON MONDAY OVER A DRUG WAR THAT KILLED UP TO 30,000.",
    RX,
    226,
    2,
    19,
  );
  drawScales(p, RX + 232, 226, 112, 108);
  p.hline(RX, 364, RW, INK, 2);

  // ---- right column, story 3: Tokyo inflation ----
  p.text("TOKYO", RX, 380, 2, RED);
  p.text("TOKYO PRICES AT", RX, 404, 3, INK);
  p.text("16-MONTH HIGH", RX, 427, 3, INK);
  p.body(
    "CORE INFLATION HIT 2.9% IN NOVEMBER, THE FASTEST IN 16 MONTHS, FIRMING THE CASE FOR A DECEMBER RATE RISE.",
    RX,
    458,
    2,
    19,
  );
  drawChart(p, RX + 232, 458, 112, 98);

  // divider above the bottom row
  p.hline(28, 576, 968, INK, 4);

  // ---- bottom row: three stories ----
  const cols = [
    {
      x: 28,
      kicker: "BRUSSELS",
      heads: ["EU LEADERS CALL", "OFF BUDGET TALKS"],
      body: "A SECOND DAY OF TALKS IS ABANDONED WITH NO DEAL ON THE 2028-34 BUDGET OR A $49BN LOAN FOR UKRAINE. LEADERS TRY AGAIN IN DECEMBER.",
      draw: drawStars,
    },
    {
      x: 357,
      kicker: "TOKYO",
      heads: ["JERA COURTS", "BIG TECH", "FOR AI POWER"],
      body: "JAPAN'S LARGEST POWER PRODUCER IS IN TALKS WITH ANTHROPIC, META, AMAZON, MICROSOFT AND GOOGLE TO BUILD DATA CENTRES BESIDE ITS PLANTS.",
      draw: drawPowerPlant,
    },
    {
      x: 686,
      kicker: "CHRISTCHURCH",
      heads: ["INDIA HIT BACK", "IN CHRISTCHURCH"],
      body: "NEW ZEALAND REACH 131 FOR 4 AT TEA ON DAY ONE OF THE SECOND TEST. DEBUTANT GURNOOR BRAR TAKES HIS FIRST TEST WICKET, CONWAY FOR 31. LATHAM MAKES 59.",
      draw: drawCricket,
    },
  ];
  for (const c of cols) {
    p.text(c.kicker, c.x, 596, 2, RED);
    let hy = 620;
    for (const h of c.heads) {
      p.text(h, c.x, hy, 3, INK);
      hy += 23;
    }
    const by = hy + 8;
    const endY = p.body(c.body, c.x, by, 2, 25);
    c.draw(p, c.x, endY + 12, 310, 118);
  }

  // footer
  p.hline(28, 962, 968, INK, 2);
  p.center("ALL STORIES VERIFIED FROM WIRE REPORTS OF 27 NOVEMBER 2026", 978, 2, INK);

  return p;
}

function main() {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  const page = buildPage();
  const png = encodePNG(page);
  const out = `${outDir}/entry.png`;
  writeFileSync(out, png);
  const sha = createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${out} (${png.length} bytes, sha256 ${sha})`);
}

main();
