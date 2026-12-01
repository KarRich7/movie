import struct
import tempfile
import unittest
from pathlib import Path

from movie_parser.media import mp4_duration


def box(kind, payload):
    return struct.pack('>I4s', len(payload) + 8, kind) + payload


def full(flags=0, version=0):
    return struct.pack('>I', version << 24 | flags)


def fragmented_mp4():
    # Two fragments; the browser initially knows only the first five seconds.
    tkhd = box(b'tkhd', full() + struct.pack('>III', 0, 0, 1))
    mdhd = box(b'mdhd', full() + struct.pack('>IIII', 0, 0, 1000, 0))
    hdlr = box(b'hdlr', full() + struct.pack('>I4s', 0, b'vide'))
    trex = box(b'trex', full() + struct.pack('>IIIII', 1, 1, 1000, 0, 0))
    moov = box(b'moov', box(b'trak', tkhd + box(b'mdia', mdhd + hdlr)) + box(b'mvex', trex))
    fragments = b''
    for time, count in [(0, 5), (5000, 15)]:
        tfhd = box(b'tfhd', full() + struct.pack('>I', 1))
        tfdt = box(b'tfdt', full(version=1) + struct.pack('>Q', time))
        trun = box(b'trun', full() + struct.pack('>I', count))
        fragments += box(b'moof', box(b'traf', tfhd + tfdt + trun)) + box(b'mdat', b'video payload')
    return box(b'ftyp', b'isom\x00\x00\x00\x00isom') + moov + fragments


class MediaDurationTests(unittest.TestCase):
    def duration(self, payload):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'trailer.mp4'
            path.write_bytes(payload)
            return mp4_duration(path)

    def test_standard_duration(self):
        for version in (0, 1):
            with self.subTest(version=version):
                timeline = struct.pack('>QQIQ', 0, 0, 1000, 145500) if version else struct.pack('>IIII', 0, 0, 1000, 145500)
                self.assertEqual(self.duration(box(b'moov', box(b'mvhd', full(version=version) + timeline))), 145.5)

    def test_fragmented_duration_uses_all_fragments(self):
        self.assertEqual(self.duration(fragmented_mp4()), 20)

    def test_fragment_default_and_per_sample_duration(self):
        payload = fragmented_mp4()
        # Replace the last trun with explicit sample durations and signed offsets.
        last = box(b'trun', full() + struct.pack('>I', 15))
        samples = full(0x900, version=1) + struct.pack('>I', 2) + struct.pack('>IiIi', 4000, -1000, 7000, 2000)
        replacement = box(b'trun', samples)
        old_traf = payload.rfind(b'traf') - 4
        old_moof = payload.rfind(b'moof') - 4
        old_size = struct.unpack_from('>I', payload, old_moof)[0]
        old_payload = payload[old_traf + 8:old_moof + old_size]
        payload = payload[:old_moof] + box(b'moof', box(b'traf', old_payload.replace(last, replacement))) + payload[old_moof + old_size:]
        self.assertEqual(self.duration(payload), 18)

    def test_invalid_or_empty_media_has_no_duration(self):
        for payload in [b'', b'not an mp4', box(b'moov', b'broken'), struct.pack('>I4s', 9999, b'moov')]:
            with self.subTest(payload=payload):
                self.assertIsNone(self.duration(payload))
