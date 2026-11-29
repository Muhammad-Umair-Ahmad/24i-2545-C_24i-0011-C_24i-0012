"""Read the existing XLSX or versioned CSV-per-sheet master without reordering cases."""

import csv
import hashlib
import json
from pathlib import Path

from generator.schema import SCHEMA
from validator.rules import TEXT_COLUMNS
from validator.workbook import load_workbook_rows
from src.validation import require, validate_case


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def load(path):
    path = Path(path)
    if path.is_dir():
        metadata = json.loads((path / 'manifest.json').read_text())
        require(bool(metadata.get('version')), 'dataset version required')
        tables = {}
        for name, columns in SCHEMA.items():
            file = path / (name + '.csv')
            require(metadata.get('sha256', {}).get(file.name) == sha256(file), 'checksum mismatch: ' + file.name)
            with file.open(newline='', encoding='utf-8') as stream:
                reader = csv.DictReader(stream)
                require(reader.fieldnames == columns, 'wrong CSV headings: ' + name)
                rows = []
                for record in reader:
                    require(set(record) == set(columns) and all(record[c] not in (None, '') for c in columns), 'malformed CSV row')
                    converted = {}
                    for column in columns:
                        value = record[column]
                        if column in TEXT_COLUMNS:
                            require(value.isascii(), 'non-ASCII text')
                            converted[column] = value
                        else:
                            require(value.lstrip('-').isdigit(), 'noninteger CSV field')
                            converted[column] = int(value)
                    rows.append(converted)
                tables[name] = rows
    else:
        tables = load_workbook_rows(path)
        metadata = {'version': 'local-phase1-seed11', 'source': path.name,
                    'sha256': {path.name: sha256(path)}, 'official_master': False}
    identifiers = [r['case_id'] for r in tables['cases']]
    require(bool(identifiers) and len(identifiers) == len(set(identifiers)), 'duplicate or empty cases')
    grouped = {identifier: {name: [] for name in SCHEMA} for identifier in identifiers}
    for name, rows in tables.items():
        for row in rows:
            require(row['case_id'] in grouped, 'unknown case reference in ' + name)
            grouped[row['case_id']][name].append(row)
    for data in grouped.values():
        validate_case(data)
    return tables, grouped, metadata


def sample(tables, tier, number, seed=11):
    """Section 4.3 positions are interpreted as zero-based within each tier."""
    cases = [c['case_id'] for c in tables['cases'] if c['tier'] == tier]
    return cases[seed % 7::7][:number]


def export_master(source, destination, version):
    tables, grouped, source_metadata = load(source)
    destination = Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    manifest = {'version': version, 'official_master': False,
                'note': 'Local export of supplied workbook, not a released merged master.', 'sha256': {}}
    for name, columns in SCHEMA.items():
        file = destination / (name + '.csv')
        with file.open('w', newline='', encoding='utf-8') as stream:
            writer = csv.DictWriter(stream, fieldnames=columns)
            writer.writeheader()
            writer.writerows(tables[name])
        manifest['sha256'][file.name] = sha256(file)
    (destination / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
