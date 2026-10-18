import json
import os
from pathlib import Path

import psutil


def snapshot():
    memory = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {"availableRamBytes": memory.available, "processRssBytes": process.rss, "processVmsBytes": process.vms}


def main(output):
    result = {"contractName": "XpuSyntheticLoraAutogradProbe", "schemaVersion": "1.0.0", "pid": os.getpid(), "classification": "NON_PRODUCTION_AUTOGRAD_DIAGNOSTIC", "device": "xpu", "identityImagesUsed": False, "yimmaImagesUsed": False, "learnerImagesUsed": False, "syntheticOptimizerSteps": 0, "trainedLoraPersisted": False, "before": snapshot()}
    try:
        import torch
        if not torch.xpu.is_available():
            raise RuntimeError("XPU_AUTOGRAD_NOT_SUPPORTED")
        torch.manual_seed(24681357)
        base = torch.nn.Linear(8, 8, bias=False, device="xpu", dtype=torch.float32)
        for parameter in base.parameters():
            parameter.requires_grad_(False)
        rank = 2
        a = torch.nn.Parameter(torch.randn(8, rank, device="xpu", dtype=torch.float32) * 0.01)
        b = torch.nn.Parameter(torch.zeros(rank, 8, device="xpu", dtype=torch.float32))
        input_tensor = torch.randn(2, 8, device="xpu", dtype=torch.float32, requires_grad=True)
        target = torch.zeros(2, 8, device="xpu", dtype=torch.float32)
        output_tensor = base(input_tensor) + input_tensor @ a @ b
        loss = torch.mean((output_tensor - target) ** 2)
        result["afterForward"] = snapshot()
        loss.backward()
        result["afterBackward"] = snapshot()
        optimizer = torch.optim.AdamW([a, b], lr=0.001)
        before_a = a.detach().clone()
        optimizer.step()
        torch.xpu.synchronize()
        result.update({"tensorRequiresGrad": bool(input_tensor.requires_grad), "forwardPassed": True, "backwardPassed": True, "gradientPresent": bool(a.grad is not None and b.grad is not None), "optimizerStepPassed": bool(not torch.equal(before_a, a.detach())), "xpuSynchronized": True, "baseParametersFrozen": all(not parameter.requires_grad for parameter in base.parameters()), "trainableParameterIsolation": all(parameter.requires_grad for parameter in [a, b]), "syntheticOptimizerSteps": 1, "afterOptimizerStep": snapshot(), "status": "PASS"})
    except Exception as error:
        result.update({"status": "FAIL", "error": str(error), "afterFailure": snapshot()})
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    Path(output).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    main(parser.parse_args().output)
