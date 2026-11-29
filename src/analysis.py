"""Build measured comparison tables, labelled plots and five-point growth fits."""

import csv
import json
import math
import os
from pathlib import Path
import statistics

os.environ.setdefault('MPLCONFIGDIR', '/tmp/lifeline-matplotlib')
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy.stats import linregress, t

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'results'


def main():
    import argparse
    global OUT
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--results', type=Path, default=OUT)
    args = parser.parse_args()
    OUT = args.results.resolve()
    records = list(csv.DictReader((OUT / 'summary.csv').open()))
    for row in records:
        for key in ('size', 'size2', 'ops', 'mem_bytes'):
            row[key] = int(row[key])
        for key in ('time_s', 'time_iqr_s'):
            row[key] = float(row[key]) if row[key] else float('nan')
    experiments = list(dict.fromkeys(row['experiment'] for row in records))
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9,
                         'axes.spines.top': False, 'axes.spines.right': False})
    plots = OUT / 'plots'
    plots.mkdir(exist_ok=True)
    comparisons, fits = [], []
    captions = []
    colors = ['#176b92', '#c46b20']
    for number, experiment in enumerate(experiments, 1):
        group = [r for r in records if r['experiment'] == experiment]
        algorithms = list(dict.fromkeys(r['algorithm'] for r in group))
        fig, axes = plt.subplots(1, 2, figsize=(10, 3.4), layout='constrained')
        for index, algorithm in enumerate(algorithms):
            rows = [r for r in group if r['algorithm'] == algorithm and r['status'] == 'OK']
            sizes = [r['size'] for r in rows]
            times = [r['time_s'] for r in rows]
            axes[0].errorbar(sizes, times, yerr=[r['time_iqr_s'] / 2 for r in rows],
                             marker='o', capsize=3, color=colors[index], label=algorithm)
            axes[1].plot(sizes, [r['mem_bytes'] / 1024 for r in rows], marker='o',
                         color=colors[index], label=algorithm)
            if len(rows) >= 5:
                x = [math.log(n) for n in sizes]
                y = [math.log(value) for value in times]
                regression = linregress(x, y)
                critical = t.ppf(0.975, len(rows) - 2)
                errors = [abs(math.exp(regression.intercept + regression.slope * xx) - yy) / yy for xx, yy in zip(x, times)]
                fits.append({'experiment': experiment, 'algorithm': algorithm, 'points': len(rows),
                             'slope': regression.slope, 'ci_low': regression.slope - critical * regression.stderr,
                             'ci_high': regression.slope + critical * regression.stderr,
                             'r_squared': regression.rvalue ** 2, 'mean_relative_error': statistics.mean(errors),
                             'predicted_next_size': 2 * sizes[-1],
                             'predicted_next_time_s': math.exp(regression.intercept + regression.slope * math.log(2 * sizes[-1])),
                             'fit': 'log(time_s) ~ intercept + slope * log(size); descriptive in-sample fit'})
        unit = ('locations' if experiment == 'routes' else 'matrices' if experiment == 'chain'
                else 'length units' if experiment == 'cuts' else 'characters'
                if experiment in ('search', 'near_miss', 'compression', 'edit') else 'records')
        for axis in axes:
            axis.set_xscale('log', base=2)
            axis.set_yscale('log')
            axis.set_xlabel('Input size (' + unit + ')')
            axis.grid(True, which='major', alpha=0.2)
        axes[0].set_ylabel('Median runtime (seconds)')
        axes[1].set_ylabel('Peak extra Python memory (KiB)')
        axes[0].legend(fontsize=7)
        axes[1].legend(fontsize=7)
        fig.suptitle(experiment.replace('_', ' ').title())
        fig.savefig(plots / (experiment + '.png'), dpi=170)
        plt.close(fig)
        captions.append(f'Figure {number}. {experiment}: median of five runs after one discarded warm-up. '
                        'Time bars show half the interquartile range; they are dispersion markers, not confidence intervals. '
                        'Memory is a separate tracemalloc peak beyond the prebuilt input.')
        largest = max(r['size'] for r in group)
        final = [r for r in group if r['size'] == largest]
        comparisons.append({'experiment': experiment, 'size': largest,
                            'primary': final[0]['algorithm'], 'baseline': final[1]['algorithm'],
                            'primary_ms': final[0]['time_s'] * 1000, 'baseline_ms': final[1]['time_s'] * 1000,
                            'baseline_over_primary_time': final[1]['time_s'] / final[0]['time_s'],
                            'primary_KiB': final[0]['mem_bytes'] / 1024, 'baseline_KiB': final[1]['mem_bytes'] / 1024})
    for name, rows in [('growth_fits.csv', fits), ('comparison.csv', comparisons)]:
        with (OUT / name).open('w', newline='') as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
    (plots / 'captions.txt').write_text('\n\n'.join(captions) + '\n')



if __name__ == '__main__':
    main()
