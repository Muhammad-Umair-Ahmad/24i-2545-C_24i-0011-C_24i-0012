"""Focused examples, boundary contracts and randomized exact comparisons."""

import random
import unittest
from src import inventory
from src.validation import check_load
from tests import reference


def crate(identifier, weight, value):
    return {'crate_id': identifier, 'weight': weight, 'value': value}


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


if __name__ == '__main__':
    unittest.main()
