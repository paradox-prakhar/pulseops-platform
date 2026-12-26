"""Local, read-only incident intelligence. Only a trusted local receiver can append evidence."""
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
db_path = os.environ.get("OPS_DB", "/data/incidents.sqlite")
token = Path("/auth/token").read_text()
if not re.fullmatch("[0-9a-f]{64}", token):
    raise RuntimeError("Invalid receiver configuration")

def database():
    db = sqlite3.connect(db_path, timeout=5)
    db.row_factory = sqlite3.Row
    return db

with closing(database()) as db:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS incident (
      key TEXT PRIMARY KEY, title TEXT NOT NULL, severity TEXT NOT NULL, state TEXT NOT NULL,
      created REAL NOT NULL, updated REAL NOT NULL, owner TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS event (
      seq INTEGER PRIMARY KEY, incident TEXT NOT NULL, state TEXT NOT NULL, note TEXT NOT NULL,
      ts REAL NOT NULL, UNIQUE(incident,state));
    CREATE TABLE IF NOT EXISTS stage (
      run TEXT NOT NULL, share INTEGER NOT NULL, samples INTEGER NOT NULL, errors INTEGER NOT NULL,
      p95 REAL NOT NULL, risk INTEGER NOT NULL, verdict TEXT NOT NULL, ts REAL NOT NULL,
      PRIMARY KEY(run,share));
    """)

@app.middleware("http")
async def local_headers(request, next_call):
    if request.headers.get('host','').split(':')[0] not in {'127.0.0.1','localhost','operations','operations.monitoring.svc.cluster.local'}:
        from fastapi.responses import Response
        return Response(status_code=403)
    response = await next_call(request)
    response.headers.update({"X-Content-Type-Options":"nosniff","Cache-Control":"no-store",
        "Content-Security-Policy":"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"})
    return response

@app.get("/")
def home():
    return FileResponse("index.html")

@app.get("/desk.css")
def css():
    return FileResponse("desk.css")

@app.get("/desk.js")
def js():
    return FileResponse("desk.js")

def authorize(header):
    if not secrets.compare_digest((header or '').encode(), ('Bearer '+token).encode()):
        raise HTTPException(401,"Local receiver authentication required")

titles = {
    "CampusFlowScrapeUnavailable": ("Metrics endpoint unavailable","The scraper lost contact with the workload.","Check pod readiness, the metrics service and network rules."),
    "CampusFlowAvailabilityBudgetSpent": ("Availability budget exhausted","The API returned too many server errors.","Compare 5xx rates against the previous revision and inspect recent traces."),
    "CampusFlowSlowAPI": ("High API latency","The measured p95 exceeded the configured threshold.","Compare database spans with end-to-end request durations."),
    "CampusCanaryFailed": ("Development canary rejected","The candidate failed the release checks while serving isolated test requests.","Keep the stable revision and inspect the candidate configuration before retrying.")
}
states = ["DETECTED","ACKNOWLEDGED","INVESTIGATING","MITIGATING","RESOLVED","CLOSED"]

def record(db,key,code,state,note):
    now=time.time()
    old=db.execute("SELECT state FROM incident WHERE key=?", (key,)).fetchone()
    if old and states.index(old[0]) >= states.index(state):
        return
    if not old and state!="DETECTED":
        return
    db.execute("""INSERT INTO incident VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(key) DO UPDATE SET state=excluded.state,updated=excluded.updated""",
        (key,code,"SEV3" if code=="CampusCanaryFailed" else "SEV2",state,now,now,"Release checks" if code=="CampusCanaryFailed" else "Local operator"))
    db.execute("INSERT OR IGNORE INTO event(incident,state,note,ts) VALUES(?,?,?,?)",(key,state,note,now))

@app.post("/alerts")
def alerts(body:dict,authorization:str|None=Header(None)):
    authorize(authorization)
    with closing(database()) as db,db:
        db.execute("BEGIN IMMEDIATE")
        for a in body.get("alerts",[])[:50]:
            labels=a.get("labels",{})
            code=labels.get("alertname")
            if code not in titles: continue
            if code=="CampusCanaryFailed":
                key=labels.get("run","")
                if not re.fullmatch("[a-f0-9]{16}",key): continue
            else:
                import hashlib
                key=hashlib.sha256((code+str(a.get("startsAt"))).encode()).hexdigest()[:16]
            if a.get("status")=="firing":
                record(db,key,code,"DETECTED",titles[code][0]+" · Alertmanager")
            elif a.get("status")=="resolved" and code!="CampusCanaryFailed":
                record(db,key,code,"RESOLVED","Alertmanager reports the alert condition cleared.")
    return {"received":True}

class Sample(BaseModel):
    model_config=ConfigDict(extra='forbid', allow_inf_nan=False)
    run:str=Field(pattern='^[a-f0-9]{16}$')
    share:Literal[5,25,50,100]
    samples:int=Field(ge=1,le=500)
    errors:int=Field(ge=0,le=500)
    p95:float=Field(ge=0,le=60000)
    risk:int=Field(ge=0,le=100)
    verdict:Literal['PASS','BLOCK','ABORT']

@app.post("/stage")
def stage(s:Sample,authorization:str|None=Header(None)):
    authorize(authorization)
    if s.errors>s.samples: raise HTTPException(422,"Invalid count")
    with closing(database()) as db,db:
        db.execute("INSERT OR IGNORE INTO stage VALUES (?,?,?,?,?,?,?,?)",(s.run,s.share,s.samples,s.errors,s.p95,s.risk,s.verdict,time.time()))
    return {"stored":True}

@app.post("/verified/{key}")
def verified(key:str,proof:dict,authorization:str|None=Header(None)):
    authorize(authorization)
    if proof!={"stable":3,"candidateTraffic":0}: raise HTTPException(409,"Three passing checks required")
    with closing(database()) as db,db:
        db.execute("BEGIN IMMEDIATE")
        sample=db.execute("SELECT * FROM stage WHERE run=? AND verdict='ABORT'",(key,)).fetchone()
        incident=db.execute("SELECT * FROM incident WHERE key=? AND title='CampusCanaryFailed'",(key,)).fetchone()
        if not sample or not incident: raise HTTPException(409,"Alert and failed sample required")
        for state,note in [
          ("ACKNOWLEDGED","Received by local release checks."),
          ("INVESTIGATING",f"{sample['errors']} of {sample['samples']} candidate responses failed at {sample['share']}% test traffic."),
          ("MITIGATING","The test router stopped sending requests to the candidate."),
          ("RESOLVED","The stable endpoint passed three consecutive checks. Customer traffic remained on the stable revision."),
          ("CLOSED","Rehearsal recorded. Review the configuration before a new release.")]:
            record(db,key,"CampusCanaryFailed",state,note)
    return {"state":"CLOSED"}

def report(db,row):
    events=[dict(e) for e in db.execute("SELECT seq,state,note,ts FROM event WHERE incident=? ORDER BY seq",(row['key'],))]
    title,cause,action=titles[row["title"]]
    return {**dict(row),"title":title,"events":events,"analysis":{
       "incident_summary":title,"probable_cause":cause,"confidence":"medium" if len(events)>2 else "low",
       "supporting_evidence":[f"E{e['seq']}" for e in events],"affected_services":["CampusFlow"],
       "alternative_explanations":["Network interruption or a delayed dependency response."],
       "recommended_actions":[action],"verification_steps":["Check readiness and confirm traffic and error rates in Grafana."]}}

@app.get("/incidents")
def incidents():
    with closing(database()) as db:
        return [report(db,r) for r in db.execute("SELECT * FROM incident ORDER BY updated DESC LIMIT 30")]

@app.get("/history")
def history():
    with closing(database()) as db:
        return [dict(r) for r in db.execute("SELECT * FROM stage ORDER BY ts DESC LIMIT 12")]

queries={
    "healthy":'min(up{job="campusflow"})',
    "queue":'sum(max by (canteen) (campus_active_queue))',
    "collected":'sum(campus_completed_orders_total)',
    "availability":'campus:availability:ratio5m',
    "budget":'campus:budget_remaining:ratio5m',
    "p95":'histogram_quantile(0.95,sum by (le) (rate(campus_http_duration_bucket[5m])))',
    "requests":'sum(increase(campus_http_requests_total[5m]))',
}

def query(expr):
    try:
        with urllib.request.urlopen("http://prometheus:9090/api/v1/query?"+urllib.parse.urlencode({"query":expr}),timeout=2) as r:
            number=float(json.load(r)["data"]["result"][0]["value"][1])
            if abs(number)<1e15: return number
    except (OSError,ValueError,KeyError,IndexError): pass
    return None

@app.get("/overview")
def overview():
    with ThreadPoolExecutor(max_workers=4) as pool:
        values=dict(zip(queries,pool.map(query,queries.values())))
    if (values["requests"] or 0)<20:
        for k in ["availability","budget","p95"]: values[k]=None
    return {**values,"time":datetime.now(timezone.utc).isoformat()}
