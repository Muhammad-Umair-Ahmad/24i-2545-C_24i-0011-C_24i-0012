"""Execute four source mutants in isolation and require the real tests to fail."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

MUTATIONS = [
    ('touching-boundary', 'scheduling.py', "window['start'] >= finish", "window['start'] > finish",
     'tests.test_units.ScheduleTests.test_touching'),
    ('missing-weight-validation', 'inventory.py', "crate['weight'] <= 0", "crate['weight'] < 0",
     'tests.test_units.InventoryTests.test_zero_weight_rejected'),
    ('wrong-matrix-dimension', 'planning.py', 'dimensions[split + 1] * dimensions[finish + 1]',
     'dimensions[split] * dimensions[finish + 1]', 'tests.test_units.PlanningTests.test_matrix_known_optimum'),
    ('exclude-full-length-cut', 'planning.py', 'range(1, limit + 1):', 'range(1, limit):',
     'tests.test_units.PlanningTests.test_cuts_boundary_and_negative_prices'),

]


def main():
    root = Path(__file__).resolve().parents[1]
    evidence = []
    for name, file, old, new, target in MUTATIONS:
        with tempfile.TemporaryDirectory() as directory:
            temporary = Path(directory)
            shutil.copytree(root / 'src', temporary / 'src')
            shutil.copytree(root / 'tests', temporary / 'tests')
            path = temporary / 'src' / file
            source = path.read_text()
            if old not in source:
                raise RuntimeError('mutation target missing: ' + name)
            path.write_text(source.replace(old, new, 1))
            env = dict(os.environ, PYTHONPATH=str(root), PYTHONDONTWRITEBYTECODE='1')
            result = subprocess.run([sys.executable, '-m', 'unittest', target], cwd=temporary,
                                    env=env, text=True, capture_output=True, timeout=60)
            killed = result.returncode != 0 and ('FAIL:' in result.stderr or 'ERROR:' in result.stderr)
            evidence.append({'mutation': name, 'test': target, 'detected': killed,
                             'returncode': result.returncode, 'output': result.stdout + result.stderr})
    (root / 'results' / 'fault_injection.json').write_text(json.dumps(evidence, indent=2) + '\n')
    print('\n'.join(f"{r['mutation']}: {'DETECTED' if r['detected'] else 'SURVIVED'}" for r in evidence))
    return 0 if all(row['detected'] for row in evidence) else 1


if __name__ == '__main__':
    raise SystemExit(main())
