"""Shared counters, stable merge sort and a binary minimum heap.

Core ordering and queue operations are implemented here, not delegated to libraries.
"""


def count(stats, name, amount=1):
    if stats is not None:
        stats[name] = stats.get(name, 0) + amount


def merge_sort(rows, before, stats=None):
    """Return a new stable ordering; before(a, b) includes equality."""
    if len(rows) < 2:
        return list(rows)
    middle = len(rows) // 2
    left = merge_sort(rows[:middle], before, stats)
    right = merge_sort(rows[middle:], before, stats)
    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        count(stats, 'pre_comparisons')
        if before(left[i], right[j]):
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
        count(stats, 'pre_moves')
    merged.extend(left[i:])
    merged.extend(right[j:])
    count(stats, 'pre_moves', len(left) - i + len(right) - j)
    return merged


class MinHeap:
    """Tuple keys give deterministic ties; payloads follow a unique key."""

    def __init__(self, stats=None):
        self.items = []
        self.stats = stats

    def __bool__(self):
        return bool(self.items)

    def less(self, first, second):
        count(self.stats, 'comparisons')
        return first < second

    def push(self, item):
        count(self.stats, 'queue_ops')
        self.items.append(item)
        count(self.stats, 'moves')
        index = len(self.items) - 1
        while index:
            parent = (index - 1) // 2
            if not self.less(self.items[index], self.items[parent]):
                break
            self.items[index], self.items[parent] = self.items[parent], self.items[index]
            count(self.stats, 'moves', 2)
            index = parent

    def pop(self):
        if not self.items:
            raise IndexError('empty heap')
        count(self.stats, 'queue_ops')
        root = self.items[0]
        last = self.items.pop()
        if self.items:
            self.items[0] = last
            count(self.stats, 'moves')
            index = 0
            while 2 * index + 1 < len(self.items):
                child = 2 * index + 1
                if child + 1 < len(self.items) and self.less(self.items[child + 1], self.items[child]):
                    child += 1
                if not self.less(self.items[child], self.items[index]):
                    break
                self.items[index], self.items[child] = self.items[child], self.items[index]
                count(self.stats, 'moves', 2)
                index = child
        return root
