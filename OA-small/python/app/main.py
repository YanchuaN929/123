from fastapi import FastAPI

app = FastAPI(title="OA FastAPI Service")


@app.get("/py/health")
def health():
	return {"ok": True}


