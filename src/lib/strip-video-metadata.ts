/*
 * Takes the location (and the other notes a camera leaves, such as the phone's model) out of an
 * MP4 or QuickTime video before it's uploaded, since whoever can watch a video can download it.
 *
 * Such a file is a tree of boxes: size, four-letter type, contents. The notes sit in `udta` and
 * `meta` boxes, and sometimes a track of their own, separate from the picture and sound. Each is turned into a `free` box (padding
 * every player skips) of the same size and zeroed, so nothing else moves and the video isn't
 * re-encoded.
 */

export type VideoBytes = {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
  write(offset: number, bytes: Uint8Array): Promise<void>;
};

type Box = { type: string; start: number; body: number; end: number };

// The index of a file, not its picture and sound: a few MB even for hours of video.
const MAX_MOOV = 64 * 1024 * 1024;
const ZEROS = 1024 * 1024;
// Boxes that hold others, down to where a track describes what's in it.
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'moof', 'traf']);
// Picture, sound, depth, stills and timecode. Any other track is notes, and goes too.
const KEPT_TRACKS = new Set(['vide', 'soun', 'auxv', 'pict', 'tmcd']);
const BLANKED = new Set(['udta', 'meta', 'uuid']);

function parseHeader(head: Uint8Array, at: number, start: number, limit: number): Box {
  const view = new DataView(head.buffer, head.byteOffset + at, head.byteLength - at);
  if (view.byteLength < 8) throw new Error('Video is cut short');
  let size = view.getUint32(0);
  let header = 8;
  if (size === 1) {
    if (view.byteLength < 16) throw new Error('Video is cut short');
    size = view.getUint32(8) * 2 ** 32 + view.getUint32(12);
    header = 16;
  } else if (size === 0) {
    size = limit - start;
  }
  if (size < header || start + size > limit) throw new Error('Video has a broken box');
  const type = String.fromCharCode(head[at + 4], head[at + 5], head[at + 6], head[at + 7]);
  return { type, start, body: start + header, end: start + size };
}

async function zero(file: VideoBytes, start: number, end: number) {
  for (let at = start; at < end; at += ZEROS) {
    await file.write(at, new Uint8Array(Math.min(ZEROS, end - at)));
  }
}

async function blank(file: VideoBytes, box: Box) {
  await zero(file, box.body, box.end);
  // The type last: until then a half-blanked file still reads as having the box.
  await file.write(box.start + 4, new Uint8Array([0x66, 0x72, 0x65, 0x65])); // "free"
}

type Found = {
  boxes: Box[];
  /** Parts of the file holding a dropped track's contents. */
  ranges: { start: number; end: number }[];
};

/** A chunk of the file's index: its bytes, and where in the file they start. */
class Index {
  private view: DataView;

  constructor(
    private bytes: Uint8Array,
    private base: number
  ) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  u32(at: number) {
    return this.view.getUint32(at - this.base);
  }

  text(at: number) {
    return String.fromCharCode(...this.bytes.subarray(at - this.base, at - this.base + 4));
  }

  children(from: number, to: number): Box[] {
    const boxes: Box[] = [];
    // QuickTime may end a container with four zero bytes.
    for (let at = from; to - at >= 8; at = boxes[boxes.length - 1].end) {
      boxes.push(parseHeader(this.bytes.subarray(0, to - this.base), at - this.base, at, to));
    }
    return boxes;
  }

  child(box: Box, ...path: string[]): Box | undefined {
    let found: Box | undefined = box;
    for (const type of path) {
      if (!found) return undefined;
      found = this.children(found.body, found.end).find((b) => b.type === type);
    }
    return found;
  }
}

/** Where in the file a track's contents are, from its chunk and sample tables. */
function contentsOf(index: Index, trak: Box): Found['ranges'] {
  const stbl = index.child(trak, 'mdia', 'minf', 'stbl');
  const boxes = stbl ? index.children(stbl.body, stbl.end) : [];
  const table = (type: string) => boxes.find((b) => b.type === type);
  const stsz = table('stsz');
  const stsc = table('stsc');
  const chunks = table('stco') ?? table('co64');
  if (!stsz || !stsc || !chunks) throw new Error('Video track can’t be read');

  const fixedSize = index.u32(stsz.body + 4);
  const samples = index.u32(stsz.body + 8);
  const runs = index.u32(stsc.body + 4);
  const chunkCount = index.u32(chunks.body + 4);
  const ranges: Found['ranges'] = [];
  let sample = 0;
  let run = -1;
  for (let chunk = 1; chunk <= chunkCount && sample < samples; chunk++) {
    // Each run says how many samples are in every chunk from its first on.
    while (run + 1 < runs && index.u32(stsc.body + 8 + (run + 1) * 12) <= chunk) run++;
    if (run < 0) throw new Error('Video track can’t be read');
    const inChunk = index.u32(stsc.body + 8 + run * 12 + 4);
    const entry = chunks.body + 8;
    const start =
      chunks.type === 'co64'
        ? index.u32(entry + (chunk - 1) * 8) * 2 ** 32 + index.u32(entry + (chunk - 1) * 8 + 4)
        : index.u32(entry + (chunk - 1) * 4);
    let length = 0;
    for (let i = 0; i < inChunk && sample < samples; i++, sample++) {
      length += fixedSize || index.u32(stsz.body + 12 + sample * 4);
    }
    if (length) ranges.push({ start, end: start + length });
  }
  return ranges;
}

function findInside(index: Index, from: number, to: number, found: Found) {
  for (const box of index.children(from, to)) {
    if (box.type === 'cmov') throw new Error('Compressed video index');
    if (BLANKED.has(box.type)) {
      found.boxes.push(box);
    } else if (box.type === 'trak') {
      const hdlr = index.child(box, 'mdia', 'hdlr');
      if (hdlr && KEPT_TRACKS.has(index.text(hdlr.body + 8))) {
        findInside(index, box.body, box.end, found);
      } else {
        // Such as a GoPro's or drone's track of places, moment by moment.
        found.ranges.push(...contentsOf(index, box));
        found.boxes.push(box);
      }
    } else if (CONTAINERS.has(box.type)) {
      findInside(index, box.body, box.end, found);
    }
  }
}

function isBoxFile(head: Uint8Array) {
  const type = String.fromCharCode(...head.subarray(4, 8));
  return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(type);
}

/**
 * Blanks the notes in place. Other kinds of video (WebM, say) are left alone: they have no
 * place for a location. Throws when the file can't be understood well enough to be sure.
 */
export async function stripVideoMetadata(file: VideoBytes): Promise<void> {
  if (!isBoxFile(await file.read(0, 16))) return;

  const found: Found = { boxes: [], ranges: [] };
  let indexed = false;
  for (let at = 0; file.size - at >= 8; ) {
    const box = parseHeader(await file.read(at, 16), 0, at, file.size);
    if (BLANKED.has(box.type)) {
      found.boxes.push(box);
    } else if (box.type === 'moov' || box.type === 'moof') {
      const length = box.end - box.start;
      if (length > MAX_MOOV) throw new Error('Video index is too big');
      const bytes = await file.read(box.start, length);
      if (bytes.length !== length) throw new Error('Video is cut short');
      findInside(new Index(bytes, box.start), box.body, box.end, found);
      indexed = true;
    }
    at = box.end;
  }
  if (!indexed) throw new Error('Video has no index');
  for (const { start, end } of found.ranges) {
    // Never write past the end, whatever the tables say.
    if (end > file.size) throw new Error('Video track can’t be read');
    await zero(file, start, end);
  }
  for (const box of found.boxes) await blank(file, box);
}
