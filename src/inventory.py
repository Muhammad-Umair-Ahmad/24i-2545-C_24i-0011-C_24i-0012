"""Module A: exact 0/1 cargo selection and an exact-ratio greedy baseline."""

from src.common import count, merge_sort


def validate(crates, capacity):
    if type(capacity) is not int or capacity < 0:
        raise ValueError('capacity must be a nonnegative integer')
    seen = set()
    for crate in crates:
        if any(type(crate.get(key)) is not int for key in ('crate_id', 'weight', 'value')):
            raise ValueError('crate id, weight and value must be integers')
        if crate['weight'] <= 0 or crate['value'] < 0 or crate['crate_id'] in seen:
            raise ValueError('invalid weight, value or duplicate crate id')
        seen.add(crate['crate_id'])


def result(crates):
    return {'ids': sorted(c['crate_id'] for c in crates),
            'weight': sum(c['weight'] for c in crates),
            'value': sum(c['value'] for c in crates)}


def exact(crates, capacity, stats=None):
    """O(nW) time; O(nW) decision bits in bytes plus O(W) value storage.

    Process ids descending and include on equal value, preferring a smaller id at
    the first differing membership bit. Zero-value crates are consistently skipped.
    """
    validate(crates, capacity)
    ordered = merge_sort(crates, lambda a, b: a['crate_id'] >= b['crate_id'], stats)
    capacity = min(capacity, sum(c['weight'] for c in crates))
    best = [0] * (capacity + 1)
    decisions = []
    for crate in ordered:
        take = bytearray(capacity + 1)
        weight, value = crate['weight'], crate['value']
        count(stats, 'items')
        for limit in range(capacity, weight - 1, -1):
            candidate = best[limit - weight] + value
            count(stats, 'cells')
            if value > 0 and candidate >= best[limit]:
                best[limit] = candidate
                take[limit] = 1
        decisions.append(take)
    selected = []
    limit = capacity
    for index in range(len(ordered) - 1, -1, -1):
        if decisions[index][limit]:
            selected.append(ordered[index])
            limit -= ordered[index]['weight']
    return result(selected)


def greedy(crates, capacity, stats=None):
    """O(n log n), exact cross-multiplied ratio comparisons, then id."""
    validate(crates, capacity)

    def before(first, second):
        left = first['value'] * second['weight']
        right = second['value'] * first['weight']
        return left > right or (left == right and first['crate_id'] <= second['crate_id'])

    ordered = merge_sort(crates, before, stats)
    selected = []
    for crate in ordered:
        count(stats, 'items')
        if crate['weight'] <= capacity and crate['value'] > 0:
            selected.append(crate)
            capacity -= crate['weight']
    return result(selected)
