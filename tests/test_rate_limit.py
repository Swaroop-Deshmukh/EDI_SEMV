"""Rate limiter backends: in-memory window, Redis window, and Redis outage fallback."""

from backend.core.rate_limit import InMemoryRateLimiter, RedisRateLimiter, build_rate_limiter


class FakePipeline:
    def __init__(self, store):
        self.store = store
        self.ops = []

    def incr(self, key):
        self.ops.append(key)
        return self

    def expire(self, key, seconds):
        return self

    def execute(self):
        key = self.ops[-1]
        self.store[key] = self.store.get(key, 0) + 1
        return [self.store[key], True]


class FakeRedis:
    def __init__(self):
        self.store = {}

    def pipeline(self):
        return FakePipeline(self.store)


class BrokenRedis:
    def pipeline(self):
        raise ConnectionError("redis down")


def test_in_memory_limit_and_isolation():
    limiter = InMemoryRateLimiter(limit=3)
    assert [limiter.hit("a")[0] for _ in range(4)] == [True, True, True, False]
    assert limiter.hit("b") == (True, 2)


def test_redis_counter_is_shared_between_instances():
    shared = FakeRedis()
    worker_1 = RedisRateLimiter(shared, limit=3)
    worker_2 = RedisRateLimiter(shared, limit=3)
    assert worker_1.hit("ip")[0] and worker_2.hit("ip")[0] and worker_1.hit("ip")[0]
    assert worker_2.hit("ip") == (False, 0)


def test_redis_outage_falls_back_to_memory():
    limiter = RedisRateLimiter(BrokenRedis(), limit=2)
    assert [limiter.hit("ip")[0] for _ in range(3)] == [True, True, False]


def test_builder_picks_backend():
    assert isinstance(build_rate_limiter(10, None), InMemoryRateLimiter)
    assert isinstance(build_rate_limiter(10, "redis://localhost:6399/0"), RedisRateLimiter)
