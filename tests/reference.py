"""Small, slow references kept outside the production implementation."""

from itertools import combinations


def cargo(crates, capacity):
    best = 0
    for size in range(len(crates) + 1):
        for subset in combinations(crates, size):
            if sum(c['weight'] for c in subset) <= capacity:
                best = max(best, sum(c['value'] for c in subset))
    return best


def chain_cost(dimensions):
    """Enumerate all parenthesizations of a tiny matrix chain, without caching."""
    def solve(start, finish):
        if start == finish:
            return 0
        return min(solve(start, split) + solve(split + 1, finish)
                   + dimensions[start] * dimensions[split + 1] * dimensions[finish + 1]
                   for split in range(start, finish))
    return solve(0, len(dimensions) - 2)


def drum_value(prices):
    """Enumerate all ordered compositions of a tiny whole drum."""
    values = {row['length']: row['price'] for row in prices}
    def solve(length):
        if length == 0:
            return 0
        return max(values[piece] + solve(length - piece) for piece in range(1, length + 1))
    return solve(len(prices))
