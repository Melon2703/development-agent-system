from pathlib import Path
import re
import unittest


WORKFLOW = Path(__file__).resolve().parents[1] / "workflow"
LINK = re.compile(r"\[[^\]]+\]\(([^)]+)\)")


def stage_text(name):
    return (WORKFLOW / "stages" / (name + ".md")).read_text()


def section(contents, heading):
    return contents.split("## " + heading + "\n", 1)[1].split("\n## ", 1)[0]


class WorkflowRoutes(unittest.TestCase):
    def route(self, start, outcome, target):
        rows = [
            row for row in section(stage_text(start), "Routing").splitlines()
            if row.startswith("| " + outcome)
        ]
        self.assertEqual(len(rows), 1, (start, outcome))
        destinations = {Path(link.split("#")[0]).stem for link in LINK.findall(rows[0])}
        self.assertIn(target, destinations, (start, outcome))

    def test_greenfield_uses_shared_artifacts(self):
        self.route("product-framing", "Problem approved", "ux-definition")
        self.route("ux-definition", "Greenfield UX basis approved", "visual-direction")
        self.route("ux-definition", "Greenfield UX basis approved", "engineering-contracts")
        self.route("engineering-contracts", "Initial technical plan approved", "work-scope")
        for artifact in ("product-brief", "ux-spec", "visual-brief", "engineering-plan"):
            self.assertIn(artifact, section(stage_text("work-scope"), "Inputs"))

    def test_unselected_hypotheses_and_runtime_first(self):
        self.route("work-scope", "Serious UX hypotheses", "compare-ux")
        self.route("compare-ux", "Comparable artifacts ready", "select-ux")
        self.route("select-ux", "Approved, runtime-first", "construct-experience")
        prototype = next(line for line in section(stage_text("construct-experience"), "Inputs").splitlines()
                         if "Required for functional prototype" in line)
        self.assertNotIn("foundation-set", prototype)
        self.route("construct-experience", "Runtime disproves", "ux-definition")

    def test_parallel_join_and_change_control(self):
        self.route("work-scope", "Approved independent contract-bound work", "implement-behavior")
        self.route("integrate-experience", "Fixture-backed", "implement-behavior")
        self.route("implement-behavior", "Unit ready to join", "integrate-experience")
        inputs = section(stage_text("integrate-experience"), "Inputs")
        join_line = next(line for line in inputs.splitlines() if "Required to close integration" in line)
        self.assertIn("real dependencies", join_line)
        state = (WORKFLOW / "policies" / "artifact-state.md").read_text()
        self.assertIn("Mark affected dependents `stale` transitively", state)
        self.assertIn("Lanes with unaffected bindings can continue", state)
        self.assertIn("repeat affected verification", state)

    def test_routine_path_and_separate_risk_gate(self):
        self.route("feature-intake", "Routine intent", "work-scope")
        self.route("work-scope", "Routine change fits", "integrate-experience")
        self.route("integrate-experience", "Routine change ready", "verify-release")
        self.route("integrate-experience", "Routine work reveals", "feature-intake")
        verification = (WORKFLOW / "policies" / "verification.md").read_text()
        self.assertIn("Assess risk independently of scope size", verification)
        self.assertIn("If required independence or evidence cannot be obtained, hold the gate", verification)

    def test_figma_and_required_mapping(self):
        for stage in ("compare-ux", "construct-experience", "components", "foundations", "prepare-design", "stabilize-system"):
            self.assertIn("../integrations/figma.md#canvas-and-libraries", stage_text(stage))
        self.route("connect-components", "Mappings verified and published", "verify-release")
        self.assertIn("release-required mapping", section(stage_text("verify-release"), "Stop and parallel work"))
        self.assertNotIn("release-evidence", section(stage_text("connect-components"), "Inputs"))


if __name__ == "__main__":
    unittest.main()
