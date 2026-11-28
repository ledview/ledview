# LedView Hardware & Electrical Calculation Reference (v1.0)

Every build estimate computed by `src/lib/hardware/` (`build.ts`, `distribution.ts`, `controllers.ts`, `lighting.ts`, `src/lib/geometry/arcMath.ts`) is deterministic and reproduced independently by `scripts/crosscheck.py` (`npm run crosscheck`).

## 1. Cabinet Snapping & Active Dimensions

Given target screen dimensions $W_{\text{target}}, H_{\text{target}}$ in mm and cabinet dimensions $c_w, c_h$ in mm:

- $\text{cols} = \max(1, \text{round}(W_{\text{target}} / c_w))$
- $\text{rows} = \max(1, \text{round}(H_{\text{target}} / c_h))$
- Custom polygonal shapes evaluate the cabinet grid across the bounding rectangle and include only cabinets whose center falls inside the polygon; area and cabinet count never exceed the bounding box.
- Buildable dimensions: $W = \text{cols} \times c_w$, $H = \text{rows} \times c_h$
- Active area ($m^2$): $A = (N_{\text{cabs}} \times c_w \times c_h) / 1{,}000{,}000$
- Active area ($\text{sq ft}$): $A \times 10.7639104167$

## 2. Cylindrical Curve & Angle Per Cabinet

For curved screens (`arc` / `curved`) with chord width $W$ and radius $R$ ($2R \ge W$):

- Central angle: $\theta = 2 \arcsin\left(\frac{W}{2R}\right)$ radians
- Sagitta (curve depth): $s = R - \sqrt{R^2 - (W/2)^2}$
- Arc length: $L = R \theta$
- Angle per cabinet: $\theta / \text{cols}$

## 3. Native Pixel Resolution

- Each active cabinet contributes $p_w \times p_h$ pixels (rounded or from catalog `cabinetPx`):
- $P_W = \text{cols} \times p_w$, $P_H = \text{rows} \times p_h$
- Total pixels: $P_{\text{total}} = N_{\text{cabs}} \times p_w \times p_h$

## 4. Power Load, Operating Brightness & 3-Phase Balancing

- Peak power (kW): $P_{\max} = \frac{N_{\text{cabs}} \times P_{\text{cab,max}}}{1000}$
- Typical power factor scales linearly with operating brightness fraction $b \in [0, 1.2]$:
  $$P_{\text{typ}} = \frac{N_{\text{cabs}} \times P_{\text{cab,typ}}}{1000} \times \frac{\text{operatingBrightnessPct}}{\text{ratedBrightnessPctOrDefault}}$$
- Single-phase circuit capacity:
  $$C_{\text{circuit}} = V_{\text{mains}} \times I_{\text{breaker}} \times \text{margin}$$
  Default: $230\text{ V} \times 16\text{ A} \times 0.8 = 2944\text{ W}$ per circuit.
- Physical serpentine circuits fill contiguous runs strictly below $C_{\text{circuit}}$, assigning phase **R, Y, B** across runs (`R/Y/B`) and reporting phase imbalance %.

## 5. Data Port Routing & Controllers

- Receiving cards: $1$ per cabinet (assumed rule-of-thumb unless overridden).
- Each RJ45 data chain fills row-by-row strictly within:
  1. Port pixel capacity ($650{,}000$ px default, editable per controller), AND
  2. Product `maxCabinetsPerChain` when defined.
- Controllers needed: $\lceil N_{\text{ports}} / \text{portsPerController} \rceil$.

## 6. Spares & BOM Rules

- Spare cabinets: $\max(1, \lceil N_{\text{cabs}} \times \frac{\text{sparePct}}{100} \rceil)$ (default $2\%$, min $1$).
- Main cables match active port/circuit runs; jumper cables match $(N_{\text{cabs}} - N_{\text{runs}})$. Any accessory absent from a product datasheet is tagged **`assumed`**.

## 7. Pricing & Customer Cost Stripping

- Dealer estimates can compute pricing `per cabinet`, `per sq ft`, or `per m²`, plus structure %, installation %, controller hardware, spares, and editable GST/VAT rate (default $18\%$, marked `"confirm with your accountant"`).
- `stripCostFields` recursively deletes all unit prices, subtotals, tax fields, currency tags, and totals on the server before storing or serving public `/share/*` links.
