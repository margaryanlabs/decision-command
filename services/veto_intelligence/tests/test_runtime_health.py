import unittest

from veto_intelligence.runtime_health import acquire_worker_lease, release_worker_lease


class RuntimeLeaseTests(unittest.IsolatedAsyncioTestCase):
    async def test_acquire_requires_worker_id(self):
        with self.assertRaises(ValueError):
            await acquire_worker_lease("postgres://unused","",45)

    async def test_lease_ttl_is_bounded(self):
        with self.assertRaises(ValueError):
            await acquire_worker_lease("postgres://unused","worker-a",5)
        with self.assertRaises(ValueError):
            await acquire_worker_lease("postgres://unused","worker-a",301)

    async def test_release_requires_worker_id(self):
        with self.assertRaises(ValueError):
            await release_worker_lease("postgres://unused","")

if __name__ == "__main__":
    unittest.main()
