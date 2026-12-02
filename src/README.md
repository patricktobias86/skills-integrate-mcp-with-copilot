# Mergington High School Activities API

A simple FastAPI application for viewing and managing extracurricular activities.

## Features

- View all available extracurricular activities
- Teachers can sign up and unregister students after logging in
- Everyone can view activity participants
- Search activities, filter by category, and sort by name or start time

## Getting Started

1. Install the dependencies:

   ```
   pip install fastapi uvicorn
   ```

2. Run the application:

   ```
   uvicorn src.app:app --reload
   ```

3. Open your browser and go to:
   - Application: http://localhost:8000/
   - API documentation: http://localhost:8000/docs
   - Alternative documentation: http://localhost:8000/redoc

## Teacher accounts

`src/teachers.json` starts empty, so no one can log in until an administrator
assigns an account. From the repository root, run the following command for
each teacher and enter their assigned password when prompted:

```sh
python -c 'import getpass, hashlib, json, secrets; from pathlib import Path; p = Path("src/teachers.json"); users = json.loads(p.read_text()); name = input("Username: "); password = getpass.getpass("Password: "); salt = secrets.token_bytes(16); users[name] = {"salt": salt.hex(), "password_hash": hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1).hex()}; p.write_text(json.dumps(users, indent=2) + "\n")'
```

Keep the credential file private and do not commit assigned accounts. Use
strong, unique passwords and HTTPS when deploying beyond localhost. Restarting
the server invalidates all logins; sessions expire after eight hours. Sessions
and activity changes are held in memory, so run a single server process.

## API Endpoints

| Method | Endpoint                                                          | Description                                                         |
| ------ | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| GET    | `/activities`                                                     | Get all activities with their details and current participant count |
| POST   | `/auth/login`                                                     | Exchange a JSON username and password for a teacher bearer token    |
| GET    | `/auth/session`                                                   | Check the current teacher session                                   |
| POST   | `/auth/logout`                                                    | Revoke the current teacher session                                  |
| POST   | `/activities/{activity_name}/signup?email=student@mergington.edu` | Sign up a student (teacher only)                                    |
| DELETE | `/activities/{activity_name}/unregister?email=student@mergington.edu` | Unregister a student (teacher only)                               |

Use HTTP bearer authentication with the login token for
the session, logout, signup and unregister endpoints.

## Data Model

The application uses a simple data model with meaningful identifiers:

1. **Activities** - Uses activity name as identifier:

   - Description
   - Category
   - Schedule
   - Start time (24-hour `HH:MM`, for sorting recurring activities by time of day)
   - Maximum number of participants allowed
   - List of student emails who are signed up

2. **Students** - Uses email as identifier:
   - Name
   - Grade level

All data is stored in memory, which means data will be reset when the server restarts.
