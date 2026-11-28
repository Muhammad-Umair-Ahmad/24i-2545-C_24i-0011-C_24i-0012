"""Small, slow references kept outside the production implementation."""

from itertools import combinations


def cargo(crates, capacity):
    best = 0
    for size in range(len(crates) + 1):
        for subset in combinations(crates, size):
            if sum(c['weight'] for c in subset) <= capacity:
                best = max(best, sum(c['value'] for c in subset))
    return best
