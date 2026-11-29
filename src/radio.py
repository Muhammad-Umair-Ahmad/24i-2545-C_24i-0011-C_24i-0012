"""Module E: overlapping search, reconstructable edit distance and Huffman coding."""

from src.common import MinHeap, count


def naive(text, pattern, stats=None):
    if not pattern:
        raise ValueError('empty phrase is undefined')
    positions = []
    for start in range(len(text) - len(pattern) + 1):
        matched = True
        for index, symbol in enumerate(pattern):
            count(stats, 'characters')
            if text[start + index] != symbol:
                matched = False
                break
        if matched:
            positions.append(start)
    return positions


def kmp(text, pattern, stats=None):
    if not pattern:
        raise ValueError('empty phrase is undefined')
    prefix = [0] * len(pattern)
    matched = 0
    for index in range(1, len(pattern)):
        while True:
            count(stats, 'pre_characters')
            if pattern[index] == pattern[matched]:
                matched += 1
                break
            if matched == 0:
                break
            matched = prefix[matched - 1]
        prefix[index] = matched
        count(stats, 'pre_entries')
    positions = []
    matched = 0
    for index, symbol in enumerate(text):
        while True:
            count(stats, 'characters')
            if symbol == pattern[matched]:
                matched += 1
                break
            if matched == 0:
                break
            matched = prefix[matched - 1]
        if matched == len(pattern):
            positions.append(index - len(pattern) + 1)
            matched = prefix[matched - 1]
    return positions


def edit(first, second, stats=None):
    """O(ab) exact Levenshtein DP, compact backpointers and rolling costs.

    Script is a forward stream of keep/replace/delete/insert operations; keep,
    replace and delete consume the next source symbol, insert consumes none.
    """
    previous = list(range(len(second) + 1))
    directions = [bytearray([3] * (len(second) + 1))]
    for i, left in enumerate(first, 1):
        current = [i]
        row = bytearray(len(second) + 1)
        row[0] = 2
        for j, right in enumerate(second, 1):
            diagonal = previous[j - 1] + (left != right)
            deletion = previous[j] + 1
            insertion = current[j - 1] + 1
            value = min(diagonal, deletion, insertion)
            current.append(value)
            row[j] = (0 if left == right else 1) if value == diagonal else (2 if value == deletion else 3)
            count(stats, 'cells')
        directions.append(row)
        previous = current
    script = []
    i, j = len(first), len(second)
    while i or j:
        direction = directions[i][j]
        if direction in (0, 1):
            script.append(('keep' if direction == 0 else 'replace', second[j - 1]))
            i -= 1
            j -= 1
        elif direction == 2:
            script.append(('delete', first[i - 1]))
            i -= 1
        else:
            script.append(('insert', second[j - 1]))
            j -= 1
    return {'distance': previous[-1], 'script': list(reversed(script))}


def edit_baseline(first, second, stats=None):
    """Full Python-int matrix DP, same exact objective and reconstructable script."""
    table = [list(range(len(second) + 1))]
    for i, a in enumerate(first, 1):
        row = [i]
        for j, b in enumerate(second, 1):
            row.append(min(table[-1][j] + 1, row[-1] + 1, table[-1][j - 1] + (a != b)))
            count(stats, 'cells')
        table.append(row)
    i, j = len(first), len(second)
    script = []
    while i or j:
        if i and j and table[i][j] == table[i - 1][j - 1] + (first[i - 1] != second[j - 1]):
            script.append(('keep' if first[i - 1] == second[j - 1] else 'replace', second[j - 1]))
            i -= 1
            j -= 1
        elif i and table[i][j] == table[i - 1][j] + 1:
            script.append(('delete', first[i - 1]))
            i -= 1
        else:
            script.append(('insert', second[j - 1]))
            j -= 1
    return {'distance': table[-1][-1], 'script': list(reversed(script))}


def apply_script(first, script):
    index = 0
    output = []
    for operation, symbol in script:
        if operation in ('keep', 'delete', 'replace'):
            if index >= len(first) or (operation != 'replace' and first[index] != symbol):
                raise ValueError('invalid edit script')
            index += 1
        if operation in ('keep', 'replace', 'insert'):
            output.append(symbol)
        elif operation != 'delete':
            raise ValueError('unknown edit operation')
    if index != len(first):
        raise ValueError('script did not consume source')
    return ''.join(output)


def frequencies(text, stats=None):
    result = {}
    for symbol in text:
        result[symbol] = result.get(symbol, 0) + 1
        count(stats, 'pre_symbols')
    return result


def huffman(text, stats=None, baseline=False):
    """Minimum binary prefix-code payload; list-minimum merge is exact baseline.

    A one-symbol alphabet uses the empty codeword (zero payload bits); its count
    must be transmitted separately. Codebook/header cost is reported separately.
    """
    frequency = frequencies(text, stats)
    heap = MinHeap(stats)
    pending = []
    serial = 0
    for symbol in sorted(frequency):
        entry = (frequency[symbol], symbol, serial, symbol)
        serial += 1
        if baseline:
            pending.append(entry)
        else:
            heap.push(entry)

    def pop():
        if not baseline:
            return heap.pop()
        best = 0
        for index in range(1, len(pending)):
            count(stats, 'comparisons')
            if pending[index][:3] < pending[best][:3]:
                best = index
        count(stats, 'moves', len(pending) - best - 1)
        return pending.pop(best)

    def size():
        return len(pending) if baseline else len(heap.items)

    while size() > 1:
        first, second = pop(), pop()
        entry = (first[0] + second[0], min(first[1], second[1]), serial, (first[3], second[3]))
        serial += 1
        count(stats, 'merges')
        if baseline:
            pending.append(entry)
            count(stats, 'moves')
        else:
            heap.push(entry)
    codes = {}
    if size():
        stack = [(pop()[3], '')]
        while stack:
            node, code = stack.pop()
            if isinstance(node, str):
                codes[node] = code
            else:
                stack.append((node[1], code + '1'))
                stack.append((node[0], code + '0'))
    encoded = ''.join(codes[symbol] for symbol in text)
    count(stats, 'symbols', len(text))
    return {'codes': codes, 'bits': len(encoded), 'encoded': encoded, 'length': len(text)}


def decode(compressed):
    codes = compressed['codes']
    if not codes:
        if compressed['encoded'] or compressed['length']:
            raise ValueError('missing codebook')
        return ''
    if len(codes) == 1 and next(iter(codes.values())) == '':
        if compressed['encoded']:
            raise ValueError('singleton payload must be empty')
        return next(iter(codes)) * compressed['length']
    inverse = {code: symbol for symbol, code in codes.items()}
    output = []
    word = ''
    for bit in compressed['encoded']:
        word += bit
        if word in inverse:
            output.append(inverse[word])
            word = ''
    if word or len(output) != compressed['length']:
        raise ValueError('truncated payload')
    return ''.join(output)


def analyze(data, baseline=False):
    text = ''.join(row['text'] for row in sorted(data['radio_log'], key=lambda r: r['part']))
    search = naive if baseline else kmp
    patterns = {str(p['pattern_no']): search(text, p['pattern']) for p in data['radio_patterns']}
    for pattern in data['radio_patterns']:
        positions = patterns[str(pattern['pattern_no'])]
        if len(positions) != pattern['count'] or any(
                text[i:i + len(pattern['pattern'])] != pattern['pattern'] for i in positions):
            raise ValueError('radio search disagrees with saved pattern count')
    reports = data['radio_reports'][0]
    distance = (edit_baseline if baseline else edit)(reports['report_a'], reports['report_b'])
    compressed = huffman(text, baseline=baseline)
    words = list(compressed['codes'].values())
    if any(b.startswith(a) for i, a in enumerate(words) for j, b in enumerate(words) if i != j):
        raise ValueError('radio code is not prefix-free')
    if decode(compressed) != text or apply_script(reports['report_a'], distance['script']) != reports['report_b']:
        raise ValueError('radio output verification failed')
    return {'matches': patterns, 'edit': distance, 'compression': compressed}
