"""Focused examples, boundary contracts and randomized exact comparisons."""

import random
import unittest
from src import inventory, routes, scheduling, radio, planning
from src.common import MinHeap, merge_sort
from src.validation import check_load, check_route, check_windows, check_chain, check_cuts
from tests import reference


def crate(identifier, weight, value):
    return {'crate_id': identifier, 'weight': weight, 'value': value}


def window(identifier, start, finish, value):
    return {'window_id': identifier, 'start': start, 'finish': finish, 'value': value}


class InventoryTests(unittest.TestCase):
    def test_trap(self):
        rows = [crate(1, 1, 11), crate(2, 10, 100), crate(3, 10, 100)]
        answer = inventory.exact(rows, 20)
        self.assertEqual(answer['value'], 200)
        self.assertEqual(inventory.greedy(rows, 20)['value'], 111)
        check_load(rows, 20, answer)

    def test_zero_weight_rejected(self):
        for solver in (inventory.exact, inventory.greedy):
            with self.assertRaises(ValueError):
                solver([crate(1, 0, 10)], 20)

    def test_boundaries(self):
        self.assertEqual(inventory.exact([], 0)['ids'], [])
        self.assertEqual(inventory.exact([crate(1, 5, 10)], 4)['value'], 0)
        self.assertEqual(inventory.exact([crate(1, 5, 10)], 5)['ids'], [1])
        with self.assertRaises(ValueError):
            inventory.exact([], -1)
        with self.assertRaises(ValueError):
            inventory.greedy([crate(1, 2, 3), crate(1, 1, 2)], 3)

    def test_ties_and_large_exact_ratios(self):
        self.assertEqual(inventory.exact([crate(2, 1, 2), crate(1, 1, 2)], 1)['ids'], [1])
        rows = [crate(2, 10**18, 10**18), crate(1, 10**18, 10**18 + 1)]
        self.assertEqual(inventory.greedy(rows, 10**18)['ids'], [1])

    def test_random_reference(self):
        rng = random.Random(11)
        for trial in range(30):
            rows = [crate(i, rng.randint(1, 8), rng.randint(0, 30)) for i in range(8)]
            answer = inventory.exact(rows, 14)
            self.assertEqual(answer['value'], reference.cargo(rows, 14))
            check_load(rows, 14, answer)


class ScheduleTests(unittest.TestCase):
    def test_touching(self):
        rows = [window(1, 0, 10, 4), window(2, 10, 20, 5)]
        self.assertEqual(scheduling.greedy(rows)['count'], 2)
        self.assertEqual(scheduling.weighted(rows)['value'], 9)

    def test_objectives(self):
        rows = [window(1, 0, 1, 1), window(2, 1, 2, 1), window(3, 0, 3, 50)]
        self.assertEqual(scheduling.greedy(rows)['value'], 2)
        self.assertEqual(scheduling.weighted(rows)['value'], 50)

    def test_empty_and_invalid(self):
        self.assertEqual(scheduling.weighted([])['count'], 0)
        with self.assertRaises(ValueError):
            scheduling.weighted([window(1, 2, 2, 10)])

    def test_random_reference(self):
        rng = random.Random(12)
        for trial in range(25):
            rows = []
            for i in range(8):
                start = rng.randrange(20)
                rows.append(window(i, start, start + rng.randint(1, 10), rng.randint(1, 30)))
            count, value = reference.windows(rows)
            self.assertEqual(scheduling.greedy(rows)['count'], count)
            answer = scheduling.weighted(rows)
            self.assertEqual(answer['value'], value)
            check_windows(rows, answer)


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.locations = [{'loc_id': i, 'penalty': p} for i, p in enumerate([0, 6, 0, 0])]
        self.roads = [{'road_no': i, 'u': u, 'v': v, 'minutes': m} for i, (u, v, m) in
                      enumerate([(0, 1, 1), (0, 2, 2), (2, 1, 1), (1, 3, 1), (2, 3, 2)])]

    def test_destination_penalty_and_reference(self):
        answer = routes.plan(self.locations, self.roads, 3)
        self.assertEqual(answer['cost'], 4)
        self.assertEqual(answer['fewest_path'], [0, 1, 3])
        self.assertEqual(answer['fewest_cost'], 8)
        for blocked in ([], [1], [0, 1]):
            answer = routes.plan(self.locations, self.roads, 3, blocked)
            self.assertEqual(answer['cost'], reference.shortest(self.locations, self.roads, 3, blocked))
            check_route(self.locations, self.roads, blocked, 3, answer)

    def test_unreachable_and_source(self):
        self.assertIsNone(routes.plan(self.locations, self.roads, 3, [0, 1])['cost'])
        self.assertEqual(routes.plan(self.locations, self.roads, 0)['path'], [0])

    def test_invalid(self):
        with self.assertRaises(ValueError):
            routes.plan(self.locations, self.roads, 99)
        with self.assertRaises(ValueError):
            routes.plan(self.locations, self.roads, 3, [99])
        bad = [dict(r) for r in self.roads]
        bad[0]['minutes'] = -1
        with self.assertRaises(ValueError):
            routes.plan(self.locations, bad, 3)


class RadioTests(unittest.TestCase):
    def test_overlap_nearmiss_and_empty(self):
        self.assertEqual(radio.kmp('AAAAA', 'AAA'), [0, 1, 2])
        self.assertEqual(radio.kmp('A' * 1000, 'A' * 39 + 'B'), [])
        self.assertEqual(radio.kmp('', 'A'), [])
        with self.assertRaises(ValueError):
            radio.kmp('A', '')

    def test_random_search(self):
        rng = random.Random(13)
        for trial in range(100):
            text = ''.join(rng.choice('ABC') for i in range(50))
            pattern = ''.join(rng.choice('ABC') for i in range(rng.randint(1, 8)))
            self.assertEqual(radio.kmp(text, pattern), radio.naive(text, pattern))

    def test_edit_script(self):
        for a, b, expected in [('', '', 0), ('', 'AB', 2), ('ABC', '', 3),
                               ('kitten', 'sitting', 3), ('AB', 'BA', 2)]:
            for solver in (radio.edit, radio.edit_baseline):
                result = solver(a, b)
                self.assertEqual(result['distance'], expected)
                self.assertEqual(radio.apply_script(a, result['script']), b)
                self.assertEqual(sum(op != 'keep' for op, symbol in result['script']), expected)

    def test_huffman_optimality_and_prefix(self):
        for text in ['', 'AAAA', 'AABBC', 'ABBCCCDDDD', 'ABCDEF']:
            for baseline in (False, True):
                answer = radio.huffman(text, baseline=baseline)
                self.assertEqual(radio.decode(answer), text)
                codes = list(answer['codes'].values())
                self.assertTrue(all(not b.startswith(a) for i, a in enumerate(codes)
                                    for j, b in enumerate(codes) if i != j))
                self.assertEqual(answer['bits'], reference.prefix_optimum([text.count(c) for c in set(text)]))


class SharedTests(unittest.TestCase):
    def test_heap_and_sort(self):
        heap = MinHeap()
        for number in [3, 1, 1, 5, 0]:
            heap.push(number)
        self.assertEqual([heap.pop() for i in range(5)], [0, 1, 1, 3, 5])
        with self.assertRaises(IndexError):
            heap.pop()
        self.assertEqual(merge_sort([3, 2, 1], lambda a, b: a <= b), [1, 2, 3])


class PlanningTests(unittest.TestCase):
    def test_matrix_known_optimum(self):
        dimensions = [100, 5, 50, 2]
        answer = planning.matrix_chain(dimensions)
        self.assertEqual(answer['cost'], 1500)
        self.assertEqual(answer['parenthesization'], '(A1 x (A2 x A3))')
        self.assertEqual(planning.matrix_chain(dimensions, baseline=True)['cost'], 35000)
        check_chain(dimensions, answer)
        self.assertEqual(planning.matrix_chain([30, 35, 15, 5, 10, 20, 25])['cost'], 15125)

    def test_matrix_boundary_ties_and_invalid(self):
        answer = planning.matrix_chain([3, 7])
        self.assertEqual((answer['cost'], answer['tree']), (0, 1))
        check_chain([3, 7], answer)
        self.assertEqual(planning.matrix_chain([2, 2, 2, 2])['tree'], [1, [2, 3]])
        for dimensions in ([], [3], [3, 0, 4], [3, -1], [3, 2.5], [True, 2]):
            with self.subTest(dimensions=dimensions), self.assertRaises(ValueError):
                planning.matrix_chain(dimensions)

    def test_matrix_random_reference(self):
        rng = random.Random(17)
        for trial in range(30):
            dimensions = [rng.randint(1, 15) for i in range(7)]
            answer = planning.matrix_chain(dimensions)
            self.assertEqual(answer['cost'], reference.chain_cost(dimensions))
            check_chain(dimensions, answer)
            check_chain(dimensions, planning.matrix_chain(dimensions, baseline=True))

    def test_matrix_counter_and_tampered_output(self):
        stats = {}
        answer = planning.matrix_chain([3, 4, 5, 6], stats)
        self.assertEqual(stats['split_evaluations'], 4)
        answer['cost'] += 1
        with self.assertRaises(ValueError):
            check_chain([3, 4, 5, 6], answer)

    def test_cuts_known_optimum(self):
        prices = [{'length': i + 1, 'price': value} for i, value in enumerate([1, 5, 8, 9])]
        answer = planning.cut_drum(prices)
        self.assertEqual(answer, {'length': 4, 'pieces': [2, 2], 'value': 10})
        self.assertEqual(planning.cut_drum(prices, baseline=True)['value'], 9)
        check_cuts(prices, answer)

    def test_cuts_boundary_and_negative_prices(self):
        self.assertEqual(planning.cut_drum([]), {'length': 0, 'pieces': [], 'value': 0})
        for baseline in (False, True):
            answer = planning.cut_drum([{'length': 1, 'price': -3}], baseline=baseline)
            self.assertEqual(answer['pieces'], [1])
            self.assertEqual(answer['value'], -3)
        prices = [{'length': 1, 'price': 2}, {'length': 2, 'price': 4}]
        self.assertEqual(planning.cut_drum(prices)['pieces'], [1, 1])
        self.assertEqual(planning.cut_drum(prices, baseline=True)['pieces'], [1, 1])

    def test_cuts_invalid_and_tampered_output(self):
        for prices in ([{'length': 0, 'price': 5}], [{'length': 2, 'price': 5}],
                       [{'length': 1, 'price': 2}, {'length': 1, 'price': 3}],
                       [{'length': 1, 'price': 1.5}]):
            with self.subTest(prices=prices), self.assertRaises(ValueError):
                planning.cut_drum(prices)
        prices = [{'length': 1, 'price': 3}, {'length': 2, 'price': 4}]
        with self.assertRaises(ValueError):
            check_cuts(prices, {'length': 2, 'pieces': [1], 'value': 3})

    def test_cuts_random_reference(self):
        rng = random.Random(18)
        for trial in range(35):
            prices = [{'length': i + 1, 'price': rng.randint(-3, 30)} for i in range(7)]
            answer = planning.cut_drum(prices)
            self.assertEqual(answer['value'], reference.drum_value(prices))
            check_cuts(prices, answer)
            check_cuts(prices, planning.cut_drum(prices, baseline=True))


if __name__ == '__main__':
    unittest.main()
