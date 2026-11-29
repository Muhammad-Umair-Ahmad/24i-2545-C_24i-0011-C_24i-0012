"""Phase 2 validation and independent feasibility checks at module boundaries."""

from src import inventory, routes, scheduling, planning


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_case(data):
    case = data['cases'][0]
    inventory.validate(data['crates'], case['capacity'])
    for target in ('target_0', 'target_1', 'target_2'):
        require(case[target] in {r['loc_id'] for r in data['locations']}, 'unknown target')
    blocked = [row['road_no'] for row in data['waves']]
    require(len(blocked) == len(set(blocked)), 'duplicate closure')
    routes.prepare(data['locations'], data['roads'], blocked, 0)
    scheduling.prepare(data['windows'])
    dimension_rows = data['pipeline_dims']
    indices = [row['idx'] for row in dimension_rows]
    require(sorted(indices) == list(range(len(indices))), 'invalid pipeline dimension indices')
    planning.validate_dimensions([row['dim'] for row in dimension_rows])
    planning.validate_prices(data['drum_prices'])
    require(len(data['radio_reports']) == 1, 'one paired radio report required')
    require(bool(data['radio_log']), 'radio log required')
    for name, key in (('radio_log', 'part'), ('radio_patterns', 'pattern_no')):
        keys = [r[key] for r in data[name]]
        require(len(keys) == len(set(keys)), 'duplicate radio row')
    require(all(row['pattern'] for row in data['radio_patterns']), 'empty radio pattern')


def check_load(crates, capacity, answer):
    by_id = {c['crate_id']: c for c in crates}
    ids = answer['ids']
    require(len(set(ids)) == len(ids) and set(ids) <= by_id.keys(), 'invalid selected crates')
    weight = sum(by_id[i]['weight'] for i in ids)
    value = sum(by_id[i]['value'] for i in ids)
    require(weight <= capacity and weight == answer['weight'] and value == answer['value'], 'load invariant')


def check_windows(windows, answer):
    by_id = {w['window_id']: w for w in windows}
    ids = answer['ids']
    require(len(set(ids)) == len(ids) and set(ids) <= by_id.keys(), 'invalid window ids')
    ordered = sorted((by_id[i] for i in ids), key=lambda w: (w['start'], w['window_id']))
    require(all(a['finish'] <= b['start'] for a, b in zip(ordered, ordered[1:])), 'overlapping windows')
    require(answer['count'] == len(ids) and answer['value'] == sum(w['value'] for w in ordered), 'window totals')


def check_route(locations, roads, blocked, target, answer):
    penalties = {r['loc_id']: r['penalty'] for r in locations}
    available = {}
    adjacency = {node: set() for node in penalties}
    for road in roads:
        if road['road_no'] not in blocked:
            for u, v in ((road['u'], road['v']), (road['v'], road['u'])):
                available[u, v] = min(available.get((u, v), float('inf')), road['minutes'] + penalties[v])
                adjacency[u].add(v)
    reached, stack = {0}, [0]
    while stack:
        for neighbor in adjacency[stack.pop()]:
            if neighbor not in reached:
                reached.add(neighbor)
                stack.append(neighbor)
    require(set(answer['reachable']) == reached, 'wrong reachable set')
    for path_key, cost_key in (('path', 'cost'), ('fewest_path', 'fewest_cost')):
        path = answer[path_key]
        if not path:
            require(target not in reached and answer[cost_key] is None, 'false unreachable destination')
            continue
        require(path[0] == 0 and path[-1] == target, 'wrong route endpoints')
        require(all((u, v) in available for u, v in zip(path, path[1:])), 'blocked or missing route edge')
        require(sum(available[u, v] for u, v in zip(path, path[1:])) == answer[cost_key], 'wrong route cost')



def check_chain(dimensions, answer):
    """Independently evaluate a returned tree, including shape and leaf order."""
    n = len(dimensions) - 1
    leaves = []
    pending = [(answer['tree'], False)]
    evaluated = []
    tokens = []
    # Evaluation is post-order; use a separate output stack to check the notation.
    while pending:
        node, visited = pending.pop()
        if type(node) is int:
            require(1 <= node <= n, 'unknown matrix in multiplication tree')
            leaves.append(node)
            evaluated.append((dimensions[node - 1], dimensions[node], 0))
        else:
            require(isinstance(node, (list, tuple)) and len(node) == 2, 'invalid multiplication tree')
            if visited:
                right_rows, right_cols, right_cost = evaluated.pop()
                left_rows, left_cols, left_cost = evaluated.pop()
                require(left_cols == right_rows, 'incompatible matrix multiplication')
                evaluated.append((left_rows, right_cols, left_cost + right_cost + left_rows * left_cols * right_cols))
            else:
                pending.extend([(node, True), (node[1], False), (node[0], False)])
    require(leaves == list(range(1, n + 1)), 'matrix order changed or a matrix repeated')
    require(len(evaluated) == 1, 'incomplete multiplication tree')
    rows, cols, cost = evaluated[0]
    require(answer['cost'] == cost and answer['shape'] == [rows, cols] and answer['matrices'] == n,
            'wrong matrix cost, count or shape')
    pending = [answer['tree']]
    while pending:
        node = pending.pop()
        if isinstance(node, str):
            tokens.append(node)
        elif type(node) is int:
            tokens.append('A' + str(node))
        else:
            pending.extend([')', node[1], ' x ', node[0], '('])
    require(answer['parenthesization'] == ''.join(tokens), 'parenthesization disagrees with tree')


def check_cuts(prices, answer):
    values = {row['length']: row['price'] for row in prices}
    pieces = answer['pieces']
    require(all(type(piece) is int and piece in values for piece in pieces), 'unknown drum piece')
    require(sum(pieces) == len(prices) == answer['length'], 'cuts must consume the entire drum')
    require(sum(values[piece] for piece in pieces) == answer['value'], 'wrong cut value')
