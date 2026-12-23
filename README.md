# Math Studio

**Part of the Student Learning Platform**  
**Project developer:** Professor Mustafa Rahim Fandi  
**Developer blog:** https://mustafa211r.github.io/

## Project goal

Math Studio is an interactive mathematics learning and problem-solving environment. Its goal is to help students understand mathematical ideas by combining editable mathematical notation, step-by-step explanations, symbolic and numeric computation, graphing, geometry, and a beginner-friendly programming language in one workspace. Students can experiment with variables, write reusable functions, explore conditions and loops, visualize mathematical relationships, and follow how values change during program execution. The interface is designed to support learning on desktop, tablet, and especially mobile devices.

## Main capabilities

- Editable mathematical symbols and nested equation structures, including powers, roots, fractions, parentheses, variable-size matrices, and recursively editable multidimensional tensors.
- A JetBrains Mono source editor with mathematical preview, autocomplete, diagnostics, undo/redo, and explicit evaluation controls.
- Math-language programming with `if / else if / else`, `for`, `while`, `do / while`, `func`, `return`, lists, imports, and the built-in `math` namespace.
- Loop and conditional execution tracing. The Results panel shows the final summary for each control statement; select **Trace** to expand iteration-by-iteration variable snapshots and the branch taken. Trace capture keeps up to 1,000 snapshots per control statement, preserving the latest snapshot so the final variable state remains visible.
- 2D graphing and geometry, 3D geometry, variable inspection, diagnostics, and a terminal.
- Configurable worksheet print/PDF output: A4 or Letter, portrait or landscape, optional line numbers, and results before each line, in a results section at the end, or hidden.
- Responsive drawing and graph workspaces with touch-friendly controls, safe-area support, and an expanded graph panel on phones.

## Image processing and analysis

The Image Lab includes color and 16-bit image workflows, ROI-linked image/matrix editing, zoom and resize controls, matrix import/export, and a step-by-step convolution walkthrough. The Analysis Lab adds comparative noise removal (Gaussian, Median, Bilateral, Wiener, and an explicitly documented fast Non-local Means approximation), MSE/PSNR/SSIM/time reporting, a 3D image surface, pixel inspection, RGB/HSV/HSL/YCbCr/Lab conversion, translation image registration, classical connected-component object detection, and segmentation. Heavy analysis runs in `public/image-analysis.worker.js` to keep the interface responsive.

Implementation notes, formulas, assumptions, and current limitations are documented in [`IMPLEMENTATION/IMAGE_ANALYSIS_LAB.md`](IMPLEMENTATION/IMAGE_ANALYSIS_LAB.md). Run the worker smoke tests with `npm run test:image-analysis`.

## Math language example

```text
x = 0
for (i = 1; i <= 5; i++) {
  x = x + i
}

if (x = 15) {
  message = 1
} else {
  message = 0
}

func square(n) {
  return math.pow(n, 2)
}
answer = square(x)
values = (1, 2, 3, 4)
import "helpers.ms"
```

The Results panel lists the final loop/conditional outcome. Use the **Trace** control on a control-statement result to inspect each iteration or branch and the values of variables captured at that point. Each control statement keeps up to 1,000 trace snapshots; when a loop exceeds that limit, the latest snapshot is retained so the final state is still shown. This does not change the loop execution safety limit.

## Matrices and multidimensional tensors

Math Studio preserves the full shape of nested arrays instead of forcing every value into a fixed 2×2 or 3×3 grid. It supports vectors, rectangular matrices with arbitrary row and column counts, uneven/ragged rows for data display, and recursively nested 3D, 4D, and higher-rank tensors. Every nested cell remains editable in the visual equation editor.

```text
# Rectangular 3×4 matrix
M = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]

# 3D tensor: 2 slices, each a 2×3 matrix
T3 = [[[1, 2, 3], [4, 5, 6]], [[7, 8, 9], [10, 11, 12]]]

# 4D tensor: 2 groups of 2×2×2 blocks
T4 = [[[[1, 2], [3, 4]], [[5, 6], [7, 8]]], [[[9, 10], [11, 12]], [[13, 14], [15, 16]]]]

# Zero-based indexing works one dimension at a time or in a single chain
x4 = T3[0][0][0]       # 1
layer0 = T3[0]         # [[1, 2, 3], [4, 5, 6]]
row0 = layer0[0]       # [1, 2, 3]
element = row0[0]      # 1
```

Chained tensor indexing is evaluated sequentially, matching JavaScript array semantics. Each bracket selects exactly one dimension; selecting the first dimension of a 3D tensor returns a 2D slice, and selecting the next dimension returns a row. The index vector accepts literal or variable-based non-negative integer indexes.

Two-dimensional rectangular values display as standard matrices. Three-dimensional values display as a sequence of matrix slices, and higher ranks nest those slices recursively. Uneven rows retain their original lengths rather than silently adding or dropping cells. The same recursive shape is retained in the equation editor, worksheet results, and nested cell editing.

## Printing a worksheet

Open **Worksheet Preview & Print** from the toolbar or Run panel. Configure orientation, paper size, line numbers, and result placement, then choose **Print / PDF**. The result-placement modes are:

1. **Before each line** – show the evaluated result immediately before its source line.
2. **Results list at bottom** – print the worksheet source first, followed by a consolidated results list that continues naturally onto additional pages when needed.
3. **No results** – print only the worksheet source. Project details and application controls are excluded from the printed sheet. Source lines retain their original text, including comments and Arabic text, in a left-to-right JetBrains Mono code layout. Warning, information, and error markers are included beside the corresponding lines.

## Mobile graphing

On phones, opening the Graph panel expands the bottom workspace to use more of the available viewport. The graph toolbar wraps into touch-sized controls, the plotting surface supports pointer gestures without scrolling the page, and the canvas resizes to its container.

## Run locally

**Prerequisite:** Node.js compatible with the installed Vite version.

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run lint
npm run build
```


## Subscripted sequence variables

Math Studio treats a non-reserved subscripted identifier such as `x_i` or `x_3` as a sequence element, not as a single scalar name. The sequence (`x`) and its index (`i`) are resolved independently. Sequence subscripts use mathematical one-based indexing (`x_1` is the first item), while explicit bracket indexing remains zero-based (`x[0]`).

```ms
x = [10, 20, 30]
i = 2
value = x_i       // 20; x and i are separate variables
x_i = 25          // updates the second item of x
nextValue = x_3   // 30
```

The editor's Mathematical/Word View and worksheet renderer display these identifiers with a real mathematical subscript (`x_{i}`), not as a superscript (`x^i`) or a literal single token. Autocomplete after the underscore offers index variables (for example, `i` or `n`) separately from the base variable. Built-in constants with underscores (for example `h_p`, `k_B`, `N_A`, and `SQRT1_2`) retain their existing meanings.

## C++-style arrays, mathematical sequences, and dictionaries

Math Studio supports fixed-size array declarations, zero-based indexing, and array element updates:

```ms
# Allocate an array with 20 elements (initialized to 0)
x(20)
x[0] = 30
x[19] = 50
first = x[0]
last = x[19]

# A list literal creates an array with its literal length
values = [30, 40, 50]
second = values[1]       # 40; bracket indexing is zero-based
values[2] = 55
```

`x(20)` declares an array with 20 slots. `x[20]` reads the element at index 20; because indexing follows C++/JavaScript zero-based rules, index 20 is the 21st slot and is out of range in an array of length 20. The valid indexes for `x(20)` are `0` through `19`.

### Mathematical sequence subscripts

A single underscore is reserved for mathematical sequence notation: `x_i` means “the term of sequence `x` at index `i`”. It is displayed in Word View as a real subscript, `xᵢ` / `x_{i}`, and is not a separate identifier. The index is resolved as an independent variable. `x__i` (double underscore) remains an ordinary programming identifier. Sequence subscripts are one-based (`x_1` is the first term), while bracket indexes remain zero-based (`x[0]` is the first element).

```ms
y = 1
for (i = 0; i <= 5; i = i + 1) {
  y_i
}
```

The zero counter has no one-based sequence term, so it is omitted from the term output. The trace displays `y_1`, `y_2`, `y_3`, `y_4`, and `y_5` with each iteration's value and the current loop counter. When the sequence base is a scalar, it is treated as a constant sequence; when it is an array, the subscript selects the corresponding term.

### Array iteration and trace output

```ms
x = [10, 20, 30]
for (i = 0; i <= 2; i = i + 1) {
  x[i]
}
```

The loop trace records the current `i`, the concrete element access (`x[0]`, `x[1]`, `x[2]`), and its result (`10`, `20`, `30`) instead of retaining only the last value. The original worksheet source remains `x[i]`; only the trace expands the current index. Nested loops have independent loop counters and trace entries. `break` exits the nearest loop, and `continue` skips to the next iteration (including the `for` update expression).

### Dictionaries

Dictionaries use `{ key: value }` entries. Keys may be bare identifiers or quoted strings; entries may be separated by commas or line breaks. Read or update entries using dot or bracket notation:

```ms
student = {
  name: "Ada",
  grade: 95,
  active: 1
}

student.name
student["grade"] = 98
result = student.grade
```

Dictionary values may themselves be arrays or dictionaries, and nested keys can be accessed through chained dot/bracket indexing.

## Equation evaluation and free variables

Math Studio distinguishes assignments from equations. A simple identifier target such as `x = 5` assigns a value. A relation with an expression on the left, such as `x + y = 2`, is evaluated as an equation.

- If all symbols are defined, both sides are compared and the result is `True` or `False`.
- If exactly one free variable remains, Math Studio attempts to solve for it.
- If multiple free variables remain, Math Studio shows the symbolic residual `lhs - rhs = 0` with an amber unresolved warning. It does not display the right-hand side as a numeric result.
- Numeric coefficient juxtaposition is normalized explicitly: `3 z + 5 CB` becomes `3*z + 5*CB`. Multi-letter names such as `CB` remain one identifier; they are not split into individual letters. Recognized unit expressions such as `5 kg` are preserved.

For example, `3 z + 5 CB = 8` remains unresolved while `z` and `CB` are free; its residual is shown instead of a misleading `= 8` result badge. Define the symbols or use a solver operation when a particular variable should be isolated.


## Equation evaluation and free variables

Math Studio distinguishes assignments from equations. A simple left-hand assignment such as `x = 5` assigns a value. A relation such as `x + y = 2` is treated as an equation, not as a MathJS assignment. If it contains free variables and cannot be solved uniquely, the Results panel shows an amber unresolved state and a symbolic residual in the form `expression = 0`; it never echoes the right-hand literal as a numeric result. Equations whose variables are all defined are checked for truth, and equations with one free variable are passed to the equation solver.

Implicit coefficient multiplication is supported for numeric coefficients (`3 z` becomes `3*z`, `5 CB` becomes `5*CB`). Multi-letter identifiers such as `CB` stay atomic and are diagnosed as unbound if not defined; recognized unit expressions such as `5 kg` remain units.


## Symbolic expressions and unbound variables

Normal expression evaluation never assigns an implicit numeric value to an undeclared variable. If an expression contains free symbols, Math Studio simplifies it symbolically and marks the result as unresolved (amber) instead of producing a numeric result. Examples:

```ms
x + x   # 2*x (symbolic)
x + 2   # x + 2 (symbolic)
x + y   # x + y (symbolic)
```

Define the variables first when a numeric result is intended:

```ms
x = 1
y = 1
x + y   # 2
```

Assignments with an unbound right-hand-side symbol are not committed; they are shown symbolically with a warning until the missing variables are defined. Equations and inequalities remain separate: one-variable equations or linear inequalities may be solved symbolically, while underdetermined relations remain unresolved.


## Mathematical functions, differential equations, and mobile controls

Math Studio includes built-in functions for summation and common descriptive statistics:

- `sum([10, 20, 30])` and `sum(k^2, k, 1, 5)`
- `prod(k, k, 1, 5)`
- `mean`, `median`, `mode`, `variance`, `std`, `quantile`, `min`, `max`, and `cumsum`
- `diff`, `integrate`, and `lim`

The Symbols & Equations window and the Symbols sidebar include a **Math Functions** reference. Each function has an information control that opens a mathematical example, syntax, and an insertable usage example.

### Differential equations

Use `dsolve(equation, dependentVariable, independentVariable)`. The current solver supports a bounded subset: first-order linear equations with constant coefficients and supported constant/polynomial forcing, plus second-order homogeneous linear equations with constant coefficients. Examples:

```ms
# First-order linear ODE
dsolve(diff(y, x) + 2*y = 0, y, x)

# Second-order homogeneous ODE
 dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)
```

Unsupported ODE forms return a diagnostic instead of an invented solution.

### Operators

The symbol palette and mobile editor toolbar provide `+`, `-`, and `=` insertions, alongside multiplication, division, inequality, and comparison operators.

### Phone layout

On phone-sized screens, editor actions (Undo, Redo, Copy, Cut, Paste, Comment, Run, and operator insertion) are placed in a horizontally scrollable bottom toolbar. Results, Graph, Steps, Drawing, and other output tabs open in a full-height right-side panel. The left activity rail remains available for workspace navigation. The title bar reserves top safe-area space and the viewport metadata uses `viewport-fit=cover` to avoid device status-bar overlap.


## Mathematical output, inline graphing, and print (v15)

- Math View remains the normal worksheet presentation. Print preview defaults to **Mathematical formatting** and uses the evaluator's textbook LaTeX representation for symbols, functions, roots, sums, products, derivatives, integrals, and equations. Turn off **Mathematical formatting** only when a literal source-code printout is required.
- The editor restores inline visual artifacts below the source editor. A line such as `y = x^2` automatically creates a 2D plot; an optional range is supported as `y = x^2, x = -5..5`. A line such as `z = x^2 + y^2` creates a 3D surface.
- Coordinate declarations can be typed directly: `A = (2, 3)` creates a 2D point, while `P = (1, 2, 3)` creates a 3D vector from the origin. Existing geometry commands such as `point(...)`, `circle(...)`, `sphere3d(...)`, and `surface3d(...)` remain available.
- Graph and geometry cards are part of the worksheet/editor content, not detached from the mathematical result. They appear below the editor on mobile and resize to the available screen width. The print preview includes these graph/geometry artifacts alongside their mathematical source representation.
- Print preview offers A4/Letter, portrait/landscape, line numbers, result placement, and a **Mathematical formatting** toggle. Graphs and geometric figures are included regardless of whether result badges are shown before each line, at the bottom, or hidden.


## Fixes and additions (v16)

- **Fixed:** `=` inside a function call is no longer mistaken for a top-level equation. `solve(x^2-5x+6=0, x)` and the documented `dsolve(diff(y, x) + 2*y = 0, y, x)` now work from the worksheet.
- **Added:** function-form `solve(equation, var)` alongside the existing `solve equation` syntax.
- **Added:** compound assignment `+=`, `-=`, `*=`, `/=`, `^=` for variables and array items, including `for (i = 1; i <= 4; i += 1)` loop updates.
- **Added:** percentage phrases: `15% of 80` -> `12` (Arabic `من` also accepted).
- **Fixed:** `5 kg + 300 g` is now read as grams; `g` stays gravity when no other mass unit is on the line.
- **Fixed:** three TypeScript errors (`npm run lint` is clean). Install with `npm install --legacy-peer-deps` (vite 8 / esbuild peer conflict).

### Printing fixes (v16)

- Rows, math lines, diagnostics and graph cards use `break-inside: avoid`, so cards no longer split across pages.
- **Combine geometry in one scene** (on by default): consecutive 2D geometry lines (points, segments, lines, vectors) are drawn on one shared coordinate canvas. The graph card now draws every shape, not only the first.
- Point captions appear once, on the canvas (`B(6, 7)`); the duplicate text summary under geometry cards is removed.
- A banner warns when a symbol (e.g. `B`) is redefined with a different value in the same worksheet.
- Print cards use a light paper palette, are resized to the printable width just before printing, and the dark app background no longer prints.
- Tip shown in the preview: turn off "Headers and footers" and turn on "Background graphics" in the browser print dialog.


## Extended functions (v16): ML, statistics, economics, text, cryptography, CSV

All are available in worksheets without imports (`src/engine/dataFunctions.ts`). Invalid input raises an explicit error; nothing is silently clipped, truncated or range-limited.

| Area | Functions |
| --- | --- |
| Activations | `sigmoid relu leaky_relu elu gelu softmax` (element-wise over lists/matrices) |
| Losses | `mse mae huber cross_entropy bce` |
| ML utilities | `normalize` (min-max), `standardize`/`zscore` (population), `train_test_split(data, ratio, seed)`, `confusion_matrix` (rows = actual, columns = predicted), `accuracy precision recall f1`, `linear_fit ridge_fit ols_summary`, `kmeans(points, k)`, `training_trace(x, y, lr, epochs)` (alias `loss_curve`) returning `epoch`/`loss` series |
| Statistics | `covariance corr percentile(v, 0..100) moving_avg ewma dropna fillna(v, "mean"/"median"/"forward"/number) pdf cdf` (normal, uniform, exponential, poisson) |
| Economics | `pv fv pmt` (spreadsheet sign convention), `npv(rate, flows)` (first flow at t=0), `irr cagr annuity elasticity roi break_even CPI_index gini lorenz_points` |
| Text | `len lower upper trim split join substr replace contains starts_with ends_with regex_match tokenize word_freq tfidf_vec` (Unicode/Arabic safe) |
| Classical ciphers (educational, NOT secure) | `caesar_* vigenere_* affine_* rail_fence_* xor_cipher/xor_decipher` |
| Encoding / hashing | `base64_encode/decode hex_encode/decode sha256 sha512 hmac_sha256`, plus `mod_pow mod_inverse` for RSA-style exercises |
| CSV | `to_csv(table, delimiter, bom)` (RFC 4180 quoting, optional UTF-8 BOM for Arabic Excel), `parse_csv(text, delimiter)`; `parseCsv`/`toCsv` are also exported for UI code |

```ms
x = [1, 2, 3, 4]
y = [2.1, 3.9, 6.2, 7.8]
linear_fit(x, y)
npv(0.1, [-100, 60, 60])
sha256("abc")
caesar_encrypt("Hello", 3)
```

The items that were pending in the first pass are now implemented; see the next section.


## Data Lab, symbolic tools, image and crypto additions (v16)

**New dependencies:** `@noble/hashes` (BLAKE3) and `@noble/ciphers` (synchronous AES-GCM). `.xlsx` files are written by `src/utils/dataTable.ts` on top of the existing `jszip`, so no spreadsheet library was added. Install with `npm install --legacy-peer-deps`.

**Bottom panel → "Data Lab / مختبر البيانات"** (all processing is local; nothing is uploaded)
- **Table:** open any matrix/list/list-of-dictionaries variable (or a dictionary of equal-length columns such as `training_trace` output) or import a CSV (delimiter choice, quoted fields, blanks kept as missing). Sort, filter, edit cells, column statistics, 100-row pages (all rows stay in the table; pagination is display only). Export CSV (optional UTF-8 BOM for Arabic Excel) or a three-sheet `.xlsx` (Data, Summary Stats, Metadata). "Insert in worksheet" writes `name = [[...]]` back into the editor.
- **Charts:** scatter with trendline, residuals, histogram, QQ, loss/training curves (several series), confusion-matrix heatmap. Axis ranges always come from the data; PNG export.
- **Image:** PNG/JPEG/WebP to a grayscale H×W matrix or three RGB matrices, optional resize, channel summary to CSV/XLSX, and "render a matrix variable as an image" with PNG export. Large images show a warning instead of being clipped.
- **Crypto:** AES-256-GCM and RSA-OAEP-2048 with the browser Web Crypto API (random keys/IVs, kept in memory only) and SHA-2 hashing cross-checked against the worksheet functions.

**Worksheet functions added:** `blake3`, `aes_gcm_encrypt/aes_gcm_decrypt` (key = SHA-256(passphrase), demo only), `rsa_keygen_demo(p, q)`, `rsa_encrypt_demo`, `rsa_decrypt_demo` (toy sizes, n < 2^26), image/matrix helpers `crop resize flip threshold normalize_matrix convolution2d edge_sobel histogram`.

**Symbolic commands with steps (EN/AR):**

```ms
gauss([[2,1,-1],[-3,-1,2],[-2,1,2]], [8,-11,-3])   // exact fractions; reports unique / infinite (parametric) / no solution
partfrac(x+3, x^2-1, x)                             // repeated and irreducible-quadratic factors; improper fractions divided first
taylor(sin(x), x, 0, 5)      maclaurin(exp(x), x, 4)
polygcd(x^2-1, x^2+2x+1, x)  polylcm(x^2-1, x^2+2x+1, x)
```

Closed forms that cannot be produced raise an explicit error instead of a guess (singular systems are classified, undefined derivatives at the expansion point, unreliable denominator factoring, irrational matrix entries in `gauss`).

**Large data:** `min`, `max` and all new statistics avoid `Math.max(...array)` (which crashes around 100k elements), so tables and vectors are not limited by row count.

Still not included: eigenvalue/symbolic determinant helpers, Hill/Playfair cipher step traces, `.xlsx` import.

## MS → JavaScript bridge policy

The default local/educational build uses `workspace-direct` mode. An `.ms` worksheet can call named synchronous function exports from any relative `.js` or `.mjs` file inside the current workspace, for example:

```text
import js "./helpers.js" as helpers
answer = helpers.add(2, 40)
```

No entry in `javascriptBridgeManifest.ts` or `ms-js-bridge.json` is required in this mode. Only named functions are callable; constants and classes are not bridged directly, so wrap class behavior in an exported function. Promise/thenable returns are rejected by the synchronous bridge. JavaScript cannot call back into Math Studio.

For published/classroom builds, set `VITE_MS_JS_BRIDGE_POLICY=strict-manifest` before building. Strict mode allows only the named exports in the host-owned `src/data/javascriptBridgeManifest.ts`. The workspace JSON file is documentation only and cannot grant bridge access. Relative paths cannot escape the workspace, remote imports are blocked, and JS package imports remain build-time allowlisted.
