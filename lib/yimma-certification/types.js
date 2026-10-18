"use strict";

const CERTIFICATION_VERSION = "1.0.0";

const CERTIFICATION_STATUSES = Object.freeze({
  PASS: "PASS",
  FAIL: "FAIL",
  WARN: "WARN",
});

const CERTIFICATION_CHECK_IDS = Object.freeze([
  "knowledge_graph_validation",
  "brain_unit_tests_available",
  "mission_runtime_available",
  "provider_manager_available",
  "provider_adapter_interface_available",
  "yimma_os_api_health_available",
  "end_to_end_mission_run",
  "provider_execution_plan_produced",
  "local_mock_adapter_execution_result_produced",
  "mission_completed",
  "artifacts_registered",
  "timeline_stored",
  "explainability_stored",
  "telemetry_stored",
  "provider_contamination_scan",
  "network_provider_call_safety_scan",
]);

const CERTIFICATION_SCENARIO = Object.freeze({
  childId: "marcus_demo",
  requestedSkill: "brush_hair",
  requestedBy: "certification",
  priority: 1,
  metadata: {
    source: "yimma_os_certification",
  },
});

module.exports = {
  CERTIFICATION_VERSION,
  CERTIFICATION_STATUSES,
  CERTIFICATION_CHECK_IDS,
  CERTIFICATION_SCENARIO,
};
