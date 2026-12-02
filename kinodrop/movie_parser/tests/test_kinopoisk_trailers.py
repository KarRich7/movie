import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from movie_parser.kp_trailers import cache_kinopoisk_trailer, cache_mp4


class KinopoiskTrailerTests(unittest.TestCase):
    def test_http_download_publishes_only_complete_mp4(self):
        def box(kind, data):
            return struct.pack('>I4s', len(data) + 8, kind) + data

        payload = box(b'ftyp', b'isom\0\0\0\0') + box(
            b'moov', box(b'mvhd', b'\0' * 12 + struct.pack('>II', 1000, 13000))
        )
        response = MagicMock(status_code=200, headers={'Content-Type': 'video/mp4', 'Content-Length': str(len(payload))})
        response.__enter__.return_value = response
        response.iter_content.return_value = [payload[:30], payload[30:]]
        source = 'https://kp.cdn.yandex.net/trailer.mp4'
        with tempfile.TemporaryDirectory() as folder, patch('requests.get', return_value=response) as get:
            target = Path(folder) / 'trailer.mp4'
            self.assertTrue(cache_mp4(source, target))
            self.assertEqual(target.read_bytes(), payload)
            self.assertFalse(get.call_args.kwargs['allow_redirects'])
            response.iter_content.return_value = [payload[:30]]
            self.assertFalse(cache_mp4(source, target))
            self.assertEqual(target.read_bytes(), payload)
            self.assertEqual(list(Path(folder).iterdir()), [target])

    def test_only_the_requested_title_can_supply_a_trailer(self):
        class Browser:
            def get(self, address):
                self.current_url = address

            def execute_script(self, _):
                if self.current_url.endswith('/type/1/'):
                    return [
                        ['https://www.kinopoisk.ru/series/900/video/123/', 'трейлер (дублированный)'],
                        ['https://www.kinopoisk.ru/series/100/video/456/', 'трейлер'],
                        ['https://www.kinopoisk.ru/series/100/video/789/', 'русский трейлер'],
                    ]
                return ['https://kp.cdn.yandex.net/trailer.mp4']

        expected = 'https://www.kinopoisk.ru/series/100/video/789/'
        with tempfile.TemporaryDirectory() as folder, patch('movie_parser.kp_trailers.cache_mp4', return_value=False) as save:
            browser = Browser()
            self.assertEqual(cache_kinopoisk_trailer(browser, 'series', 100, folder), (expected, ''))
            save.assert_called_once_with('https://kp.cdn.yandex.net/trailer.mp4', Path(folder) / 'trailers/kp-series_100.mp4')
            save.return_value = True
            self.assertEqual(cache_kinopoisk_trailer(browser, 'series', 100, folder, expected),
                             (expected, 'trailers/kp-series_100.mp4'))
