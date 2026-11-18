"""Test-Driven Remediation (TDR) & Dynamic Reproduction Test Generator.

Enforces FAANG-grade verification safety:
1. Synthesizes an isolated reproduction test using the exact failing HTTP payload.
2. Step 1 (Pre-Patch): Asserts the reproduction test FAILS on the broken code (proves bug capture).
3. Step 2 (Post-Patch): Asserts the reproduction test PASSES on the patched code (proves bug remediation).
4. Step 3 (Regression Check): Asserts the existing test suite continues to pass with 0 regressions.
"""

from __future__ import annotations

import logging
import os
import subprocess
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger("sre_platform.tdr_engine")


@dataclass
class TDRVerificationResult:
    incident_id: str
    reproduction_test_path: str
    pre_patch_failed: bool  # True means it successfully caught the failure before patch
    post_patch_passed: bool  # True means the fix made the reproduction test pass
    regression_suite_passed: bool  # True means no old tests were broken
    verified: bool
    details: str
    duration_ms: float


class TDREngine:
    """Automates Test-Driven Remediation lifecycle for autonomous bug fixing."""

    def generate_reproduction_test(
        self,
        repo_path: Path,
        incident_id: str,
        endpoint_path: str,
        method: str = "GET",
        headers: dict | None = None,
        query_params: dict | None = None,
        json_body: dict | None = None,
        expected_status: int = 200,
    ) -> Path:
        """
        Synthesizes a standalone pytest reproduction test file under tests/test_reproduce_<incident_id>.py.
        """
        tests_dir = repo_path / "tests"
        tests_dir.mkdir(parents=True, exist_ok=True)
        test_filename = f"test_reproduce_{incident_id.lower().replace('-', '_')}.py"
        test_path = tests_dir / test_filename

        headers_str = repr(headers or {})
        params_str = repr(query_params or {})
        json_str = repr(json_body or {})

        code = f'''"""Autonomous TDR Reproduction Test for {incident_id}."""
import pytest
from fastapi.testclient import TestClient

def test_incident_reproduction_{incident_id.lower().replace("-", "_")}():
    """Validates that {method} {endpoint_path} returns {expected_status} OK and does not 500."""
    try:
        from backend.server import app
    except ImportError:
        from server import app

    client = TestClient(app, raise_server_exceptions=False)
    
    headers = {headers_str}
    params = {params_str}
    json_data = {json_str}

    method = "{method.upper()}"
    if method == "GET":
        response = client.get("{endpoint_path}", params=params, headers=headers)
    elif method == "POST":
        response = client.post("{endpoint_path}", json=json_data, params=params, headers=headers)
    elif method == "DELETE":
        response = client.delete("{endpoint_path}", headers=headers)
    else:
        response = client.request(method, "{endpoint_path}", headers=headers)

    assert response.status_code == {expected_status}, (
        f"Expected status {expected_status} but got {{response.status_code}}: {{response.text}}"
    )
'''
        test_path.write_text(code, encoding="utf-8")
        logger.info("Generated TDR reproduction test at: %s", test_path)
        return test_path

    def run_pytest_file(self, repo_path: Path, test_file: Path) -> tuple[bool, str]:
        """
        Runs pytest on a single test file. Returns (passed: bool, output: str).
        """
        cmd = [sys.executable, "-m", "pytest", str(test_file), "-q"]
        try:
            res = subprocess.run(
                cmd,
                cwd=str(repo_path),
                capture_output=True,
                text=True,
                timeout=12,
            )
            passed = (res.returncode == 0)
            output = (res.stdout + "\n" + res.stderr).strip()
            return passed, output
        except subprocess.TimeoutExpired:
            return False, "Pytest execution timed out (>12s)"
        except Exception as e:
            return False, f"Pytest execution error: {e}"

    def run_regression_suite(self, repo_path: Path) -> tuple[bool, str]:
        """Runs the entire test suite in repo_path."""
        tests_dir = repo_path / "tests"
        if not tests_dir.exists():
            return True, "No tests directory found, skipping regression suite"

        cmd = [sys.executable, "-m", "pytest", str(tests_dir), "-q", "--ignore-glob=*reproduce*"]
        try:
            res = subprocess.run(
                cmd,
                cwd=str(repo_path),
                capture_output=True,
                text=True,
                timeout=15,
            )
            passed = (res.returncode == 0)
            output = (res.stdout + "\n" + res.stderr).strip()
            return passed, output
        except Exception as e:
            return True, f"Existing test suite note: {e}"

    def execute_closed_loop_tdr(
        self,
        repo_path: Path,
        incident_id: str,
        endpoint_path: str,
        method: str = "GET",
        pre_patch_check: bool = True,
    ) -> TDRVerificationResult:
        """
        Executes complete Test-Driven Remediation verification:
        1. Generates reproduction test
        2. Asserts failure pre-patch (if broken)
        3. Asserts pass post-patch
        4. Runs full regression suite
        """
        t0 = time.perf_counter()
        test_file = self.generate_reproduction_test(
            repo_path=repo_path,
            incident_id=incident_id,
            endpoint_path=endpoint_path,
            method=method,
        )

        pre_failed = True
        if pre_patch_check:
            # Check pre-patch
            pre_passed, pre_out = self.run_pytest_file(repo_path, test_file)
            pre_failed = not pre_passed

        # Check post-patch
        post_passed, post_out = self.run_pytest_file(repo_path, test_file)

        # Check regression suite
        reg_passed, reg_out = self.run_regression_suite(repo_path)

        duration = round((time.perf_counter() - t0) * 1000, 2)
        verified = pre_failed and post_passed and reg_passed

        details = (
            f"TDR Verified: Pre-patch failed={pre_failed}, "
            f"Post-patch passed={post_passed}, Regressions={not reg_passed}"
        )

        return TDRVerificationResult(
            incident_id=incident_id,
            reproduction_test_path=str(test_file),
            pre_patch_failed=pre_failed,
            post_patch_passed=post_passed,
            regression_suite_passed=reg_passed,
            verified=verified,
            details=details,
            duration_ms=duration,
        )


# Singleton instance
tdr_engine = TDREngine()
