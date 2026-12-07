"""locustfile.py
-------------
Standard Locust load testing definition for AI Public Procurement Auditor.
Run with:
  locust -f locustfile.py --headless -u 10 -r 2 --run-time 30s --host http://127.0.0.1:8000
"""

from locust import HttpUser, between, task


class ProcurementAuditorUser(HttpUser):
    wait_time = between(0.1, 0.5)

    def on_start(self):
        # Authenticate as auditor
        login_resp = self.client.post(
            "/api/v1/auth/login",
            json={"email": "auditor@assam.gov.in", "password": "Auditor@2026"},
        )
        if login_resp.status_code == 200:
            token = login_resp.json().get("access_token", "")
            self.headers = {"Authorization": f"Bearer {token}"}
        else:
            self.headers = {}

    @task(4)
    def list_tenders(self):
        self.client.get("/api/v1/tenders?page=1&page_size=20", headers=self.headers)

    @task(2)
    def filter_high_risk_tenders(self):
        self.client.get("/api/v1/tenders?page=1&page_size=20&risk_band=High", headers=self.headers)

    @task(2)
    def stats_overview(self):
        self.client.get("/api/v1/stats/overview", headers=self.headers)

    @task(1)
    def network_graph(self):
        self.client.get("/api/v1/network", headers=self.headers)

    @task(1)
    def list_buyers(self):
        self.client.get("/api/v1/buyers?page=1&page_size=20", headers=self.headers)

    @task(1)
    def export_labels(self):
        self.client.get("/api/v1/labels/export?format=json", headers=self.headers)
