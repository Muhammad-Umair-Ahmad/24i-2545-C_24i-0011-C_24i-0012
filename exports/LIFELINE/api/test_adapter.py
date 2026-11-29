"""Adapter contracts against the real workbook and canonical coordinator.

Kept outside the existing tests directory so the original test suite is intact.
"""

import json
from copy import deepcopy
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from api import server
from src import campaign


class AdapterContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(server.app)
        cls.tables, cls.grouped, cls.manifest = server.dataset()
        cls.bundle = json.loads(
            (server.ROOT / "frontend/public/fallback_cases.json").read_text()
        )

    def test_catalog_and_checksum(self):
        response = self.client.get("/api/cases")
        self.assertEqual(response.status_code, 200)
        cases = response.json()["cases"]
        self.assertEqual(
            [c["case_id"] for c in cases], [f"11-{i:02}" for i in range(50)]
        )
        self.assertEqual(sum(bool(c["trap_label"]) for c in cases), 4)
        self.assertEqual(response.json()["dataset"]["sha256"], self.manifest["sha256"])

    def test_http_cors_and_unknown_case(self):
        r = self.client.get("/api/health", headers={"Origin": "http://127.0.0.1:5173"})
        self.assertEqual(
            r.headers["access-control-allow-origin"], "http://127.0.0.1:5173"
        )
        r = self.client.get(
            "/api/health", headers={"Origin": "https://untrusted.invalid"}
        )
        self.assertNotIn("access-control-allow-origin", r.headers)
        self.assertEqual(self.client.get("/api/simulate/no-such-case").status_code, 404)

    def test_campaign_matches_canonical_and_route_cost_split(self):
        actual = self.client.get("/api/simulate/11-00").json()
        native = campaign.run(self.grouped["11-00"])
        self.assertTrue(actual["meta"]["tier_s_verified"])
        self.assertEqual(actual["meta"]["selected_modules"], ["A", "B", "C", "E", "G"])
        for day, reference in zip(actual["campaign_days"], native["days"]):
            self.assertEqual(day["checks"], reference["primary"]["checks"])
            self.assertEqual(day["route_reachable"], reference["primary"]["trip"])
            for ui, core in [("optimal", "primary"), ("baseline", "baseline")]:
                self.assertEqual(
                    day["module_a"][ui]["selected_ids"], reference[core]["load"]["ids"]
                )
                self.assertEqual(
                    day["module_b"][ui]["path"], reference[core]["route"]["path"]
                )
                self.assertEqual(
                    day["module_c"][ui]["selected_ids"],
                    reference[core]["windows"]["ids"],
                )
                route = day["module_b"][ui]
                if route["reachable"]:
                    self.assertEqual(
                        route["travel_minutes"] + route["penalty_cost"],
                        route["total_cost"],
                    )
                else:
                    self.assertIsNone(route["total_cost"])
            for window in day["module_c"]["windows"]:
                self.assertEqual(
                    window["unavailable"], (window["window_id"] + day["day"]) % 5 == 0
                )
        for index in [2, 5]:
            self.assertFalse(actual["campaign_days"][index]["trip_made"])
            self.assertEqual(
                actual["campaign_days"][index]["module_a"]["optimal"]["total_value"], 0
            )
        evacuation = actual["campaign_days"][6]
        self.assertTrue(evacuation["route_reachable"])
        self.assertFalse(evacuation["trip_made"])
        self.assertFalse(evacuation["loading_allowed"])
        self.assertEqual(evacuation["module_a"]["optimal"]["selected_ids"], [])

    def test_all_offline_sectors_have_valid_complete_decisions(self):
        self.assertEqual(list(self.bundle["simulations"]), server.SHOWCASE)
        checksum = self.manifest["sha256"]["cases.xlsx"]
        for case_id, sim in self.bundle["simulations"].items():
            with self.subTest(case_id=case_id):
                self.assertEqual(sim["meta"]["dataset_sha256"], checksum)
                self.assertEqual(len(sim["campaign_days"]), 7)
                e = sim["subsystems"]["module_e"]
                g = sim["subsystems"]["module_g"]
                self.assertTrue(
                    all(len(p["match_indices"]) == p["count"] for p in e["patterns"])
                )
                self.assertEqual(sum(g["optimal_cuts"]), g["drum_length"])
                self.assertEqual(sum(g["baseline_cuts"]), g["drum_length"])
                self.assertLessEqual(g["optimal_scalar_muls"], g["naive_scalar_muls"])
                self.assertGreaterEqual(g["max_drum_price"], g["baseline_drum_price"])
                for day in sim["campaign_days"]:
                    self.assertTrue(all(day["checks"].values()))
                    for kind in ["optimal", "baseline"]:
                        self.assertLessEqual(
                            day["module_a"][kind]["total_weight"],
                            sim["meta"]["capacity"],
                        )
                        if not day["trip_made"]:
                            self.assertEqual(day["module_a"][kind]["selected_ids"], [])

    def test_custom_inputs_recalculate_without_mutating_original_or_cache(self):
        original = server.simulate("11-00")
        data = deepcopy(self.grouped["11-00"])
        before = deepcopy(data)
        crate, road = data["crates"][0], data["roads"][0]
        edits = {
            "capacity": 19,
            "crates": [{"crate_id": crate["crate_id"], "weight": 1, "value": 9999}],
            "roads": [{"road_no": road["road_no"], "minutes": 133}],
        }
        data["cases"][0]["capacity"] = 19
        crate.update(weight=1, value=9999)
        road["minutes"] = 133
        native = campaign.run(data)
        response = self.client.post("/api/simulate/11-00", json=edits)
        self.assertEqual(response.status_code, 200, response.text)
        custom = response.json()
        self.assertTrue(custom["meta"]["custom_inputs"])
        self.assertIsNone(custom["meta"]["tier_s_verified"])
        self.assertEqual(custom["meta"]["capacity"], 19)
        self.assertEqual(custom["network"]["roads"][0]["minutes"], 133)
        for day, expected in zip(custom["campaign_days"], native["days"]):
            self.assertEqual(day["module_a"]["optimal"]["selected_ids"], expected["primary"]["load"]["ids"])
            self.assertEqual(day["module_a"]["optimal"]["total_value"], expected["primary"]["load"]["value"])
            self.assertEqual(day["module_b"]["optimal"]["total_cost"], expected["primary"]["route"]["cost"])
            self.assertLessEqual(day["module_a"]["optimal"]["total_weight"], 19)
            self.assertTrue(all(day["checks"].values()))
        self.assertEqual(self.grouped["11-00"], before)
        self.assertIs(server.simulate("11-00"), original)
        self.assertFalse(original["meta"]["custom_inputs"])

    def test_custom_input_rejection(self):
        crate_id = self.grouped["11-00"]["crates"][0]["crate_id"]
        invalid = [
            {"capacity": 0}, {"capacity": 10001}, {"capacity": 1.5},
            {"capacity": 20, "crates": [{"crate_id": crate_id, "weight": -1, "value": 10}]},
            {"capacity": 20, "crates": [{"crate_id": -999, "weight": 1, "value": 10}]},
            {"capacity": 20, "roads": [{"road_no": -999, "minutes": 4}]},
            {"capacity": 20, "roads": [{"road_no": 0, "minutes": 1.5}]},
            {"capacity": 20, "unexpected": "field"},
            {"capacity": 20, "crates": [{"crate_id": crate_id, "weight": 1, "value": 10}] * 2},
        ]
        for body in invalid:
            with self.subTest(body=body):
                self.assertEqual(self.client.post("/api/simulate/11-00", json=body).status_code, 422)
        self.assertEqual(self.client.post("/api/simulate/unknown", json={"capacity": 20}).status_code, 404)

    def test_custom_post_cors(self):
        response = self.client.options("/api/simulate/11-00", headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        })
        self.assertEqual(response.status_code, 200)
        self.assertIn("POST", response.headers["access-control-allow-methods"])

    def test_benchmark_evidence(self):
        data = self.client.get("/api/benchmarks").json()
        self.assertEqual(data["run_count"], 450)
        self.assertEqual(len(data["growth_fits"]), 18)
        self.assertEqual(len(data["fault_injection"]), 4)
        self.assertTrue(all(f["detected"] for f in data["fault_injection"]))
        self.assertTrue(all(isinstance(r["time_s"], float) for r in data["runs"]))
        self.assertNotIn("stderr", data["fault_injection"][0])

    def test_repeated_call_uses_identity_cache(self):
        first = server.simulate("11-00")
        with patch.object(
            server.campaign, "run", side_effect=AssertionError("cache miss")
        ):
            self.assertIs(server.simulate("11-00"), first)


if __name__ == "__main__":
    unittest.main()
