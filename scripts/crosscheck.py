import json
import math
import sys

SQFT_PER_SQM = 10.7639104167


def py_compute_build(cfg):
    prod = cfg["product"]
    cab_w = max(1.0, float(prod["cabinetMm"]["w"]))
    cab_h = max(1.0, float(prod["cabinetMm"]["h"]))
    px_w = int(prod["cabinetPx"]["w"])
    px_h = int(prod["cabinetPx"]["h"])

    target_w = float(cfg["targetWidthMm"])
    target_h = float(cfg["targetHeightMm"])

    # Note: JS Math.round(x) rounds half toward +infinity (Math.floor(x + 0.5)) for positive numbers
    cols = max(1, math.floor(target_w / cab_w + 0.5))
    rows = max(1, math.floor(target_h / cab_h + 0.5))

    buildable_w = round(cols * cab_w, 2)
    buildable_h = round(rows * cab_h, 2)
    cab_count = cols * rows
    area_m2 = round((cab_count * cab_w * cab_h) / 1_000_000.0, 4)

    res_w = cols * px_w
    res_h = rows * px_h
    total_pixels = cab_count * px_w * px_h

    bright_pct = max(10.0, min(160.0, float(cfg.get("operatingBrightnessPct", 100.0))))
    exp = max(0.2, min(2.5, float(cfg.get("brightnessPowerExponent", 1.0))))
    bright_factor = round(max(0.1, min(1.5, (bright_pct / 100.0) ** exp)), 4)

    max_w_per_cab = float(prod["maxWattsPerCabinet"])
    avg_pf = float(prod["avgPowerFactor"])
    max_watts = round(cab_count * max_w_per_cab, 1)
    max_kw = round(max_watts / 1000.0, 3)
    typ_watts = round(max_watts * avg_pf * bright_factor, 1)
    typ_kw = round(typ_watts / 1000.0, 3)

    volts = float(cfg.get("mainsVoltage", 230))
    amps = float(cfg.get("circuitAmps", 16))
    margin = float(cfg.get("designMargin", 0.8))
    circuit_cap = max(1.0, volts * amps * margin)
    circuits = max(1, math.ceil(max_watts / circuit_cap))
    heat_max = math.floor(max_watts * 3.412 + 0.5)

    # Physical serpentine power circuit assignment
    ordered = []
    for r in range(rows):
        row_cols = list(range(cols))
        if r % 2 == 1:
            row_cols.reverse()
        for c in row_cols:
            ordered.append((r, c))

    runs = []
    cur = []
    cur_w = 0.0
    cab_w_watts = max(0.1, max_w_per_cab)
    for cell in ordered:
        if len(cur) > 0 and cur_w + cab_w_watts > circuit_cap + 1e-6:
            runs.append((cur, cur_w))
            cur = []
            cur_w = 0.0
        cur.append(cell)
        cur_w += cab_w_watts
    if cur:
        runs.append((cur, cur_w))

    three_phase = bool(cfg.get("threePhaseBalancing", False))
    phases = ["R", "Y", "B"]
    phase_loads = {"R": 0.0, "Y": 0.0, "B": 0.0}
    if three_phase:
        indexed = sorted(range(len(runs)), key=lambda i: -runs[i][1])
        for i in indexed:
            best_p = min(phases, key=lambda p: (phase_loads[p], phases.index(p)))
            phase_loads[best_p] += runs[i][1]
    else:
        for i, (_, rw) in enumerate(runs):
            p = phases[i % 3]
            phase_loads[p] += rw

    loads = [round(phase_loads["R"], 1), round(phase_loads["Y"], 1), round(phase_loads["B"], 1)]
    mean_l = sum(loads) / 3.0
    imb_pct = round(((max(loads) - min(loads)) / mean_l) * 100.0, 2) if mean_l > 0 else 0.0

    # Data routing row-by-row
    port_cap = float(cfg.get("portPixelCapacity", 650000))
    ports_needed = max(1, math.ceil(total_pixels / port_cap))
    px_per_cab = max(1, px_w * px_h)
    max_chain = prod.get("maxCabinetsPerChain") or cfg.get("maxCabinetsPerChain")
    chain_lim = int(max_chain) if max_chain and max_chain > 0 else float("inf")

    d_runs = []
    cur_d = []
    cur_px = 0
    for r in range(rows):
        for c in range(cols):
            if len(cur_d) > 0 and (cur_px + px_per_cab > port_cap or len(cur_d) + 1 > chain_lim):
                d_runs.append(cur_d)
                cur_d = []
                cur_px = 0
            cur_d.append((r, c))
            cur_px += px_per_cab
    if cur_d:
        d_runs.append(cur_d)

    # Weight & BOM
    allow_pct = float(cfg.get("structureAllowancePct", 10.0))
    net_kg = round(cab_count * float(prod["kgPerCabinet"]), 2)
    total_kg = round(net_kg * (1.0 + allow_pct / 100.0), 2)

    spare_pct = float(cfg.get("sparePct", 2.0))
    spare_cabs = max(1, math.ceil(cab_count * spare_pct / 100.0))
    recv_cards = cab_count + spare_cabs
    data_mains = len(d_runs)
    data_jumpers = max(0, cab_count - data_mains)

    # Internal pricing
    unit_override = float(cfg.get("unitPriceOverride", 0))
    basis = cfg.get("pricingBasis", "cabinet")
    total_with_tax = None
    if unit_override > 0:
        area_sqft = area_m2 * SQFT_PER_SQM
        if basis == "sqft":
            cab_area_sqft = (cab_w * cab_h * SQFT_PER_SQM) / 1_000_000.0
            cabs_cost = area_sqft * unit_override
            spares_cost = spare_cabs * cab_area_sqft * unit_override
        elif basis == "m2":
            cab_area_m2 = (cab_w * cab_h) / 1_000_000.0
            cabs_cost = area_m2 * unit_override
            spares_cost = spare_cabs * cab_area_m2 * unit_override
        else:
            cabs_cost = cab_count * unit_override
            spares_cost = spare_cabs * unit_override

        cabs_cost = round(cabs_cost, 2)
        spares_cost = round(spares_cost, 2)
        ctrl_cost = 0.0
        base_eq = cabs_cost + ctrl_cost
        struct_cost = round(base_eq * 0.12, 2)
        inst_cost = round(base_eq * 0.15, 2)
        sub = round(cabs_cost + spares_cost + ctrl_cost + struct_cost + inst_cost, 2)
        tax_pct = float(cfg.get("taxRatePct", 18.0))
        tax_amt = round(sub * (tax_pct / 100.0), 2)
        total_with_tax = round(sub + tax_amt, 2)

    return {
        "cols": cols,
        "rows": rows,
        "cabinetCount": cab_count,
        "buildableWidthMm": buildable_w,
        "buildableHeightMm": buildable_h,
        "areaM2": area_m2,
        "resolutionW": res_w,
        "resolutionH": res_h,
        "maxKw": max_kw,
        "typicalKw": typ_kw,
        "circuits": circuits,
        "heatBtuPerHourMax": heat_max,
        "physicalCircuitsCount": len(runs),
        "phaseR": loads[0],
        "phaseY": loads[1],
        "phaseB": loads[2],
        "imbalancePct": imb_pct,
        "portsNeeded": ports_needed,
        "physicalPortCount": len(d_runs),
        "netKg": net_kg,
        "totalKg": total_kg,
        "spareCabinets": spare_cabs,
        "receivingCardsCount": recv_cards,
        "dataMainCablesCount": data_mains,
        "dataJumperCablesCount": data_jumpers,
        "totalWithTax": total_with_tax,
    }


def check_close(label, idx, field, py_v, ts_v, rel_tol=0.0):
    if py_v is None and ts_v is None:
        return
    if py_v is None or ts_v is None:
        raise AssertionError(f"Case {idx} ({label}) field {field}: mismatch None vs {ts_v}")
    diff = abs(float(py_v) - float(ts_v))
    if rel_tol == 0.0:
        if diff > 1e-9:
            raise AssertionError(f"Case {idx} ({label}) exact {field}: py={py_v} vs ts={ts_v}")
    else:
        denom = max(1e-9, abs(float(ts_v)))
        rel = diff / denom
        # allow tiny 0.01% (1e-4) OR floating rounding at least significant decimal (0.01) for 2-decimal fields
        if rel > 1e-4 and diff > 0.011:
            raise AssertionError(f"Case {idx} ({label}) physics {field}: py={py_v} vs ts={ts_v} (rel={rel:.6f})")


def main():
    cases = json.load(sys.stdin)
    assert len(cases) == 25, f"Expected 25 cases, got {len(cases)}"
    exact_fields = [
        "cols", "rows", "cabinetCount", "resolutionW", "resolutionH",
        "circuits", "heatBtuPerHourMax", "physicalCircuitsCount",
        "portsNeeded", "physicalPortCount", "spareCabinets",
        "receivingCardsCount", "dataMainCablesCount", "dataJumperCablesCount",
    ]
    physics_fields = [
        "buildableWidthMm", "buildableHeightMm", "areaM2", "maxKw", "typicalKw",
        "phaseR", "phaseY", "phaseB", "imbalancePct", "netKg", "totalKg", "totalWithTax",
    ]

    for idx, entry in enumerate(cases):
        py_res = py_compute_build(entry["input"])
        ts_res = entry["ts"]
        for f in exact_fields:
            check_close("count", idx, f, py_res[f], ts_res[f], rel_tol=0.0)
        for f in physics_fields:
            check_close("physics", idx, f, py_res[f], ts_res[f], rel_tol=1e-4)

    print(f"Python independent cross-check PASSED for {len(cases)}/25 random configurations (1e-9 counts, 0.01% physics).")


if __name__ == "__main__":
    main()
