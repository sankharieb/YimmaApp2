import argparse
import platform
import sys
import time
from pathlib import Path

import numpy as np

from runtime_contract import (
    NOT_AVAILABLE,
    exc_message,
    global_memory_status,
    print_json_and_exit,
    process_memory_status,
    utc_now,
    write_json,
)


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", required=True)
    parser.add_argument("--driver-version", default=NOT_AVAILABLE)
    parser.add_argument("--output")
    return parser.parse_args()


def run_openvino_gpu_probe(driver_version):
    started_at = utc_now()
    memory_before = global_memory_status()
    process_before = process_memory_status()

    try:
        import openvino as ov
        from openvino import Core, Model, Type, opset10
    except Exception as error:
        return {
            "backendStatus": "BACKEND_OR_SD15_QUALIFICATION_BLOCKED",
            "selectedBackend": "openvino_gpu",
            "backendVersion": NOT_AVAILABLE,
            "gpuRuntimeVisible": False,
            "selectedDevice": NOT_AVAILABLE,
            "runtimeReportedDeviceName": NOT_AVAILABLE,
            "driverCompatibilityStatus": "INTEL_DRIVER_COMPATIBILITY_UNVERIFIED",
            "driverVersion": driver_version,
            "availableDevices": [],
            "blockers": ["REQUIRED_BACKEND_INSTALLATION_FAILED"],
            "probeError": exc_message(error),
            "startedAt": started_at,
            "completedAt": utc_now(),
        }

    core = Core()
    available_devices = list(core.available_devices)
    gpu_candidates = [device for device in available_devices if str(device).upper().startswith("GPU")]
    if not gpu_candidates:
        return {
            "backendStatus": "BACKEND_OR_SD15_QUALIFICATION_BLOCKED",
            "selectedBackend": "openvino_gpu",
            "backendVersion": ov.__version__,
            "gpuRuntimeVisible": False,
            "selectedDevice": NOT_AVAILABLE,
            "runtimeReportedDeviceName": NOT_AVAILABLE,
            "driverCompatibilityStatus": "INTEL_DRIVER_COMPATIBILITY_UNVERIFIED",
            "driverVersion": driver_version,
            "availableDevices": available_devices,
            "memoryBefore": memory_before,
            "processMemoryBefore": process_before,
            "blockers": ["INTEL_GPU_NOT_VISIBLE_TO_RUNTIME"],
            "startedAt": started_at,
            "completedAt": utc_now(),
        }

    selected_device = gpu_candidates[0]
    full_device_name = NOT_AVAILABLE
    supported_properties = []
    execution_devices = NOT_AVAILABLE
    tensor_operation = {
        "allocationPass": False,
        "operationPass": False,
        "synchronizationPass": False,
        "durationMs": NOT_AVAILABLE,
    }

    try:
        full_device_name = core.get_property(selected_device, "FULL_DEVICE_NAME")
    except Exception:
        full_device_name = NOT_AVAILABLE

    try:
        supported_properties = list(core.get_property(selected_device, "SUPPORTED_PROPERTIES"))
    except Exception:
        supported_properties = []

    try:
        parameter = opset10.parameter([1, 3], Type.f32, name="x")
        constant = opset10.constant(np.array([[1.0, 2.0, 3.0]], dtype=np.float32))
        add = opset10.add(parameter, constant)
        relu = opset10.relu(add)
        model = Model([relu], [parameter], "yimma_gpu_probe")
        start_perf = time.perf_counter()
        compiled_model = core.compile_model(model, selected_device)
        infer_request = compiled_model.create_infer_request()
        payload = np.array([[2.0, 4.0, 6.0]], dtype=np.float32)
        result = infer_request.infer({"x": payload})
        elapsed_ms = round((time.perf_counter() - start_perf) * 1000, 3)
        try:
            execution_devices = compiled_model.get_property("EXECUTION_DEVICES")
        except Exception:
            execution_devices = NOT_AVAILABLE
        output_tensor = next(iter(result.values()))
        expected = np.array([[3.0, 6.0, 9.0]], dtype=np.float32)
        tensor_operation = {
            "allocationPass": True,
            "operationPass": bool(np.allclose(output_tensor, expected)),
            "synchronizationPass": True,
            "durationMs": elapsed_ms,
        }
    except Exception as error:
        return {
            "backendStatus": "BACKEND_OR_SD15_QUALIFICATION_BLOCKED",
            "selectedBackend": "openvino_gpu",
            "backendVersion": ov.__version__,
            "gpuRuntimeVisible": False,
            "selectedDevice": selected_device,
            "runtimeReportedDeviceName": full_device_name,
            "driverCompatibilityStatus": "INTEL_DRIVER_COMPATIBILITY_UNVERIFIED",
            "driverVersion": driver_version,
            "availableDevices": available_devices,
            "supportedProperties": supported_properties,
            "memoryBefore": memory_before,
            "processMemoryBefore": process_before,
            "blockers": ["GPU_TEST_OPERATION_FAILED"],
            "probeError": exc_message(error),
            "startedAt": started_at,
            "completedAt": utc_now(),
        }

    memory_after = global_memory_status()
    process_after = process_memory_status()
    gpu_visible = bool(
        tensor_operation["allocationPass"]
        and tensor_operation["operationPass"]
        and tensor_operation["synchronizationPass"]
    )

    return {
        "backendStatus": "INTEL_LOCAL_BACKEND_READY" if gpu_visible else "BACKEND_OR_SD15_QUALIFICATION_BLOCKED",
        "selectedBackend": "openvino_gpu",
        "backendVersion": ov.__version__,
        "pythonVersion": platform.python_version(),
        "gpuRuntimeVisible": gpu_visible,
        "selectedDevice": selected_device,
        "runtimeReportedDeviceName": full_device_name,
        "driverCompatibilityStatus": "RUNTIME_PROBE_VERIFIED" if gpu_visible else "INTEL_DRIVER_COMPATIBILITY_UNVERIFIED",
        "driverVersion": driver_version,
        "availableDevices": available_devices,
        "supportedProperties": supported_properties,
        "executionDevices": execution_devices,
        "memoryBefore": memory_before,
        "memoryAfter": memory_after,
        "processMemoryBefore": process_before,
        "processMemoryAfter": process_after,
        "trivialOperation": tensor_operation,
        "blockers": [] if gpu_visible else ["GPU_TEST_OPERATION_FAILED"],
        "startedAt": started_at,
        "completedAt": utc_now(),
    }


def main():
    args = parse_args()
    if args.backend != "openvino_gpu":
        print_json_and_exit(
            {
                "backendStatus": "BACKEND_OR_SD15_QUALIFICATION_BLOCKED",
                "gpuRuntimeVisible": False,
                "selectedBackend": args.backend,
                "blockers": ["BACKEND_NOT_IMPLEMENTED_FOR_SPRINT_6_4C"],
            },
            0,
        )

    result = run_openvino_gpu_probe(args.driver_version)
    if args.output:
        write_json(Path(args.output), result)
    print_json_and_exit(result, 0)


if __name__ == "__main__":
    main()
