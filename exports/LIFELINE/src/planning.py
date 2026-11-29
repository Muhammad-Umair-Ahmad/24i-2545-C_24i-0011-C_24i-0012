"""Module G: matrix-chain order and whole-drum cutting, with fast baselines.

All optimization recurrences and reconstruction are implemented here. No solver
from the generator, validator or an optimization library is used.
"""

from src.common import count


def validate_dimensions(dimensions, stats=None):
    if len(dimensions) < 2:
        raise ValueError('a matrix chain needs at least two dimensions')
    for dimension in dimensions:
        count(stats, 'pre_dimensions')
        if type(dimension) is not int or dimension <= 0:
            raise ValueError('matrix dimensions must be positive integers')


def parenthesize(tree):
    """Render a multiplication tree in linear output work, without recursion."""
    parts = []
    pending = [tree]
    while pending:
        node = pending.pop()
        if isinstance(node, str):
            parts.append(node)
        elif type(node) is int:
            parts.append('A' + str(node))
        else:
            pending.extend([')', node[1], ' x ', node[0], '('])
    return ''.join(parts)


def matrix_chain(dimensions, stats=None, baseline=False):
    """Minimize scalar multiplications; baseline evaluates a left-to-right fold.

    Primary: O(n^3) time, O(n^2) storage for n matrices. Equal optimal costs
    choose the lowest split index. Baseline: O(n) time and output storage.
    """
    validate_dimensions(dimensions, stats)
    n = len(dimensions) - 1
    if baseline:
        total = 0
        tree = 1
        for index in range(1, n):
            total += dimensions[0] * dimensions[index] * dimensions[index + 1]
            tree = [tree, index + 1]
            count(stats, 'cost_evaluations')
    else:
        costs = [[0] * n for _ in range(n)]
        splits = [[0] * n for _ in range(n)]
        for length in range(2, n + 1):
            for start in range(n - length + 1):
                finish = start + length - 1
                best = None
                for split in range(start, finish):
                    candidate = (costs[start][split] + costs[split + 1][finish]
                                 + dimensions[start] * dimensions[split + 1] * dimensions[finish + 1])
                    count(stats, 'split_evaluations')
                    if best is None or candidate < best:
                        best = candidate
                        splits[start][finish] = split
                costs[start][finish] = best
                count(stats, 'cells')
        # An explicit post-order stack also supports long, highly unbalanced trees.
        trees = {}
        pending = [(0, n - 1, False)]
        while pending:
            start, finish, visited = pending.pop()
            if start == finish:
                trees[start, finish] = start + 1
            elif visited:
                split = splits[start][finish]
                trees[start, finish] = [trees.pop((start, split)), trees.pop((split + 1, finish))]
            else:
                split = splits[start][finish]
                pending.extend([(start, finish, True), (split + 1, finish, False), (start, split, False)])
        total = costs[0][n - 1]
        tree = trees[0, n - 1]
    return {'cost': total, 'tree': tree, 'parenthesization': parenthesize(tree),
            'matrices': n, 'shape': [dimensions[0], dimensions[-1]]}


def validate_prices(prices, stats=None):
    """Build an indexed price table; rows must cover lengths 1..L exactly."""
    values = [None] * (len(prices) + 1)
    values[0] = 0
    for row in prices:
        count(stats, 'pre_items')
        length, price = row.get('length'), row.get('price')
        if type(length) is not int or type(price) is not int:
            raise ValueError('drum lengths and prices must be integers')
        if not 1 <= length <= len(prices) or values[length] is not None:
            raise ValueError('drum prices must cover lengths 1..L without duplicates')
        values[length] = price
    return values


def cut_drum(prices, stats=None, baseline=False):
    """Maximize the price of pieces that use the entire drum, of length L.

    The exact recurrence costs O(L^2) time and O(L) memory. The O(L) baseline
    repeatedly takes the best exact price/length ratio among fitting pieces;
    prefix best-ratio choices are precomputed. Ratio ties prefer shorter pieces.
    Negative prices are supported: the whole length must still be consumed.
    """
    values = validate_prices(prices, stats)
    length = len(prices)
    first = [0] * (length + 1)
    if baseline:
        best_piece = 0
        for limit in range(1, length + 1):
            count(stats, 'pre_comparisons')
            if best_piece == 0 or values[limit] * best_piece > values[best_piece] * limit:
                best_piece = limit
            first[limit] = best_piece
            count(stats, 'pre_entries')
    else:
        best = [0] + [None] * length
        for limit in range(1, length + 1):
            for piece in range(1, limit + 1):
                candidate = values[piece] + best[limit - piece]
                count(stats, 'cut_evaluations')
                if best[limit] is None or candidate > best[limit]:
                    best[limit] = candidate
                    first[limit] = piece
            count(stats, 'cells')
    pieces = []
    remaining = length
    while remaining:
        piece = first[remaining]
        if not 0 < piece <= remaining:
            raise ValueError('no feasible whole-drum decomposition')
        pieces.append(piece)
        remaining -= piece
        count(stats, 'pieces')
    return {'length': length, 'pieces': pieces, 'value': sum(values[piece] for piece in pieces)}


def analyze(data, baseline=False):
    rows = data['pipeline_dims']
    by_index = {}
    for row in rows:
        index = row.get('idx')
        if type(index) is not int or index < 0 or index in by_index:
            raise ValueError('invalid or duplicate pipeline dimension index')
        by_index[index] = row.get('dim')
    if set(by_index) != set(range(len(rows))):
        raise ValueError('pipeline dimension indices must be 0..n')
    dimensions = [by_index[index] for index in range(len(rows))]
    return {'chain': matrix_chain(dimensions, baseline=baseline),
            'drum': cut_drum(data['drum_prices'], baseline=baseline)}
