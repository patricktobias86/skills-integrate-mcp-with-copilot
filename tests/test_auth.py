import copy
import hashlib
import json
import socket
import tempfile
import threading
import time
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

import uvicorn

from src import app


class TeacherAuthTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.TemporaryDirectory()
        cls.original_teachers_file = app.teachers_file
        app.teachers_file = Path(cls.temp_dir.name) / "teachers.json"
        salt = b"test salt for auth"
        password_hash = hashlib.scrypt(b"test password", salt=salt, n=16384, r=8, p=1).hex()
        app.teachers_file.write_text(json.dumps({
            "teacher": {"salt": salt.hex(), "password_hash": password_hash}
        }))
        cls.original_activities = copy.deepcopy(app.activities)
        cls.socket = socket.socket()
        cls.socket.bind(("127.0.0.1", 0))
        cls.port = cls.socket.getsockname()[1]
        cls.server = uvicorn.Server(uvicorn.Config(app.app, log_level="error"))
        cls.thread = threading.Thread(target=cls.server.run, kwargs={"sockets": [cls.socket]}, daemon=True)
        cls.thread.start()
        for _ in range(100):
            if cls.server.started:
                break
            time.sleep(0.05)
        else:
            raise RuntimeError("Server did not start")

    @classmethod
    def tearDownClass(cls):
        cls.server.should_exit = True
        cls.thread.join(timeout=5)
        cls.socket.close()
        app.teachers_file = cls.original_teachers_file
        app.activities.clear()
        app.activities.update(cls.original_activities)
        app.sessions.clear()
        cls.temp_dir.cleanup()

    def request(self, path, method="GET", body=None, token=None):
        headers = {}
        if body is not None:
            body = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = "Bearer " + token
        request = Request(f"http://127.0.0.1:{self.port}{path}", data=body, headers=headers, method=method)
        try:
            response = urlopen(request)
        except HTTPError as error:
            response = error
        with response:
            return response.status, json.load(response)

    def test_public_roster_and_teacher_only_changes(self):
        status, activities = self.request("/activities")
        self.assertEqual(status, 200)
        name = next(iter(activities))
        email = "auth-test@example.org"
        signup = f"/activities/{quote(name, safe='')}/signup?email={quote(email)}"
        unregister = f"/activities/{quote(name, safe='')}/unregister?email={quote(email)}"
        self.assertEqual(self.request(signup, "POST")[0], 401)
        self.assertEqual(self.request(unregister, "DELETE", token="invalid")[0], 401)
        self.assertEqual(self.request("/auth/login", "POST", {"username": "teacher", "password": "wrong"})[0], 401)
        self.assertEqual(self.request("/auth/login", "POST", {"username": "unknown", "password": "test password"})[0], 401)

        status, result = self.request("/auth/login", "POST", {"username": "teacher", "password": "test password"})
        self.assertEqual(status, 200)
        token = result["token"]
        self.assertEqual(self.request("/auth/session", token=token), (200, {"username": "teacher"}))
        self.assertEqual(self.request(signup, "POST", token=token)[0], 200)
        self.assertIn(email, self.request("/activities")[1][name]["participants"])
        self.assertEqual(self.request(unregister, "DELETE", token=token)[0], 200)
        self.assertNotIn(email, self.request("/activities")[1][name]["participants"])
        self.assertEqual(self.request("/auth/logout", "POST", token=token)[0], 200)
        self.assertEqual(self.request(signup, "POST", token=token)[0], 401)

    def test_expired_session_is_rejected(self):
        _, result = self.request("/auth/login", "POST", {"username": "teacher", "password": "test password"})
        token = result["token"]
        app.sessions[token]["expires"] = time.monotonic() - 1
        self.assertEqual(self.request("/auth/session", token=token)[0], 401)
        self.assertNotIn(token, app.sessions)


if __name__ == "__main__":
    unittest.main()
