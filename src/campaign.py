"""Apply seven independent daily world snapshots and compare identical-day baselines."""

from src import inventory, routes, scheduling, radio, planning
from src.validation import check_load, check_route, check_windows, check_chain, check_cuts

EVENTS = ['Normal', 'Storm', 'Food shortage', 'Dangerous area',
          'Medical emergency', 'Flood', 'Evacuation']


def world(data, day):
    if day not in range(1, 8):
        raise ValueError('day must be 1..7')
    case = data['cases'][0]
    crates = [dict(row) for row in data['crates']]
    roads = [dict(row) for row in data['roads']]
    locations = [dict(row) for row in data['locations']]
    unselected_events = []
    targets = [case['target_0'], case['target_1'], case['target_2']]
    for crate in crates:
        if (day, crate['cat']) in ((2, 3), (3, 0)):
            crate['value'] *= 2
        elif day == 5 and crate['cat'] == 2:
            crate['value'] *= 3
    if day == 2:
        for road in roads:
            road['minutes'] = (3 * road['minutes'] + 1) // 2
    if day == 4:
        for location in locations:
            if location['penalty'] >= 2:
                location['penalty'] *= 2
    if day in (2, 5):
        # Calendar metadata only. The group did not select an alarm dispatcher.
        unselected_events.append({'kind': 'alarm_arrival', 'tick': 0,
                                  'priority': 9 if day == 2 else 10,
                                  'status': 'recorded only; outside selected modules'})
    waves = {}
    for row in data['waves']:
        waves.setdefault(row['wave_no'], set()).add(row['road_no'])
    # Original Phase 1 uses wave numbers 1..k. Calendar wave indices are 0..k-1.
    ordered_waves = [waves[key] for key in sorted(waves)]
    if day == 1 or not ordered_waves:
        blocked = set()
    elif day < 6:
        blocked = ordered_waves[(day - 2) % len(ordered_waves)]
    else:
        blocked = set().union(*ordered_waves)
    return {'day': day, 'event': EVENTS[day - 1], 'target': targets[(day - 1) % 3],
            'capacity': case['capacity'], 'crates': crates, 'roads': roads,
            'locations': locations, 'blocked': sorted(blocked), 'unselected_events': unselected_events,
            'pipeline_dims': data['pipeline_dims'], 'drum_prices': data['drum_prices'],
            'windows': [dict(w) for w in data['windows'] if (w['window_id'] + day) % 5 != 0]}


def decide(snapshot, baseline=False, planning_result=None):
    route = routes.plan(snapshot['locations'], snapshot['roads'], snapshot['target'],
                        snapshot['blocked'], baseline=baseline)
    trip = route['cost'] is not None
    load = {'ids': [], 'weight': 0, 'value': 0}
    if trip and snapshot['day'] != 7:
        load = (inventory.greedy if baseline else inventory.exact)(snapshot['crates'], snapshot['capacity'])
    windows = (scheduling.greedy if baseline else scheduling.weighted)(snapshot['windows'])
    plan = planning_result if planning_result is not None else planning.analyze(snapshot, baseline=baseline)
    check_route(snapshot['locations'], snapshot['roads'], snapshot['blocked'], snapshot['target'], route)
    check_load(snapshot['crates'], snapshot['capacity'], load)
    check_windows(snapshot['windows'], windows)
    dimensions = [r['dim'] for r in sorted(snapshot['pipeline_dims'], key=lambda r: r['idx'])]
    check_chain(dimensions, plan['chain'])
    check_cuts(snapshot['drum_prices'], plan['drum'])
    return {'trip': trip, 'outcome': 'completed' if trip else 'skipped: unreachable destination',
            'route': route, 'load': load, 'windows': windows, 'planning': plan,
            'checks': {'route': True, 'capacity': True, 'compatibility': True, 'chain': True, 'cuts': True}}


def run(data, include_inputs=True):
    """Radio and chain/cut inputs are static; solve once and reuse each day."""
    radio_primary = radio.analyze(data)
    radio_baseline = radio.analyze(data, baseline=True)
    planning_primary = planning.analyze(data)
    planning_baseline = planning.analyze(data, baseline=True)
    days = []
    for day in range(1, 8):
        snapshot = world(data, day)
        primary = decide(snapshot, planning_result=planning_primary)
        baseline = decide(snapshot, baseline=True, planning_result=planning_baseline)
        difference = {'cargo_value_gain': primary['load']['value'] - baseline['load']['value'],
                      'rescue_value_gain': primary['windows']['value'] - baseline['windows']['value'],
                      'route_cost_saved': None if not primary['trip'] else baseline['route']['cost'] - primary['route']['cost'],
                      'matrix_cost_saved': planning_baseline['chain']['cost'] - planning_primary['chain']['cost'],
                      'drum_value_gain': planning_primary['drum']['value'] - planning_baseline['drum']['value']}
        days.append({'day': day, 'event': snapshot['event'],
                     'input': snapshot if include_inputs else {k: snapshot[k] for k in ('target', 'blocked', 'capacity')},
                     'primary': primary, 'baseline': baseline, 'difference': difference,
                     'radio_checks': {'same_matches': radio_primary['matches'] == radio_baseline['matches'],
                                      'same_edit_distance': radio_primary['edit']['distance'] == radio_baseline['edit']['distance'],
                                      'same_payload_bits': radio_primary['compression']['bits'] == radio_baseline['compression']['bits']}})
    return {'case_id': data['cases'][0]['case_id'], 'days': days,
            'selected_modules': ['A', 'B', 'C', 'E', 'G'],
            'radio_primary': radio_primary, 'radio_baseline': radio_baseline,
            'planning_primary': planning_primary, 'planning_baseline': planning_baseline}


def readable(result):
    lines = ['LIFELINE seven-day campaign | case ' + result['case_id'] + ' | A B C E G',
             'Day Event               Trip    Route   Cargo  Rescue  Cargo gain  Route saved']
    for row in result['days']:
        p, delta = row['primary'], row['difference']
        lines.append(f"{row['day']:>3} {row['event']:<19} {str(p['trip']):<7} {str(p['route']['cost']):>5} "
                     f"{p['load']['value']:>7} {p['windows']['value']:>7} "
                     f"{delta['cargo_value_gain']:>11} {str(delta['route_cost_saved']):>12}")
    r = result['radio_primary']
    lines.append(f"Radio: {len(r['matches'])} phrases, edit distance {r['edit']['distance']}, payload {r['compression']['bits']} bits")
    p, b = result['planning_primary'], result['planning_baseline']
    lines.append(f"G chain: {p['chain']['cost']} scalar multiplications; left-fold baseline {b['chain']['cost']}")
    lines.append(f"G drum: length {p['drum']['length']}, value {p['drum']['value']}; ratio baseline {b['drum']['value']}")
    lines.append('Calendar alarm arrivals are recorded as metadata; no alarm dispatcher is selected.')
    return '\n'.join(lines)
