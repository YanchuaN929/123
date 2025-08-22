from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import uuid

app = FastAPI(title="OA FastAPI Service")


@app.get("/py/health")
def health():
	return {"ok": True}


class ReportRequest(BaseModel):
	projectNo: str
	range: str


@app.post("/py/report/generate", status_code=202)
def generate_report(req: ReportRequest):
	task_id = str(uuid.uuid4())
	_REPORTS[task_id] = "accepted"
	return {"taskId": task_id}


# In-memory task store (simplified)
_REPORTS: dict[str, str] = {}


@app.get("/py/report/{taskId}")
def get_report_status(taskId: str):
	# testing hook: simulate server error
	if taskId == "force-500":
		raise HTTPException(status_code=500, detail="forced error for testing")
	status = _REPORTS.get(taskId)
	if not status:
		raise HTTPException(status_code=404, detail="task not found")
	return {"taskId": taskId, "status": status}

