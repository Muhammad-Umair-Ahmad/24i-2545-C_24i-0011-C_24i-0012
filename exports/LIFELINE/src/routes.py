"""Module B: directed destination penalties, Dijkstra and ascending-neighbor BFS."""

from src.common import MinHeap, count, merge_sort


def prepare(locations, roads, blocked, source, stats=None):
    penalties = {row['loc_id']: row['penalty'] for row in locations}
    if len(penalties) != len(locations) or source not in penalties:
        raise ValueError('duplicate location or unknown source')
    if any(type(p) is not int or p < 0 for p in penalties.values()):
        raise ValueError('penalties must be nonnegative integers')
    identifiers = set()
    adjacency = {node: [] for node in penalties}
    for road in roads:
        if road['road_no'] in identifiers or road['u'] == road['v']:
            raise ValueError('duplicate road or self loop')
        identifiers.add(road['road_no'])
        if road['u'] not in penalties or road['v'] not in penalties:
            raise ValueError('road references unknown location')
        if type(road['minutes']) is not int or road['minutes'] <= 0:
            raise ValueError('road minutes must be positive integers')
        if road['road_no'] in blocked:
            continue
        for u, v in ((road['u'], road['v']), (road['v'], road['u'])):
            adjacency[u].append((v, road['minutes'] + penalties[v], road['road_no']))
            count(stats, 'pre_edges')
    if not set(blocked) <= identifiers:
        raise ValueError('unknown blocked road')
    for node in adjacency:
        adjacency[node] = merge_sort(adjacency[node], lambda a, b: a <= b, stats)
    return adjacency


def reconstruct(parent, target):
    path = [target]
    while parent[path[-1]] is not None:
        path.append(parent[path[-1]])
    return list(reversed(path))


def explore(adjacency, source, stats=None):
    queue = [source]
    parent = {source: None}
    costs = {source: 0}
    head = 0
    while head < len(queue):
        node = queue[head]
        head += 1
        count(stats, 'nodes')
        count(stats, 'queue_ops')
        for neighbor, cost, road in adjacency[node]:
            count(stats, 'edges')
            if neighbor not in parent:
                parent[neighbor] = node
                costs[neighbor] = costs[node] + cost
                queue.append(neighbor)
                count(stats, 'queue_ops')
    return parent, costs


def plan(locations, roads, target, blocked=(), source=0, baseline=False, stats=None):
    adjacency = prepare(locations, roads, blocked, source, stats)
    if target not in adjacency:
        raise ValueError('unknown target')
    bfs_parent, bfs_costs = explore(adjacency, source, stats)
    reachable = sorted(bfs_parent)
    fewest = reconstruct(bfs_parent, target) if target in bfs_parent else []
    if baseline:
        parent, costs = bfs_parent, bfs_costs
    else:
        parent, costs = {source: None}, {source: 0}
        heap = MinHeap(stats)
        heap.push((0, source))
        while heap:
            cost, node = heap.pop()
            if cost != costs[node]:
                continue
            count(stats, 'nodes')
            for neighbor, step, road in adjacency[node]:
                count(stats, 'edges')
                count(stats, 'relaxations')
                candidate = cost + step
                if neighbor not in costs or candidate < costs[neighbor]:
                    costs[neighbor] = candidate
                    parent[neighbor] = node
                    heap.push((candidate, neighbor))
    return {'path': reconstruct(parent, target) if target in parent else [],
            'cost': costs.get(target), 'reachable': reachable,
            'fewest_path': fewest, 'fewest_cost': bfs_costs.get(target)}
