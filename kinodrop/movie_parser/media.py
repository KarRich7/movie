"""Read MP4 timelines without decoding or loading video payloads into memory."""
from pathlib import Path
import struct


def _boxes(stream, start, end):
    position = start
    while position + 8 <= end:
        stream.seek(position)
        size, kind = struct.unpack('>I4s', stream.read(8))
        header = 8
        if size == 1:
            size = struct.unpack('>Q', stream.read(8))[0]
            header = 16
        elif size == 0:
            size = end - position
        if size < header or position + size > end:
            raise ValueError('Invalid MP4 box')
        yield kind, position + header, position + size
        position += size


def _payload(stream, start, end):
    # Sample tables are small; never read a malformed multi-megabyte table.
    if end - start > 4 * 1024 * 1024:
        raise ValueError('MP4 metadata too large')
    stream.seek(start)
    return stream.read(end - start)


def _u32(data, offset):
    return struct.unpack_from('>I', data, offset)[0]


def _timeline(data):
    offset = 20 if data[0] == 1 else 12
    scale = _u32(data, offset)
    ticks = struct.unpack_from('>Q' if data[0] == 1 else '>I', data, offset + 4)[0]
    unknown = (1 << (64 if data[0] == 1 else 32)) - 1
    return scale, ticks if ticks != unknown else 0


def mp4_duration(path):
    """Full duration of ordinary and fragmented local MP4s, or None.

    Fragmented uploads often have a zero mvhd duration. Browsers initially
    report only the fragments loaded so far, so scan every fragment's timeline
    while seeking past mdat (the actual audio/video bytes).
    """
    path = Path(path)
    if path.suffix.lower() != '.mp4' or not path.is_file():
        return None
    try:
        with path.open('rb') as stream:
            top = list(_boxes(stream, 0, path.stat().st_size))
            tracks, defaults, fragments = {}, {}, []
            movie_duration = 0
            for kind, start, end in top:
                if kind == b'moof':
                    fragments.append((start, end))
                if kind != b'moov':
                    continue
                for name, a, b in _boxes(stream, start, end):
                    if name == b'mvhd':
                        scale, ticks = _timeline(_payload(stream, a, b))
                        movie_duration = ticks / scale if scale else 0
                    elif name == b'trak':
                        track_id, scale, ticks, handler = None, 0, 0, b''
                        for field, c, d in _boxes(stream, a, b):
                            if field == b'tkhd':
                                data = _payload(stream, c, d)
                                track_id = _u32(data, 20 if data[0] == 1 else 12)
                            elif field == b'mdia':
                                for field, e, f in _boxes(stream, c, d):
                                    if field == b'mdhd':
                                        scale, ticks = _timeline(_payload(stream, e, f))
                                    elif field == b'hdlr':
                                        handler = _payload(stream, e, f)[8:12]
                        if track_id is not None and scale:
                            tracks[track_id] = {'scale': scale, 'end': ticks, 'handler': handler}
                    elif name == b'mvex':
                        for field, c, d in _boxes(stream, a, b):
                            if field == b'trex':
                                data = _payload(stream, c, d)
                                defaults[_u32(data, 4)] = _u32(data, 12)
            if movie_duration > 0:
                return movie_duration
            for start, end in fragments:
                for name, a, b in _boxes(stream, start, end):
                    if name != b'traf':
                        continue
                    track_id, default, decode_time, runs = None, 0, None, []
                    for field, c, d in _boxes(stream, a, b):
                        data = _payload(stream, c, d)
                        if field == b'tfhd':
                            flags, track_id = _u32(data, 0) & 0xffffff, _u32(data, 4)
                            offset = 8 + (8 if flags & 1 else 0) + (4 if flags & 2 else 0)
                            default = _u32(data, offset) if flags & 8 else defaults.get(track_id, 0)
                        elif field == b'tfdt':
                            decode_time = struct.unpack_from('>Q' if data[0] == 1 else '>I', data, 4)[0]
                        elif field == b'trun':
                            runs.append(data)
                    if track_id not in tracks:
                        continue
                    track = tracks[track_id]
                    cursor = decode_time if decode_time is not None else track['end']
                    for data in runs:
                        flags, count = _u32(data, 0) & 0xffffff, _u32(data, 4)
                        if count > 1_000_000:
                            raise ValueError('Invalid MP4 sample count')
                        offset = 8 + (4 if flags & 1 else 0) + (4 if flags & 4 else 0)
                        for _ in range(count):
                            duration = _u32(data, offset) if flags & 0x100 else default
                            if flags & 0x100:
                                offset += 4
                            offset += (4 if flags & 0x200 else 0) + (4 if flags & 0x400 else 0)
                            composition = 0
                            if flags & 0x800:
                                composition = struct.unpack_from('>i' if data[0] == 1 else '>I', data, offset)[0]
                                offset += 4
                            cursor += duration
                            track['end'] = max(track['end'], cursor + composition)
            durations = [track['end'] / track['scale'] for track in tracks.values() if track['handler'] in {b'vide', b'soun'}]
            duration = max(durations, default=0)
            return duration if duration > 0 else None
    except (OSError, ValueError, IndexError, struct.error):
        return None
