"""Reproducible experiments: one warm-up, five times, separate counters and memory.

No data loading, reference checking, plotting or tracemalloc runs are timed.
"""

import argparse
import csv
from datetime import datetime
import json
import math
import os
from pathlib import Path
import platform
import signal
import statistics
import sys
import time
import tracemalloc
from zoneinfo import ZoneInfo

from src import inventory, routes, scheduling, radio, planning
from src.loader import load

COLUMNS = ['module', 'experiment', 'algorithm', 'instance', 'size', 'size2',
           'time_s', 'time_iqr_s', 'ops', 'mem_bytes', 'status', 'note']
PREDICTIONS = {
    'cargo': ('Lifeline Ratio Load', 0.50, 'Greedy/exact runtime ratio <=0.50 at n=256; tolerance +0.25. DP visits nW cells with W proportional to n.'),
    'routes': ('Lifeline Level Route', 0.80, 'BFS/Dijkstra runtime ratio <=0.80 at V=512; tolerance +0.25. Both construct sorted adjacency and explore; Dijkstra also maintains a heap.'),
    'windows': ('Lifeline Finish Windows', 0.80, 'Greedy/weighted runtime ratio <=0.80 at n=1024; tolerance +0.25. Both sort, but weighted scheduling also searches predecessors.'),
    'chain': ('Lifeline Left Fold', 0.10, 'Left-fold/DP runtime ratio <=0.10 at n=128; tolerance +0.10. DP evaluates cubic split choices; a left fold evaluates only n-1 products.'),
    'cuts': ('Lifeline Ratio Cuts', 0.25, 'Ratio/DP runtime ratio <=0.25 at L=256; tolerance +0.15. Prefix best-ratio preprocessing is linear, while exact cutting evaluates L(L+1)/2 candidates.'),
    'search': ('Lifeline KMP Radio', 1.50, 'KMP/naive runtime ratio <=1.50 at n=4096; tolerance +0.50. Random mismatch usually stops naive immediately, so KMP may have little advantage.'),
    'near_miss': ('Lifeline KMP Radio', 0.40, 'KMP/naive runtime ratio <=0.40 at n=4096; tolerance +0.20. Repeated prefixes trigger forty comparisons per naive offset.'),
    'edit': ('Lifeline Compact Edit', 1.50, 'Compact/full runtime ratio <=1.50 at a=b=256; tolerance +0.50; compact/full peak memory <=0.60 with tolerance +0.25. Both fill ab cells.'),
    'compression': ('Lifeline Heap Huffman', 1.50, 'Heap/list runtime ratio <=1.50 at n=8192; tolerance +0.50. The alphabet has <=38 symbols, so log scan dominates either merge method.'),
}


def timestamp():
    return datetime.now(ZoneInfo('Asia/Karachi')).isoformat(timespec='seconds')


def write_predictions(output, log_path='prediction_log.md'):
    path = Path(log_path)
    if path.exists():
        raise ValueError('Prediction log already exists; preserve it and use --run, or archive it before a new round.')
    lines = ['# Prediction log', '', 'Selected modules: A, B, C, E and G. This round supersedes the earlier emergency-queue scope.', '', '## Round 1 recorded ' + timestamp(), '',
             'Predictions were written before measurements. GitHub and commits are handled by the group; '
             'this round has no pre-run prediction commit. The file hash is saved as timing evidence, '
             'which does not replace the required commit history.', '']
    for name, (winner, threshold, reason) in PREDICTIONS.items():
        lines.extend(['### ' + name, '', 'Expected winner: ' + winner + '. ' + reason, ''])
    path.write_text('\n'.join(lines) + '\n')
    import hashlib
    (output / 'prediction_before.json').write_text(json.dumps({
        'created_at': timestamp(), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'text': path.read_text(), 'commit_status': 'not committed; user handles repository'}, indent=2) + '\n')


def pool(tables, name, size):
    """Consecutive master cases, renumbered ids, prescribed window shifts."""
    by_case = {}
    for row in tables[name]:
        by_case.setdefault(row['case_id'], []).append(row)
    result = []
    for index, case in enumerate(tables['cases']):
        rows = by_case.get(case['case_id'], [])
        for row in rows:
            copy = dict(row)
            if name == 'crates':
                copy['crate_id'] = len(result) + 1
            elif name == 'windows':
                copy['window_id'] = len(result) + 1
                copy['start'] += 1440 * index
                copy['finish'] += 1440 * index
            result.append(copy)
            if len(result) == size:
                return result
    raise ValueError(f'not enough {name} records for size {size}')


def pool_log(tables, size):
    texts = []
    by_case = {}
    for row in tables['radio_log']:
        by_case.setdefault(row['case_id'], []).append(row)
    for case in tables['cases']:
        texts.append(''.join(r['text'] for r in sorted(by_case[case['case_id']], key=lambda r: r['part'])))
        if sum(map(len, texts)) + len(texts) - 1 >= size:
            return '_'.join(texts)[:size]
    raise ValueError('not enough radio symbols')


def synthetic_network(size, seed=11):
    """Section 4.3: random spanning tree, extra roads, 1..60 min and fixed penalties."""
    import random
    rng = random.Random(seed)
    locations = [{'loc_id': i, 'penalty': rng.choice([0, 1, 2, 4, 6])} for i in range(size)]
    locations[0]['penalty'] = 0
    pairs = {(rng.randrange(i), i) for i in range(1, size)}
    while len(pairs) < 2 * size:
        u, v = sorted(rng.sample(range(size), 2))
        pairs.add((u, v))
    roads = [{'road_no': i, 'u': u, 'v': v, 'minutes': rng.randint(1, 60)}
             for i, (u, v) in enumerate(sorted(pairs))]
    return locations, roads


def instances(tables):
    for n in (16, 32, 64, 128, 256):
        rows = pool(tables, 'crates', n)
        capacity = max(1, sum(c['weight'] for c in rows) * 40 // 100)
        yield 'A', 'cargo', n, capacity, 'consecutive-crate-pool', [
            ('Lifeline Exact Load', lambda stats, rows=rows, w=capacity: inventory.exact(rows, w, stats)),
            ('Lifeline Ratio Load', lambda stats, rows=rows, w=capacity: inventory.greedy(rows, w, stats))]
    for n in (32, 64, 128, 256, 512):
        locations, roads = synthetic_network(n)
        yield 'B', 'routes', n, len(roads), 'seed11-tree-plus-roads', [
            ('Lifeline Dijkstra Route', lambda stats, l=locations, r=roads: routes.plan(l, r, l[-1]['loc_id'], stats=stats)),
            ('Lifeline Level Route', lambda stats, l=locations, r=roads: routes.plan(l, r, l[-1]['loc_id'], baseline=True, stats=stats))]
    for n in (64, 128, 256, 512, 1024):
        windows = pool(tables, 'windows', n)
        yield 'C', 'windows', n, 0, 'consecutive-shifted-windows', [
            ('Lifeline Weighted Windows', lambda stats, w=windows: scheduling.weighted(w, stats)),
            ('Lifeline Finish Windows', lambda stats, w=windows: scheduling.greedy(w, stats))]
    trap_id = next(c['case_id'] for c in tables['cases'] if c['case_no'] == 49)
    trap_text = ''.join(r['text'] for r in tables['radio_log'] if r['case_id'] == trap_id)
    pattern = next(r['pattern'] for r in tables['radio_patterns'] if r['case_id'] == trap_id and len(r['pattern']) == 40)
    for n in (256, 512, 1024, 2048, 4096):
        for experiment, text in [('search', pool_log(tables, n)), ('near_miss', trap_text[:n])]:
            yield 'E', experiment, n, len(pattern), 'radio-pool' if experiment == 'search' else trap_id, [
                ('Lifeline KMP Radio', lambda stats, t=text, p=pattern: radio.kmp(t, p, stats)),
                ('Lifeline Naive Radio', lambda stats, t=text, p=pattern: radio.naive(t, p, stats))]
    reports_a = ''.join(r['report_a'] for r in tables['radio_reports'])
    reports_b = ''.join(r['report_b'] for r in tables['radio_reports'])
    for n in (16, 32, 64, 128, 256):
        a, b = reports_a[:n], reports_b[:n]
        yield 'E', 'edit', n, n, 'consecutive-report-pool', [
            ('Lifeline Compact Edit', lambda stats, a=a, b=b: radio.edit(a, b, stats)),
            ('Lifeline Matrix Edit', lambda stats, a=a, b=b: radio.edit_baseline(a, b, stats))]
    for n in (512, 1024, 2048, 4096, 8192):
        text = pool_log(tables, n)
        yield 'E', 'compression', n, len(set(text)), 'radio-pool', [
            ('Lifeline Heap Huffman', lambda stats, t=text: radio.huffman(t, stats)),
            ('Lifeline Scan Huffman', lambda stats, t=text: radio.huffman(t, stats, baseline=True))]

    # Use prefixes of real, sufficiently large single-case G instances. They are
    # not pooled because the statement defines no matrix-chain/drum pooling rule.
    chain_case = next(c['case_id'] for c in tables['cases']
                      if sum(r['case_id'] == c['case_id'] for r in tables['pipeline_dims']) >= 129)
    chain_rows = sorted((r for r in tables['pipeline_dims'] if r['case_id'] == chain_case), key=lambda r: r['idx'])
    cut_case = next(c['case_id'] for c in tables['cases']
                    if sum(r['case_id'] == c['case_id'] for r in tables['drum_prices']) >= 256)
    cut_rows = sorted((r for r in tables['drum_prices'] if r['case_id'] == cut_case), key=lambda r: r['length'])
    for n in (8, 16, 32, 64, 128):
        dimensions = [r['dim'] for r in chain_rows[:n + 1]]
        yield 'G', 'chain', n, n + 1, chain_case + '-native-prefix', [
            ('Lifeline Chain DP', lambda stats, d=dimensions: planning.matrix_chain(d, stats)),
            ('Lifeline Left Fold', lambda stats, d=dimensions: planning.matrix_chain(d, stats, baseline=True))]
    for n in (16, 32, 64, 128, 256):
        prices = cut_rows[:n]
        yield 'G', 'cuts', n, 0, cut_case + '-native-prefix', [
            ('Lifeline Cut DP', lambda stats, p=prices: planning.cut_drum(p, stats)),
            ('Lifeline Ratio Cuts', lambda stats, p=prices: planning.cut_drum(p, stats, baseline=True))]


class DeadlineExceeded(Exception):
    pass


def expired(signum, frame):
    raise DeadlineExceeded('five minute DNF threshold')


def verify(experiment, answer, previous):
    if previous is None:
        return
    if experiment in ('search', 'near_miss'):
        if answer != previous:
            raise ValueError('primary and baseline disagree')
    elif experiment == 'edit':
        if answer['distance'] != previous['distance']:
            raise ValueError('edit distance mismatch')
    elif experiment == 'compression':
        if answer['bits'] != previous['bits'] or radio.decode(answer) != radio.decode(previous):
            raise ValueError('compression mismatch')
    elif experiment in ('cargo', 'windows', 'cuts'):
        if answer['value'] > previous['value']:
            raise ValueError('baseline beats exact optimum')
    elif experiment in ('routes', 'chain'):
        if answer['cost'] < previous['cost']:
            raise ValueError('baseline cost smaller than exact optimum')


def run(data, output, log_path='prediction_log.md'):
    from src.validation import check_chain, check_cuts
    if not Path(log_path).exists() or not (output / 'prediction_before.json').exists():
        raise ValueError('Run --prepare before measurements and commit predictions first.')
    tables, grouped, metadata = load(data)
    environment = {'started_at': timestamp(), 'python': sys.version,
                   'platform': platform.platform(), 'machine': platform.machine(),
                   'processor': platform.processor(), 'logical_cpus': os.cpu_count(),
                   'dataset': metadata, 'selected_modules': ['A', 'B', 'C', 'E', 'G'], 'seed': 11, 'warmups': 1, 'repetitions': 5,
                   'memory': 'separate tracemalloc peak, input allocated before tracing; Python allocations only',
                   'timing': 'perf_counter, single-threaded core Python, no tracemalloc or counters in timed runs',
                   'dnf_seconds': 300}
    import subprocess
    environment['hardware'] = subprocess.run(['sysctl', '-n', 'machdep.cpu.brand_string', 'hw.memsize'], capture_output=True, text=True).stdout.strip()
    (output / 'environment.json').write_text(json.dumps(environment, indent=2) + '\n')
    rows, summary, quality, details = [], [], [], []
    previous_handler = signal.signal(signal.SIGALRM, expired)
    try:
        for module, experiment, n, n2, instance, algorithms in instances(tables):
            previous = None
            for name, solve in algorithms:
                print(f'{experiment}: {name}, size={n}', flush=True)
                stats = {}
                times = []
                peak = 0
                status = 'OK'
                note = ''
                try:
                    signal.alarm(300)
                    answer = solve(None)  # discarded warm-up
                    signal.alarm(0)
                    if experiment in ('chain', 'cuts'):
                        source = grouped[instance.removesuffix('-native-prefix')]
                        if experiment == 'chain':
                            ordered = sorted(source['pipeline_dims'], key=lambda row: row['idx'])
                            check_chain([row['dim'] for row in ordered[:n + 1]], answer)
                        else:
                            ordered = sorted(source['drum_prices'], key=lambda row: row['length'])
                            check_cuts(ordered[:n], answer)
                    verify(experiment, answer, previous)
                    previous = answer
                    for repetition in range(5):
                        signal.alarm(300)
                        start = time.perf_counter()
                        answer = solve(None)
                        elapsed = time.perf_counter() - start
                        signal.alarm(0)
                        times.append(elapsed)
                    signal.alarm(300)
                    counted = solve(stats)
                    signal.alarm(0)
                    tracemalloc.start()
                    signal.alarm(300)
                    measured = solve(None)
                    signal.alarm(0)
                    current, peak = tracemalloc.get_traced_memory()
                    tracemalloc.stop()
                    del measured, counted
                    quality.append({'experiment': experiment, 'algorithm': name, 'size': n,
                                    'objective': answer.get('value', answer.get('cost', answer.get('distance', answer.get('bits', 0)))) if isinstance(answer, dict) else len(answer)})
                except DeadlineExceeded as error:
                    status, note = 'DNF', str(error)
                except Exception as error:
                    status, note = 'FAIL', repr(error)
                finally:
                    signal.alarm(0)
                    if tracemalloc.is_tracing():
                        tracemalloc.stop()
                ops = sum(value for key, value in stats.items() if not key.startswith('pre_'))
                pre = {key: value for key, value in stats.items() if key.startswith('pre_')}
                quartiles = statistics.quantiles(times, n=4) if len(times) >= 2 else [0, 0, 0]
                iqr = quartiles[2] - quartiles[0]
                median = statistics.median(times) if times else ''
                common = dict(module=module, experiment=experiment, algorithm=name, instance=instance,
                              size=n, size2=n2, time_iqr_s=iqr, ops=ops, mem_bytes=peak, status=status)
                summary.append(dict(common, time_s=median, note=note))
                for repetition, elapsed in enumerate(times if status == 'OK' else [''], 1):
                    rows.append(dict(common, time_s=elapsed, note=json.dumps({'run': repetition, 'median_s': median, 'preprocessing': pre, 'message': note})))
                details.append(dict(experiment=experiment, algorithm=name, size=n, counters=stats))
    finally:
        signal.signal(signal.SIGALRM, previous_handler)
    for filename, records in [('results.csv', rows), ('summary.csv', summary)]:
        with (output / filename).open('w', newline='') as stream:
            writer = csv.DictWriter(stream, fieldnames=COLUMNS)
            writer.writeheader()
            writer.writerows(records)
    (output / 'operation_counts.json').write_text(json.dumps(details, indent=2) + '\n')
    with (output / 'quality.csv').open('w', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(quality[0]))
        writer.writeheader()
        writer.writerows(quality)
    lines = ['\n## Round 1 observed ' + timestamp(), '']
    for experiment, (winner, threshold, reason) in PREDICTIONS.items():
        group = [r for r in summary if r['experiment'] == experiment and r['status'] == 'OK']
        if not group:
            lines.append(f'- {experiment}: no completed measurements; inspect results.csv.')
            continue
        largest = max(r['size'] for r in group)
        final = [r for r in group if r['size'] == largest]
        predicted = next(r for r in final if r['algorithm'] == winner)
        other = next(r for r in final if r['algorithm'] != winner)
        ratio = predicted['time_s'] / other['time_s']
        explanation = {'cargo': 'Capacity grows with pooled weight; DP table work dominates.',
                       'chain': 'The cubic interval DP optimizes every split; the linear left fold sacrifices optimality.',
                       'cuts': 'The linear ratio heuristic is cheap but can miss a better composition of pieces.',
                       'routes': 'Sorted adjacency construction and compulsory reachability BFS are shared overheads.',
                       'windows': 'Sorting dominates both; predecessor search adds overhead to weighted selection.',
                       'search': 'Ordinary mismatches are cheap; KMP prefix bookkeeping can cost more than it saves.',
                       'near_miss': 'Near misses force repeated scans in the naive method.',
                       'edit': 'Both compute the same cells; compact storage primarily saves memory, not necessarily time.',
                       'compression': 'The alphabet is bounded, so frequency counting and payload creation dominate merging.'}[experiment]
        lines.append(f'- {experiment}, largest size {largest}: predicted/other time ratio {ratio:.3f}; target {threshold:.2f}; '
                     f'relative error to numerical target {abs(ratio-threshold)/threshold:.1%}. {explanation}')
    Path(log_path).open('a').write('\n'.join(lines) + '\n')
    environment['finished_at'] = timestamp()
    (output / 'environment.json').write_text(json.dumps(environment, indent=2) + '\n')
    if any(r['status'] != 'OK' for r in summary):
        raise ValueError('Some experiments did not finish; inspect recorded statuses.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', default='data/iteration1/cases.xlsx')
    parser.add_argument('--output', default='results')
    parser.add_argument('--log', default='prediction_log.md')
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--prepare', action='store_true')
    group.add_argument('--run', action='store_true')
    args = parser.parse_args()
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    if args.prepare:
        write_predictions(output, args.log)
    else:
        run(args.data, output, args.log)


if __name__ == '__main__':
    main()
