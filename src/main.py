"""Command-line entry point. All file loading stays outside timed algorithms."""

import argparse
import json
import sys
from pathlib import Path

from src.loader import load, export_master
from src import campaign


def main():
    parser = argparse.ArgumentParser(description='LIFELINE relief-command engine')
    parser.add_argument('--data', default='data/iteration1/cases.xlsx', help='XLSX or CSV master directory')
    parser.add_argument('--case', action='append', dest='cases', help='repeat to select cases')
    parser.add_argument('--output', default='results/campaigns')
    parser.add_argument('--export-csv', metavar='DIRECTORY')
    args = parser.parse_args()
    try:
        if args.export_csv:
            export_master(args.data, args.export_csv, 'local-phase1-seed11')
            print('CSV export complete; see manifest.json for checksums.')
            return 0
        tables, grouped, metadata = load(args.data)
        identifiers = args.cases or ['11-00', '11-04', '11-20', '11-40', '11-47']
        if any(identifier not in grouped for identifier in identifiers):
            raise ValueError('unknown case id; select --case from the dataset')
        output = Path(args.output)
        output.mkdir(parents=True, exist_ok=True)
        (output / 'dataset.json').write_text(json.dumps(metadata, indent=2) + '\n')
        for identifier in identifiers:
            result = campaign.run(grouped[identifier])
            (output / (identifier + '.json')).write_text(json.dumps(result, indent=2) + '\n')
            text = campaign.readable(result)
            (output / (identifier + '.txt')).write_text(text + '\n')
            print(text + '\n')
        return 0
    except (ValueError, OSError, KeyError) as error:
        print('LIFELINE input error: ' + str(error), file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
