"""Module C: compatible interval selection, touching intervals allowed."""

from src.common import count, merge_sort


def prepare(windows, stats=None):
    seen = set()
    for window in windows:
        if any(type(window.get(k)) is not int for k in ('window_id', 'start', 'finish', 'value')):
            raise ValueError('window fields must be integers')
        if window['start'] < 0 or window['finish'] <= window['start'] or window['value'] < 0:
            raise ValueError('invalid window')
        if window['window_id'] in seen:
            raise ValueError('duplicate window')
        seen.add(window['window_id'])
    return merge_sort(windows, lambda a, b: (a['finish'], a['window_id']) <=
                      (b['finish'], b['window_id']), stats)


def result(selected):
    return {'ids': [w['window_id'] for w in selected], 'count': len(selected),
            'value': sum(w['value'] for w in selected)}


def greedy(windows, stats=None):
    """Earliest finish maximizes COUNT; baseline only for the VALUE objective."""
    ordered = prepare(windows, stats)
    selected = []
    finish = 0
    for window in ordered:
        count(stats, 'items')
        if window['start'] >= finish:
            selected.append(window)
            finish = window['finish']
    return result(selected)


def weighted(windows, stats=None):
    """O(n log n) weighted scheduling with predecessor binary searches."""
    ordered = prepare(windows, stats)
    best = [0]
    predecessors = []
    chosen = []
    for index, window in enumerate(ordered):
        low, high = 0, index
        while low < high:
            middle = (low + high) // 2
            count(stats, 'pre_search_comparisons')
            if ordered[middle]['finish'] <= window['start']:
                low = middle + 1
            else:
                high = middle
        predecessors.append(low)
        candidate = window['value'] + best[low]
        take = candidate > best[-1]
        chosen.append(take)
        best.append(candidate if take else best[-1])
        count(stats, 'cells')
    selected = []
    index = len(ordered)
    while index:
        if chosen[index - 1]:
            selected.append(ordered[index - 1])
            index = predecessors[index - 1]
        else:
            index -= 1
    return result(list(reversed(selected)))
