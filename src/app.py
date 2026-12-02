"""
High School Management System API

A super simple FastAPI application that allows students to view and sign up
for extracurricular activities at Mergington High School.
"""

from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
import hashlib
import json
import os
import secrets
import time
from pathlib import Path

app = FastAPI(title="Mergington High School API",
              description="API for viewing and signing up for extracurricular activities")

# Mount the static files directory
current_dir = Path(__file__).parent
app.mount("/static", StaticFiles(directory=os.path.join(Path(__file__).parent,
          "static")), name="static")

with (current_dir / "activities.json").open() as activities_file:
    activities = json.load(activities_file)

teachers_file = current_dir / "teachers.json"
sessions = {}
bearer = HTTPBearer(auto_error=False)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=1024)


def require_teacher(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    token = credentials.credentials if credentials else None
    session = sessions.get(token)
    if not session or session["expires"] <= time.monotonic():
        if token:
            sessions.pop(token, None)
        raise HTTPException(status_code=401, detail="Teacher login required",
                            headers={"WWW-Authenticate": "Bearer"})
    return token


@app.post("/auth/login")
def login(login_request: LoginRequest):
    with teachers_file.open() as file:
        teachers = json.load(file)
    entry = teachers.get(login_request.username)
    # Perform the same password derivation for unknown usernames.
    salt = bytes.fromhex(entry["salt"]) if entry else bytes(16)
    expected = entry["password_hash"] if entry else "0" * 64
    password_hash = hashlib.scrypt(login_request.password.encode(), salt=salt,
                                   n=16384, r=8, p=1).hex()
    if not secrets.compare_digest(password_hash, expected) or not entry:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    now = time.monotonic()
    for token, session in list(sessions.items()):
        if session["expires"] <= now:
            sessions.pop(token, None)
    token = secrets.token_urlsafe(32)
    sessions[token] = {"username": login_request.username, "expires": now + 8 * 60 * 60}
    return {"token": token, "username": login_request.username}


@app.get("/auth/session")
def get_session(token: str = Depends(require_teacher)):
    return {"username": sessions[token]["username"]}


@app.post("/auth/logout")
def logout(token: str = Depends(require_teacher)):
    sessions.pop(token, None)
    return {"message": "Logged out"}


@app.get("/")
def root():
    return RedirectResponse(url="/static/index.html")


@app.get("/activities")
def get_activities():
    return activities


@app.post("/activities/{activity_name}/signup")
def signup_for_activity(activity_name: str, email: str, token: str = Depends(require_teacher)):
    """Sign up a student for an activity"""
    # Validate activity exists
    if activity_name not in activities:
        raise HTTPException(status_code=404, detail="Activity not found")

    # Get the specific activity
    activity = activities[activity_name]

    # Validate student is not already signed up
    if email in activity["participants"]:
        raise HTTPException(
            status_code=400,
            detail="Student is already signed up"
        )

    # Add student
    activity["participants"].append(email)
    return {"message": f"Signed up {email} for {activity_name}"}


@app.delete("/activities/{activity_name}/unregister")
def unregister_from_activity(activity_name: str, email: str, token: str = Depends(require_teacher)):
    """Unregister a student from an activity"""
    # Validate activity exists
    if activity_name not in activities:
        raise HTTPException(status_code=404, detail="Activity not found")

    # Get the specific activity
    activity = activities[activity_name]

    # Validate student is signed up
    if email not in activity["participants"]:
        raise HTTPException(
            status_code=400,
            detail="Student is not signed up for this activity"
        )

    # Remove student
    activity["participants"].remove(email)
    return {"message": f"Unregistered {email} from {activity_name}"}
