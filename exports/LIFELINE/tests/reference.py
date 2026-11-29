"""Small, slow references kept outside the production implementation."""

from itertools import combinations


def cargo(crates, capacity):
    best = 0
    for size in range(len(crates) + 1):
        for subset in combinations(crates, size):
            if sum(c['weight'] for c in subset) <= capacity:
                best = max(best, sum(c['value'] for c in subset))
    return best


def windows(rows):
    best_value = best_count = 0
    for size in range(len(rows) + 1):
        for subset in combinations(rows, size):
            ordered = sorted(subset, key=lambda w: w['start'])
            if all(a['finish'] <= b['start'] for a, b in zip(ordered, ordered[1:])):
                best_count = max(best_count, size)
                best_value = max(best_value, sum(w['value'] for w in subset))
    return best_count, best_value


def shortest(locations, roads, target, blocked=()):
    costs = {r['loc_id']: float('inf') for r in locations}
    penalties = {r['loc_id']: r['penalty'] for r in locations}
    costs[0] = 0
    for iteration in range(len(locations) - 1):
        changed = False
        for road in roads:
            if road['road_no'] in blocked:
                continue
            for u, v in ((road['u'], road['v']), (road['v'], road['u'])):
                new = costs[u] + road['minutes'] + penalties[v]
                if new < costs[v]:
                    costs[v] = new
                    changed = True
        if not changed:
            break
    return None if costs[target] == float('inf') else costs[target]


def prefix_optimum(weights):
    """Exhaust all pair-merging orders for tiny alphabets."""
    if len(weights) < 2:
        return 0
    best = float('inf')
    for i in range(len(weights)):
        for j in range(i + 1, len(weights)):
            combined = weights[i] + weights[j]
            remaining = [w for k, w in enumerate(weights) if k not in (i, j)]
            best = min(best, combined + prefix_optimum(remaining + [combined]))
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
