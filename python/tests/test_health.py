from fastapi.testclient import TestClient
from app.main import app


def test_health():
	client = TestClient(app)
	r = client.get("/py/health")
	assert r.status_code == 200
	assert r.json()["ok"] is True


def test_report_generate_accepted_202():
	client = TestClient(app)
	body = {"projectNo": "P100", "range": "2025Q1"}
	r = client.post("/py/report/generate", json=body)
	assert r.status_code == 202
	data = r.json()
	assert "taskId" in data and isinstance(data["taskId"], str) and len(data["taskId"]) > 0

	# query status should return accepted initially
	s = client.get(f"/py/report/{data['taskId']}")
	assert s.status_code == 200
	assert s.json()["status"] in {"accepted", "processing", "completed", "failed"}


def test_report_status_404_and_500():
	client = TestClient(app)
	# not found
	nf = client.get("/py/report/does-not-exist")
	assert nf.status_code == 404
	# forced 500
	fe = client.get("/py/report/force-500")
	assert fe.status_code == 500

