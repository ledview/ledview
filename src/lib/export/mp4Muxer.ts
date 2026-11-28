export interface Mp4EncodedSample {
  data: Uint8Array;
  durationUs: number;
  isKey: boolean;
}

export interface Mp4MuxOptions {
  width: number;
  height: number;
  fps: number;
  /** Raw AVCDecoderConfigurationRecord bytes from VideoEncoder metadata.decoderConfig.description */
  avcC: Uint8Array;
  samples: Mp4EncodedSample[];
}

const TIMESCALE = 90000;

function concatArrays(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function u16(val: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, val & 0xffff, false);
  return b;
}

function u32(val: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, val >>> 0, false);
  return b;
}

function i16(val: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setInt16(0, val, false);
  return b;
}

function fourcc(tag: string): Uint8Array {
  const b = new Uint8Array(4);
  for (let i = 0; i < 4; i++) b[i] = tag.charCodeAt(i) & 0xff;
  return b;
}

function zeros(count: number): Uint8Array {
  return new Uint8Array(count);
}

function box(type: string, ...payloads: Uint8Array[]): Uint8Array {
  const body = concatArrays(payloads);
  return concatArrays([u32(8 + body.byteLength), fourcc(type), body]);
}

function fullBox(type: string, version: number, flags: number, ...payloads: Uint8Array[]): Uint8Array {
  const header = new Uint8Array([
    version & 0xff,
    (flags >> 16) & 0xff,
    (flags >> 8) & 0xff,
    flags & 0xff,
  ]);
  return box(type, header, ...payloads);
}

function unityMatrix(): Uint8Array {
  return concatArrays([
    u32(0x00010000), zeros(4), zeros(4),
    zeros(4), u32(0x00010000), zeros(4),
    zeros(4), zeros(4), u32(0x40000000),
  ]);
}

/**
 * Extracts ISO BMFF Box payload from WebCodecs VideoEncoder `description`.
 * Some browsers pass raw AVCDecoderConfigurationRecord, which goes directly inside `avcC`.
 */
function normalizeAvcC(desc: Uint8Array): Uint8Array {
  // If browser accidentally passed full avcC box header (`[size][a][v][c][C]`), strip 8 bytes
  if (
    desc.byteLength > 8 &&
    desc[4] === 0x61 &&
    desc[5] === 0x76 &&
    desc[6] === 0x63 &&
    desc[7] === 0x43
  ) {
    return desc.subarray(8);
  }
  return desc;
}

function buildMoov(
  width: number,
  height: number,
  fps: number,
  avcC: Uint8Array,
  samples: Mp4EncodedSample[],
  mdatPayloadOffset: number
): Uint8Array {
  const defaultTicks = Math.max(1, Math.round(TIMESCALE / Math.max(1, fps)));
  const durations = samples.map((s) =>
    s.durationUs > 0 ? Math.max(1, Math.round((s.durationUs / 1_000_000) * TIMESCALE)) : defaultTicks
  );
  const totalTicks = durations.reduce((acc, d) => acc + d, 0);

  // Build stts (run-length encoded sample durations)
  const sttsRuns: { count: number; delta: number }[] = [];
  for (const d of durations) {
    const last = sttsRuns[sttsRuns.length - 1];
    if (last && last.delta === d) {
      last.count++;
    } else {
      sttsRuns.push({ count: 1, delta: d });
    }
  }
  const sttsParts: Uint8Array[] = [u32(sttsRuns.length)];
  for (const r of sttsRuns) {
    sttsParts.push(u32(r.count), u32(r.delta));
  }
  const stts = fullBox("stts", 0, 0, ...sttsParts);

  // Build stss (1-based keyframe sample numbers)
  const keyIndices: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].isKey || i === 0) keyIndices.push(i + 1);
  }
  const stss = fullBox(
    "stss",
    0,
    0,
    u32(keyIndices.length),
    ...keyIndices.map((idx) => u32(idx))
  );

  // Build stsc (1 sample per chunk -> uniform & universal compatibility)
  const stsc = fullBox("stsc", 0, 0, u32(1), u32(1), u32(1), u32(1));

  // Build stsz (byte length of every encoded sample)
  const stsz = fullBox(
    "stsz",
    0,
    0,
    u32(0),
    u32(samples.length),
    ...samples.map((s) => u32(s.data.byteLength))
  );

  // Build stco (absolute byte offset of each chunk/sample from file start)
  const stcoOffsets: Uint8Array[] = [];
  let curOffset = mdatPayloadOffset;
  for (const s of samples) {
    stcoOffsets.push(u32(curOffset));
    curOffset += s.data.byteLength;
  }
  const stco = fullBox("stco", 0, 0, u32(samples.length), ...stcoOffsets);

  // VisualSampleEntry `avc1` containing `avcC`
  const avcCBox = box("avcC", normalizeAvcC(avcC));
  const avc1 = box(
    "avc1",
    zeros(6), // reserved
    u16(1), // data_reference_index
    zeros(16), // pre_defined + reserved + pre_defined[3]
    u16(width),
    u16(height),
    u32(0x00480000), // horizresolution 72 dpi
    u32(0x00480000), // vertresolution 72 dpi
    u32(0), // reserved
    u16(1), // frame_count
    zeros(32), // compressorname
    u16(0x0018), // depth = 24
    i16(-1), // pre_defined = -1
    avcCBox
  );
  const stsd = fullBox("stsd", 0, 0, u32(1), avc1);

  const stbl = box("stbl", stsd, stts, stss, stsc, stsz, stco);
  const url = fullBox("url ", 0, 1);
  const dref = fullBox("dref", 0, 0, u32(1), url);
  const dinf = box("dinf", dref);
  const vmhd = fullBox("vmhd", 0, 1, zeros(8));
  const minf = box("minf", vmhd, dinf, stbl);

  const mdhd = fullBox(
    "mdhd",
    0,
    0,
    u32(0), // creation_time
    u32(0), // modification_time
    u32(TIMESCALE),
    u32(totalTicks),
    u16(0x55c4), // 'und'
    u16(0)
  );
  const handlerName = new TextEncoder().encode("VideoHandler\0");
  const hdlr = fullBox(
    "hdlr",
    0,
    0,
    u32(0),
    fourcc("vide"),
    zeros(12),
    handlerName
  );
  const mdia = box("mdia", mdhd, hdlr, minf);

  const tkhd = fullBox(
    "tkhd",
    0,
    0x000003, // enabled | in_movie
    u32(0),
    u32(0),
    u32(1), // track_ID
    u32(0),
    u32(totalTicks),
    zeros(8),
    i16(0),
    i16(0),
    i16(0),
    u16(0),
    unityMatrix(),
    u32((width & 0xffff) << 16),
    u32((height & 0xffff) << 16)
  );
  const trak = box("trak", tkhd, mdia);

  const mvhd = fullBox(
    "mvhd",
    0,
    0,
    u32(0),
    u32(0),
    u32(TIMESCALE),
    u32(totalTicks),
    u32(0x00010000), // rate 1.0
    u16(0x0100), // volume 1.0
    zeros(10),
    unityMatrix(),
    zeros(24),
    u32(2) // next_track_ID
  );

  return box("moov", mvhd, trak);
}

/**
 * Muxes encoded H.264 AVCC samples into a fast-start ISO BMFF `.mp4` byte array.
 */
export function muxH264ToMp4(opts: Mp4MuxOptions): Uint8Array {
  const { width, height, fps, avcC, samples } = opts;
  if (samples.length === 0) {
    throw new Error("Cannot mux empty video sample list.");
  }

  const ftyp = box(
    "ftyp",
    fourcc("isom"),
    u32(0x00000200),
    fourcc("isom"),
    fourcc("iso2"),
    fourcc("avc1"),
    fourcc("mp41")
  );

  // Two-pass moov build so `moov` sits before `mdat` (fast-start) with exact `stco` offsets
  const moovDraft = buildMoov(width, height, fps, avcC, samples, 0);
  const mdatPayloadOffset = ftyp.byteLength + moovDraft.byteLength + 8;
  const moov = buildMoov(width, height, fps, avcC, samples, mdatPayloadOffset);
  const mdat = box("mdat", ...samples.map((s) => s.data));

  return concatArrays([ftyp, moov, mdat]);
}
