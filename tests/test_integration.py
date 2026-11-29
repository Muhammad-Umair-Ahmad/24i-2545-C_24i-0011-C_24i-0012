"""Test the supplied workbook, tier-S claims, all four traps and calendar state."""

import csv
import json
from pathlib import Path
import tempfile
import unittest

from src import campaign, inventory, scheduling, routes, radio, planning
from src.loader import load, export_master, sample
from src.validation import validate_case


class WorkbookTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tables, cls.grouped, cls.metadata = load('data/iteration1/cases.xlsx')

    def test_all_small_claims(self):
        for claim in self.tables['claims']:
            data = self.grouped[claim['case_id']]
            with self.subTest(case=claim['case_id']):
                self.assertEqual(inventory.exact(data['crates'], data['cases'][0]['capacity'])['value'], claim['cargo_opt'])
                self.assertEqual(scheduling.weighted(data['windows'])['value'], claim['window_value_opt'])
                self.assertEqual(scheduling.greedy(data['windows'])['count'], claim['window_count_opt'])
                self.assertEqual(planning.cut_drum(data['drum_prices'])['value'], claim['drum_opt'])
                dimensions = [row['dim'] for row in data['pipeline_dims']]
                from tests.reference import chain_cost
                self.assertEqual(planning.matrix_chain(dimensions)['cost'], chain_cost(dimensions))

    def test_calendar_and_integration(self):
        data = self.grouped['11-00']
        days = [campaign.world(data, day) for day in range(1, 8)]
        for road, base in zip(days[1]['roads'], data['roads']):
            self.assertEqual(road['minutes'], (3 * base['minutes'] + 1) // 2)
        for day, cat, multiplier in [(2, 3, 2), (3, 0, 2), (5, 2, 3)]:
            for changed, base in zip(days[day - 1]['crates'], data['crates']):
                self.assertEqual(changed['value'], base['value'] * (multiplier if base['cat'] == cat else 1))
        self.assertEqual(days[2]['roads'], data['roads'])
        for changed, base in zip(days[3]['locations'], data['locations']):
            self.assertEqual(changed['penalty'], base['penalty'] * (2 if base['penalty'] >= 2 else 1))
        self.assertEqual(days[1]['unselected_events'][0]['priority'], 9)
        self.assertEqual(days[4]['unselected_events'][0]['priority'], 10)
        self.assertEqual(days[5]['blocked'], days[6]['blocked'])
        for snapshot in days:
            self.assertTrue(all((w['window_id'] + snapshot['day']) % 5 != 0 for w in snapshot['windows']))
            primary = campaign.decide(snapshot)
            self.assertTrue(all(primary['checks'].values()))
        self.assertEqual(campaign.decide(days[6])['load']['value'], 0)
        answer = campaign.run(data)
        self.assertEqual(len(answer['days']), 7)
        self.assertEqual(answer['selected_modules'], ['A', 'B', 'C', 'E', 'G'])
        self.assertTrue(all('alarms' not in day['primary'] for day in answer['days']))
        self.assertTrue(all(day['difference']['matrix_cost_saved'] >= 0 for day in answer['days']))
        self.assertTrue(all(day['difference']['drum_value_gain'] >= 0 for day in answer['days']))
        self.assertTrue(all(all(day['radio_checks'].values()) for day in answer['days']))

    def test_corridor_skip(self):
        answer = campaign.decide(campaign.world(self.grouped['11-04'], 6))
        self.assertFalse(answer['trip'])
        self.assertEqual(answer['load']['ids'], [])

    def test_traps(self):
        data = self.grouped['11-46']
        self.assertEqual(inventory.greedy(data['crates'], 20)['ids'], [1, 2])
        data = self.grouped['11-47']
        self.assertGreater(inventory.exact(data['crates'], 20)['value'], inventory.greedy(data['crates'], 20)['value'])
        data = self.grouped['11-48']
        answer = routes.plan(data['locations'], data['roads'], 1)
        self.assertLess(answer['cost'], answer['fewest_cost'])
        data = self.grouped['11-49']
        text = ''.join(r['text'] for r in data['radio_log'])
        for pattern in data['radio_patterns']:
            self.assertEqual(len(radio.kmp(text, pattern['pattern'])), pattern['count'])

    def test_csv_roundtrip_and_faults(self):
        with tempfile.TemporaryDirectory() as directory:
            export_master('data/iteration1/cases.xlsx', directory, 'test-local-v1')
            tables, grouped, metadata = load(directory)
            self.assertEqual(tables, self.tables)
            file = Path(directory) / 'crates.csv'
            file.write_text(file.read_text() + 'bad\n')
            with self.assertRaisesRegex(ValueError, 'checksum mismatch'):
                load(directory)
        self.assertEqual(sample(self.tables, 'S', 3), ['11-04', '11-11', '11-18'])

    def test_invalid_case(self):
        import copy
        for mutation in ('weight', 'endpoint', 'target', 'closure', 'dimension', 'price'):
            data = copy.deepcopy(self.grouped['11-00'])
            if mutation == 'weight':
                data['crates'][0]['weight'] = 0
            elif mutation == 'endpoint':
                data['roads'][0]['v'] = 99999
            elif mutation == 'target':
                data['cases'][0]['target_0'] = 99999
            elif mutation == 'closure':
                data['waves'].append(dict(data['waves'][0]))
            elif mutation == 'dimension':
                data['pipeline_dims'][0]['dim'] = 0
            else:
                data['drum_prices'][0]['length'] = 0
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                validate_case(data)
        data = copy.deepcopy(self.grouped['11-00'])
        data['radio_patterns'][0]['count'] += 1
        with self.assertRaisesRegex(ValueError, 'saved pattern count'):
            radio.analyze(data)
