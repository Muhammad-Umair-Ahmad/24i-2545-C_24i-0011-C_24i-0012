# LIFELINE

Selected decision modules: **A, B, C, E and G**. Both phases use the same selected modules, with G implemented in the algorithm engine. Module D is excluded. This single project root contains both phases: dataset generation/validation, the algorithm engine, and the complete dashboard. There are no separate phase source copies.

## Start here

Run commands from this project root:

```bash
./start_ui.sh                 # dashboard + API at http://127.0.0.1:5173
./run.sh --skip-generation    # validate/test/run the saved dataset
./run.sh                      # regenerate, validate/test and run campaigns
./run.sh --full               # include benchmarks and plots
```

See `members.txt` for the roster, responsibility plan and confirmed work, `commit.txt` for individual handoff checklists, and `docs/TEAM_HANDOFF.txt` for sharing/setup instructions. Umair owns A/G, engine implementation and all API/frontend work; Najam owns B; Khadija owns C/E, validation and project consolidation. Khadija merged the components into a working unified project. Each member is responsible for their module tests, experiments and report analysis. Phase 1 lives in `generator/`, `validator/` and `data/iteration1/`; Phase 2 lives in `src/`, `tests/` and `results/`; the interface lives in `api/` and `frontend/`. All of them share this one root and one set of launch scripts. The original submitted workbook is preserved as `data/iteration1/submitted_cases.xlsx`.

The ZIP in `exports/` is an older snapshot from before consolidation. It is preserved for reference and is not the current source tree.

## Run the whole project

Install Python 3.12 or newer, then run from the project root:

```bash
chmod +x run.sh
./run.sh
```

The launcher reuses a compatible Python environment when dependencies are present; otherwise it creates `.venv` and installs them. It stops if a stage fails:

1. Generate all 50 cases from group seed 11.
2. Validate V1-V8 and reject ten deliberately damaged workbooks.
3. Run unit, reference and campaign integration tests.
4. Detect four isolated source mutations, including two G faults.
5. Run seven-day campaigns on 11-00, 11-04, 11-20, 11-40 (L) and 11-47 (trap), comparing primary and baseline decisions.

`./run.sh --full` also runs the nine experiment families and generates their plots. A clean package writes its first experiment round to `results/` and `prediction_log.md`. Later full runs use timestamped `results/rounds/` directories and a separate text prediction log, preserving the report measurements. `./run.sh --skip-generation` reuses the current workbook. Use `PYTHON_BIN=/absolute/path/to/python ./run.sh` to select an interpreter, or `./run.sh --help` for the options. Windows needs a POSIX shell, such as WSL.

The launcher works from another directory because it resolves its own project root. Direct Python commands require this folder as the current directory:

```bash
python3 -m generator.main --seed 11 --output data/iteration1/cases.xlsx
python3 -m validator.main
python3 -m unittest discover -s tests -v
python3 -m tests.fault_injection
python3 -m src.main
python3 -m src.main --case 11-48
python3 -m src.analysis
```

Use `.venv/bin/python` instead of `python3` when using the project environment. Requirements are in `requirements.txt`: openpyxl handles Excel, Matplotlib plots, and SciPy computes fits and confidence intervals. Core decision algorithms, merge sort and the binary heap are implemented directly. No production solver imports the generator's or validator's reference solvers.

## Module selection and requirement coverage

| Requirement | Coverage |
|---|---|
| At least four selected modules | Five complete modules: A, B, C, E and G. |
| Network decision | B returns weighted shortest paths, reachability and ascending-neighbor fewest-roads paths. |
| Exact optimization and a fast rule | A: knapsack DP versus ratio loading. C: weighted DP versus earliest finish. G: matrix-chain DP versus left fold, and cut DP versus ratio cuts. |
| Three connected campaign modules | B gates reachability and loading in A; C filters windows by day and schedules rescue work on the same daily snapshot. |
| All selected-module outputs | E includes overlapping matches, edit distance plus script, and minimum prefix coding. G includes a reconstructable matrix order and full-length drum cuts. |
| Evaluation and testing | Nine families, five geometric sizes each, primary/baseline comparisons, references, invariants and four detected source mutants. |

Section 7.4 says to act "for the modules you chose." Since D is not selected, no incident release-order algorithm is implemented or benchmarked. The original 20-sheet workbook still includes incidents, as required by Iteration 1. Day-2 and day-5 alarm arrivals are recorded only as calendar metadata. A, B and C provide the required connected campaign decisions. E and G inputs have no prescribed calendar change, so they are solved once per case and their checked decisions and baseline differences are attached to every day. This scope interpretation is stated in the report.

This satisfies the module-selection and integration requirements. Course-wide master evaluation, the original proposal PDF, pre-run prediction commits and member contribution history are separate submission evidence; they are not supplied or invented here.

## Project layout

```text
Algo Project/
  README.md, prediction_log.md   the two required Markdown files
  report.pdf                    complete design, selection record and measured analysis
  run.sh, requirements.txt      execution pipeline and dependencies
  members.txt, repository.txt   student roster and existing repository link
  start_ui.sh                   local API + dashboard launcher
  api/                          FastAPI adapter and API tests
  frontend/                     React dashboard, 3D map and audio
  docs/                         team work split and commit instructions
  exports/                      older shareable ZIP snapshots (not live source)
  data/
    project_statement.pdf
    iteration1/
      cases.xlsx                current generated workbook used by the engine
      submitted_cases.xlsx      preserved original Iteration 1 workbook
      dataset_manifest.json     current version and checksum
      submitted_manifest.json   original workbook identity
      submitted_validation_report.txt  original Phase 1 validation evidence
      submitted_fault_cases/    original submitted rejection fixtures
      validation_report.txt     V1-V8 and all ten rejection checks
      fault_cases/              deliberately invalid Excel fixtures
  generator/                    complete original Iteration 1 generator
  validator/                    complete original validator and reference checks
  src/                          Phase 2 loader, validation, solvers and coordinator
    planning.py                 G: matrix-chain order and drum cutting
    experiments.py, analysis.py reproducible measurements and plots
  tests/                        unit, integration, references and mutation checks
  results/                      current A/B/C/E/G evidence
    campaigns/                  five cases, seven days, full inputs and decisions
    plots/                      nine labelled time/memory comparisons
    rounds/                     optional later experiment rounds
```

The incident sheet and its original generator/validator checks remain dataset work. They are not a selected emergency-queue module. Generic heap operations remain necessary for B and E.

## Problem definitions and deterministic choices

| Module | Objective and primary method | Baseline and complexity |
|---|---|---|
| A | Maximum value of distinct crates within capacity W; 0/1 capacity DP. | Exact-ratio greedy. DP O(nW) time, O(nW) byte decisions plus O(W) costs; greedy O(n log n). |
| B | Minimum directed travel cost; Dijkstra plus BFS reachability and fewest roads. | Ascending-neighbor BFS. Primary O((V+E) log(V+E)) including ordering, O(V+E) memory. |
| C | Maximum compatible rescue value; finish-ordered weighted interval DP. | Earliest finish maximizes count and is a value heuristic. Both O(n log n), O(n) extra memory. |
| E search | Every zero-based phrase position, overlaps included; KMP. | Naive scan. O(n+m) versus O(nm), plus returned positions. |
| E edit | Minimum unit-cost edits with executable script; rolling costs and byte directions. | Full integer matrix. Both O(ab) time; compact still stores O(ab) direction bytes. |
| E code | Minimum binary prefix-code payload; heap Huffman. | List-minimum Huffman, also exact. O(n+sigma log sigma) versus O(n+sigma^2), plus output. |
| G chain | Fewest scalar multiplications in original matrix order; interval DP. | Left-to-right fold. O(n^3) time/O(n^2) memory versus O(n) time/output memory. |
| G cuts | Maximum price of pieces consuming the entire drum; length DP. | Best exact price/length ratio that fits, with prefix choices. O(L^2) time/O(L) memory versus O(L) time/memory. |

Crate ratios use cross multiplication. Named ties use ascending IDs. Cargo DP prefers including the lower-ID positive-value crate on equal value; zero-value crates are skipped. Windows order by finish then ID and retain the earlier prefix solution on equal value. Routes retain the first equal-cost predecessor, and a step u->v costs road minutes plus penalty(v). Touching windows are compatible. Matrix ties choose the lowest split index; cut ties choose the shortest first piece. Huffman ties use lowest subtree symbol then construction serial. A singleton alphabet uses an empty codeword and a separately stored count. Prefix-code payload excludes codebook headers.

## Experiments and counters

Current results evaluate nine families: cargo, routes, windows, ordinary search, near-miss search, edit distance, compression, matrix chain and drum cuts. Each compares two algorithms at five geometric sizes: **90 configurations and 450 retained timed runs**. One warm-up is discarded; median and IQR come from five runs. Loading and independent verification are outside timing. Preparation, sorting, reconstruction and output creation are inside timing. Counter collection and peak tracemalloc measurement are separate runs. Memory is extra traced Python allocation including output, not process RSS or native allocation.

Crates and windows use consecutive case records, with IDs renumbered and windows shifted by 1440 minutes per case. Logs join with underscores; report pairs concatenate in case order. Networks use seed-11 connected synthetic graphs. Matrix-chain and drum experiments use prefixes of native large-case data; no new pooling rule is invented for G. The exact source case IDs are recorded in each results row.

`operation_counts.json` defines individual counters. Prefix `pre_` marks preparation and is kept separately in the results note. A counts examined items and capacity cells. B counts nodes, edges, relaxations and queue work. C counts recurrence cells and separate predecessor comparisons. E counts character comparisons, prefix entries, edit cells, frequency reads and Huffman merges. G counts matrix split-cost evaluations or baseline multiplication costs, drum cut candidates, DP cells and reconstructed pieces. G's ratio baseline separately counts prefix comparisons/entries. Merge sort counts key comparisons and merge placements; heap swaps count two moves. `ops` sums core counters within one family; unlike families are not comparable units.

`growth_fits.csv` reports five-point log-log slope, a 95% t interval, R^2, in-sample relative error and an explicitly unmeasured next-size prediction. A 300-second per-call limit records DNF; invariant failures record FAIL. Prediction text is written before the round and snapshotted with a hash; no course-required pre-run Git commit is manufactured. The original prediction log was superseded because the selected module set changed. The current log and CSVs describe A/B/C/E/G only.

## Recommendation to the relief command lead

Use exact cargo DP while nW fits the planning budget. The `cargo` experiment takes 21.560 ms at n=256 versus 0.464 ms for greedy loading, while trap 11-47 improves value from 111 to 200. Monitor latency and memory; report value loss if a fallback is needed.

Use Dijkstra plus reachability BFS for nonnegative, static travel costs. The `routes` experiment takes 2.796 ms at V=512; case 11-00 day 1 saves 56 cost units. A negative cost or stale road observation invalidates the recommendation and should trigger a model review.

Use weighted scheduling when rescued value is the objective. The `windows` experiment takes 2.532 ms at n=1024. If the objective is only count, earliest finish is sufficient. Multiple teams and travel between windows require a new formulation.

Use KMP, compact edit DP and heap Huffman for exact radio analysis. KMP is 12.46 times faster on the largest near-miss input. Compact edit time is 7.127 ms versus 5.622 ms; the memory tradeoff is in `comparison.csv`. Monitor report product ab and total transmitted bits including headers, especially for huge reports or tiny messages.

Use exact matrix-chain DP and drum-cut DP. The `chain` experiment takes 34.203 ms at n=128 versus 0.052 ms for left fold; `cuts` takes 2.131 ms at L=256 versus 0.054 ms for ratio cutting. A manually verified matrix example costs 1500 instead of 35000 multiplications, and a length-4 drum returns value 10 instead of 9. These choices assume compatible positive dimensions, independent piece prices, and no cut fee. Monitor cubic chain planning time, table memory and actual processing/cutting costs; alternative cost models or oversized instances can change the choice.

Ranked whole-engine failure modes:

1. Stale or incomplete road data can invalidate an otherwise correct trip.
2. Large nW, ab or matrix-chain sizes can exhaust planning time or memory.
3. Real travel, rescue or cut costs can differ from the independent static objectives, making the optimized plan inappropriate even when it is mathematically correct.

## Verification and limitations

31 tests pass, including random exhaustive G references, all 20 tier-S drum claims, small matrix-chain references, calendar integration and all four original traps. Four source mutants are detected. `results/tests_latest.txt`, `fault_injection.json` and `pipeline_run.txt` retain the evidence. Campaigns show every chosen-module decision and constraint check for 35 days. `report.pdf` contains the complete requirement mapping, explanations, pseudocode, measurements, selection record and references.

The data version is `local-phase1-seed11`: 20 S, 20 M, 6 L and 4 X cases. The report uses the current regenerated workbook whose checksum is saved in its environment record. The preserved submitted workbook has identical table values; Excel archive metadata can change byte hashes. Evaluation on the official merged master, the missing proposal PDF, per-member contributions and the required repository history remain group responsibilities. No stock depletion, expiry rule, multiple rescue teams or uncertain travel model is added. The tactical dashboard is a separate adapter and frontend; it leaves the algorithm pipeline intact.

## Tactical dashboard startup

Run `./start_ui.sh` from the project root. It starts the FastAPI adapter on `http://127.0.0.1:8000` and Vite on `http://127.0.0.1:5173`; Ctrl+C stops both. Requires Python 3.12+, Node.js 22+ and npm. The launcher reuses a suitable Python environment or creates `.venv-ui`, and installs frontend dependencies with `npm ci` on first launch. Set `PYTHON_BIN` to choose an interpreter. Internet access is needed for the first dependency installation, then fonts, terrain, portraits and audio are local.

For separate terminals:

```sh
python -m pip install -r api/requirements.txt
python -m uvicorn api.server:app --host 127.0.0.1 --port 8000
# In another terminal:
cd frontend
npm ci
npm run dev
```

`./run.sh` and `./run.sh --full` retain their original behavior. They generate/validate the workbook, test and execute campaigns; the UI never writes to the workbook or core modules. The bridge imports the existing loader and A/B/C/E/G solvers, calls the existing coordinator, and checks independently instrumented A/B/C calls against its outputs. Case responses are cached against the workbook identity. Measurements in the HUD are individual instrumented calls; the lab reads the existing 450 retained experiment runs, 18 growth fits and four mutation results. CORS permits only local Vite origins by default; set `LIFELINE_ORIGINS` for a different host. This local development server has no authentication and should stay on loopback.

Build and verify:

```sh
python -m unittest api.test_adapter -v
cd frontend
npm test
npm run build
npm run preview
```

The eight bundled offline sectors are 11-00, 11-04, 11-20, 11-40 and 11-46 through 11-49. All 50 sectors are listed; the other 42 require the Python service. The offline bundle contains actual saved solver results plus benchmark artifacts, not generated client-side solutions. Regenerate it after changing the workbook or benchmarks with `python -m api.server --export-fallback` from the project root, then rebuild the frontend. The bundle intentionally retains every KMP match position and is about 16 MB uncompressed; serve static production files with HTTP compression. The API applies gzip automatically.

The dashboard follows three steps:

1. **Mission overview:** choose the active scenario, inspect the four summary cards, and select a day in the campaign strip. Green indicates an open route, red indicates a blocked route, and amber highlights road closures. Play advances the day strip and animates the convoy; it is a simulation, not a real dispatch.
2. **Edit scenario data:** change truck capacity, individual crate weights/base values, or road travel times. Search and pagination keep large cases manageable. **Apply & recalculate** calls the existing Python solvers for all seven days. Inputs are session-only and do not overwrite the workbook. Switching views retains the draft; switching scenarios clears it. **Reset draft** discards pending edits; **Restore original inputs** reloads the workbook case after a custom run. Export results downloads the currently applied simulation as JSON.
3. **Review results:** inspect Supplies & schedule or Routes & systems. Optimized uses the exact algorithms, Baseline uses the comparison algorithms, and Compare shows optimized results with baseline differences.

Orbit the 3D scene by dragging, zoom by scrolling, and pan by right-dragging. Camera presets (keys 1–4) include overview, depot, convoy follow, and top view; the reset button restores overview even after manual orbit. Mint lines show the optimized route, amber dashed lines show the baseline, and red dashed links show closures. Blue buildings are hospitals and amber tents are shelters. Depot and destination labels remain visible when another node is selected. Click a node for its type, reachability and risk penalty. Rendering quality can be reduced independently. Roads are terrain-following asphalt strips with shoulders and lane markings. Route context is the default presentation: it preserves all route links and prioritizes nearby roads around the depot, destination and selected location (up to 180 contextual roads, unless the routes themselves need more). All roads restores the entire visual network; this filter never changes solver inputs. Location labels are compact, fixed screen-size annotations and can be hidden with the Location labels checkbox. Hospitals have roofs, windows, entrances and medical signs; shelters use canvas tent models; junctions use small paved markers; the convoy has a cab, cargo bed, windows and wheels.

Custom calculations require the local API, including when editing an offline snapshot. Invalid inputs remain in the editor with an error; they never fall back to unrelated saved results. The POST `/api/simulate/{case_id}` accepts capacity plus crate and road overrides, validates whole positive numbers and known IDs, and isolates custom calculations from the original dataset and cache. Interactive capacity is capped at 10,000 kg and capacity × crate count at 5,000,000 to bound exact knapsack work. Original Tier S claim verification is not applied to custom inputs.

The workspace uses fluid text/control sizes and all available screen width, including large external monitors. **Expand map** opens a viewport-filling map with day selection and playback controls. **Exit large view** or Escape restores the dashboard; keyboard focus stays inside the expanded view until it closes.

Open **Music off** in the header, then press **Enable music & sound**. The original procedural soundtrack plays independently of campaign playback. Choose Ambient (gentle melody/chords), Cinematic (convoy rhythm) or Focus (a steady working soundtrack), adjust music volume, and independently toggle interface effects. Volume, style and effects preferences are remembered locally; audio requires an explicit enable click on each visit and fades out while the tab is in the background. Oscillators, gain envelopes and a limiter are synthesized locally with Web Audio; no external audio/model assets are downloaded. Audio resources and scheduler are cleaned up when the dashboard unmounts.

`trip_made` describes a loading trip and is false on Day 7 as requested. `route_reachable` preserves the coordinator’s actual Day 7 evacuation result, and `loading_allowed` controls the empty manifest. Tier S verification covers the four selected-module claim fields on the original base case; daily multipliers are checked by the coordinator, not compared to base claims. Terrain, flood elevation and convoy motion illustrate the real graph and closures; they are not surveyed coordinates or hydraulic predictions.

The scene uses worker-based deterministic graph layout, instanced structures, batched roads, bounded labels/particles and adaptive resolution/postprocessing. Auto quality drops costly effects under sustained frame pressure; Eco uses DPR 1. A 60 FPS target depends on GPU, browser, resolution and sector size and is not guaranteed. The live FPS/draw-call counter makes this visible. In a browser without WebGL, all decision panels remain usable.

The original dashboard verification (before the navigation/data-editor redesign) is recorded in `results/dashboard/verification.json`: 31 original tests, six adapter tests, eight frontend tests, all 50 sectors (350 days), both unchanged pipeline commands, and launcher startup/shutdown checks passed. A desktop Chrome observation reached 60 FPS on 11-00; this is not a sustained or cross-device guarantee.
