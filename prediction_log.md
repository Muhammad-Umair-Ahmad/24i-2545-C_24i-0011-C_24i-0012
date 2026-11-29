# Prediction log

Selected modules: A, B, C, E and G. This round supersedes the earlier emergency-queue scope.

## Round 1 recorded 2026-11-28T10:59:57+05:00

Predictions were written before measurements. GitHub and commits are handled by the group; this round has no pre-run prediction commit. The file hash is saved as timing evidence, which does not replace the required commit history.

### cargo

Expected winner: Lifeline Ratio Load. Greedy/exact runtime ratio <=0.50 at n=256; tolerance +0.25. DP visits nW cells with W proportional to n.

### routes

Expected winner: Lifeline Level Route. BFS/Dijkstra runtime ratio <=0.80 at V=512; tolerance +0.25. Both construct sorted adjacency and explore; Dijkstra also maintains a heap.

### windows

Expected winner: Lifeline Finish Windows. Greedy/weighted runtime ratio <=0.80 at n=1024; tolerance +0.25. Both sort, but weighted scheduling also searches predecessors.

### chain

Expected winner: Lifeline Left Fold. Left-fold/DP runtime ratio <=0.10 at n=128; tolerance +0.10. DP evaluates cubic split choices; a left fold evaluates only n-1 products.

### cuts

Expected winner: Lifeline Ratio Cuts. Ratio/DP runtime ratio <=0.25 at L=256; tolerance +0.15. Prefix best-ratio preprocessing is linear, while exact cutting evaluates L(L+1)/2 candidates.

### search

Expected winner: Lifeline KMP Radio. KMP/naive runtime ratio <=1.50 at n=4096; tolerance +0.50. Random mismatch usually stops naive immediately, so KMP may have little advantage.

### near_miss

Expected winner: Lifeline KMP Radio. KMP/naive runtime ratio <=0.40 at n=4096; tolerance +0.20. Repeated prefixes trigger forty comparisons per naive offset.

### edit

Expected winner: Lifeline Compact Edit. Compact/full runtime ratio <=1.50 at a=b=256; tolerance +0.50; compact/full peak memory <=0.60 with tolerance +0.25. Both fill ab cells.

### compression

Expected winner: Lifeline Heap Huffman. Heap/list runtime ratio <=1.50 at n=8192; tolerance +0.50. The alphabet has <=38 symbols, so log scan dominates either merge method.


## Round 1 observed 2026-11-28T11:00:04+05:00

- cargo, largest size 256: predicted/other time ratio 0.022; target 0.50; relative error to numerical target 95.7%. Capacity grows with pooled weight; DP table work dominates.
- routes, largest size 512: predicted/other time ratio 0.503; target 0.80; relative error to numerical target 37.2%. Sorted adjacency construction and compulsory reachability BFS are shared overheads.
- windows, largest size 1024: predicted/other time ratio 0.689; target 0.80; relative error to numerical target 13.9%. Sorting dominates both; predecessor search adds overhead to weighted selection.
- chain, largest size 128: predicted/other time ratio 0.002; target 0.10; relative error to numerical target 98.5%. The cubic interval DP optimizes every split; the linear left fold sacrifices optimality.
- cuts, largest size 256: predicted/other time ratio 0.025; target 0.25; relative error to numerical target 89.9%. The linear ratio heuristic is cheap but can miss a better composition of pieces.
- search, largest size 4096: predicted/other time ratio 0.610; target 1.50; relative error to numerical target 59.3%. Ordinary mismatches are cheap; KMP prefix bookkeeping can cost more than it saves.
- near_miss, largest size 4096: predicted/other time ratio 0.080; target 0.40; relative error to numerical target 79.9%. Near misses force repeated scans in the naive method.
- edit, largest size 256: predicted/other time ratio 1.268; target 1.50; relative error to numerical target 15.5%. Both compute the same cells; compact storage primarily saves memory, not necessarily time.
- compression, largest size 8192: predicted/other time ratio 0.951; target 1.50; relative error to numerical target 36.6%. The alphabet is bounded, so frequency counting and payload creation dominate merging.
