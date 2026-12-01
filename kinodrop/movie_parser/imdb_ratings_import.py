"""Refresh local episode ratings from IMDb's non-commercial data files."""
import argparse
import csv
import gzip
import io
import json
from pathlib import Path
from urllib.request import urlopen

from . import render
from .series_store import load_series

DATASETS = 'https://datasets.imdbws.com/'
RATINGS = Path(__file__).with_name('imdb-episode-ratings-snapshot.json')
SERIES = {
    '404900': 'tt0903747', '79848': 'tt0141842', '1227803': 'tt7366338',
    '796660': 'tt3032476', '77202': 'tt0078655', '89540': 'tt0069628',
    '77044': 'tt0108778', '591929': 'tt1865718', '378244': 'tt1048097',
    '464963': 'tt0944947', '839458': 'tt3581920', '859908': 'tt4158110',
    '915196': 'tt4574334', '986788': 'tt7660850', '1032606': 'tt5753856',
    '1118138': 'tt8111088', '1309707': 'tt10986410', '1316601': 'tt11198330',
    '1343318': 'tt11280740', '4836083': 'tt17220216', '5253825': 'tt26545992',
    '6012599': 'tt22202452', '681831': 'tt2356777', '4445150': 'tt11126994',
}


def rows(filename):
    with urlopen(DATASETS + filename, timeout=30) as response:
        with io.TextIOWrapper(gzip.GzipFile(fileobj=response), encoding='utf-8', newline='') as source:
            yield from csv.DictReader(source, delimiter='\t', quoting=csv.QUOTE_NONE)


def refresh(destination):
    series_by_imdb = {value: key for key, value in SERIES.items()}
    # Keep only episodes already identified in KinoDrop. Specials, alternate
    # cuts and episodes that have yet to be verified stay out of the join.
    known = {
        str(item.get('kinopoisk_id')): {(str(ep['season']), str(ep['number']))
                                     for ep in item.get('episodes', []) if ep.get('number')}
        for item in load_series(render.DEFAULT_OUTPUT_DIR)
    }
    episodes = {}
    for row in rows('title.episode.tsv.gz'):
        show = series_by_imdb.get(row['parentTconst'])
        pair = row['seasonNumber'], row['episodeNumber']
        if show and pair in known.get(show, set()):
            episodes[row['tconst']] = (show, '.'.join(pair))
    data = {show: {'imdb_id': imdb_id, 'ratings': {}} for show, imdb_id in SERIES.items()}
    for row in rows('title.ratings.tsv.gz'):
        match = episodes.get(row['tconst'])
        if match:
            show, code = match
            data[show]['ratings'][code] = [row['tconst'], float(row['averageRating']), int(row['numVotes'])]
    render.write_atomic(destination, json.dumps({'source': DATASETS, 'series': data}, ensure_ascii=False, indent=2))
    for show, item in data.items():
        print(f'{show} · IMDb: {len(item["ratings"])} оценок эпизодов', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    refresh(RATINGS)


if __name__ == '__main__':
    main()
