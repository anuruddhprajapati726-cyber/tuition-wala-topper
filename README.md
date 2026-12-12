# Tuition Wala Topper

Full-stack coaching platform for online classes and MCQ mock tests built with a vanilla **HTML/CSS/JS** frontend and a **.NET Web API** backend.

> **Current Status:** Working Full-Stack MVP (local development setup using JSON file persistence).

## Features

### Student Portal
- **Signup & Login:** Register with name, mobile number, and password; login after admin approval.
- **Online Classes & Notes:** Filter by subject, watch embedded YouTube or MP4 lectures, and open/download PDF notes side by side.
- **Mock Test Engine:** Countdown timer, question palette (`Attempted`, `Marked`, `Not Attempted`), `Previous` / `Next` navigation, and auto-submit on timeout.
- **Result & Explanations:** View score, rank, correct/wrong count, and question-wise explanations.
- **My Progress:** Track attempted tests, best rank, average score, and past solutions.

### Admin (Teacher) Panel
- **Dashboard:** View total students, total tests, total classes, and pending approvals.
- **Manage Students:** Approve new student signups or delete student accounts.
- **Upload Class:** Add class title, subject, chapter, date, YouTube/MP4 video link, and PDF notes URL.
- **Create Mock Test:** Create timed MCQ tests with options (A–D), correct answer, marks, and explanations.
- **Results:** Check student submissions, scores, and ranks.

## Project Structure

- `frontend/` — `index.html`, `style.css`, and `script.js` (including light/dark theme toggle)
- `backend/TuitionWalaTopper.Api/` — `Controllers/TestController.cs`, `Models/AppModels.cs`, `Data/database.json`, and `Program.cs`

## Run Locally

### 1. Start Backend (.NET API)
```bash
cd backend/TuitionWalaTopper.Api
dotnet run --urls="http://localhost:5000"