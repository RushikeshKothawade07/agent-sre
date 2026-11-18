# SRE Operational Runbook for Movie Recommendation (BollyWise)

## Runbook 001: Connection Pool & Database Timeout
Signature: QueuePool or TimeoutError
Action: reset_db_pool()

## Runbook 002: Cache Serialization Failure
Signature: JSONDecodeError or cache corruption
Action: flush_redis_cache()

## Runbook 003: Latency & Configuration Regression
Signature: Gateway Timeout or 504
Action: revert_bad_config()
