using System.Linq;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OutputCaching;
using TuitionWalaTopper.Api.Models;

namespace TuitionWalaTopper.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TestController : ControllerBase
{
    private static readonly string DbPath = Path.Combine(AppContext.BaseDirectory, "Data", "database.json");
    private static readonly SemaphoreSlim FileLock = new(1, 1);
    private static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };
    private static PlatformDatabase? _cache;

    private static string NormalizeMobile(string? mobile) =>
        new string((mobile ?? string.Empty).Where(char.IsDigit).ToArray());

    private static async Task<PlatformDatabase> ReadDbAsync()
    {
        if (_cache != null) return _cache;

        await FileLock.WaitAsync();
        try
        {
            if (_cache != null) return _cache;

            if (!System.IO.File.Exists(DbPath))
            {
                _cache = new PlatformDatabase();
                Directory.CreateDirectory(Path.GetDirectoryName(DbPath)!);
                await System.IO.File.WriteAllTextAsync(DbPath, JsonSerializer.Serialize(_cache, JsonOpts));
                return _cache;
            }

            var json = await System.IO.File.ReadAllTextAsync(DbPath);
            _cache = JsonSerializer.Deserialize<PlatformDatabase>(json) ?? new PlatformDatabase();
            return _cache;
        }
        finally
        {
            FileLock.Release();
        }
    }

    private static async Task WriteDbAsync(PlatformDatabase db)
    {
        await FileLock.WaitAsync();
        try
        {
            _cache = db;
            var json = JsonSerializer.Serialize(db, JsonOpts);
            await System.IO.File.WriteAllTextAsync(DbPath, json);
        }
        finally
        {
            FileLock.Release();
        }
    }

    private static int CalculateRank(PlatformDatabase db, string testId, int score)
    {
        var scores = db.Results
            .Where(r => r.TestId == testId)
            .Select(r => r.Score)
            .ToList();
        scores.Add(score);

        // Higher score gets rank 1
        return scores.Count(s => s > score) + 1;
    }

    // ---------------- AUTH & STUDENT MANAGEMENT ----------------

    [HttpPost("auth/student")]
    public async Task<IActionResult> StudentAuth([FromBody] StudentLoginRequest req)
    {
        var name = req.Name?.Trim() ?? string.Empty;
        var mobile = NormalizeMobile(req.Mobile);
        var password = req.Password?.Trim() ?? string.Empty;

        if (mobile.Length < 10 || string.IsNullOrWhiteSpace(password))
            return BadRequest(new { message = "Sahi 10-digit Mobile Number aur Password zaroori hai." });

        var db = await ReadDbAsync();
        var existing = db.Students.FirstOrDefault(s => NormalizeMobile(s.Mobile) == mobile);

        if (req.IsSignup)
        {
            if (string.IsNullOrWhiteSpace(name))
                return BadRequest(new { message = "Signup ke liye Student Name zaroori hai." });

            if (existing != null)
                return Conflict(new { message = "Ye mobile number pehle se registered hai. Login tab use karein." });

            var created = new StudentAccount
            {
                Name = name,
                Mobile = mobile,
                Password = password,
                IsApproved = false, // Admin approval required
                RegisteredAt = DateTime.UtcNow
            };
            db.Students.Add(created);
            await WriteDbAsync(db);

            return Ok(new
            {
                message = "Signup successful! Admin approval ke baad aap login kar sakenge.",
                pendingApproval = true
            });
        }

        // Login flow
        if (existing == null)
            return Unauthorized(new { message = "Account nahi mila. Pehle Signup karein." });

        if (!string.IsNullOrWhiteSpace(name) &&
            !existing.Name.Equals(name, StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { message = "Naam aur Mobile Number match nahi kar rahe." });
        }

        if (existing.Password != password)
            return Unauthorized(new { message = "Galat password." });

        if (!existing.IsApproved)
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                message = "Aapka account abhi Admin se approve nahi hua hai."
            });

        return Ok(new
        {
            message = "Login successful",
            student = new
            {
                existing.Id,
                existing.Name,
                existing.Mobile,
                existing.IsApproved
            }
        });
    }

    [HttpGet("admin/students")]
    public async Task<IActionResult> GetAllStudents()
    {
        var db = await ReadDbAsync();
        var safeList = db.Students
            .OrderByDescending(s => s.RegisteredAt)
            .Select(s => new
            {
                s.Id,
                s.Name,
                s.Mobile,
                s.IsApproved,
                s.RegisteredAt
            });
        return Ok(safeList);
    }

    [HttpPost("admin/students/{id}/approve")]
    public async Task<IActionResult> ApproveStudent(string id)
    {
        var db = await ReadDbAsync();
        var student = db.Students.FirstOrDefault(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student nahi mila." });

        student.IsApproved = true;
        await WriteDbAsync(db);
        return Ok(new { message = "Student approved", student.Id, student.IsApproved });
    }

    [HttpDelete("admin/students/{id}")]
    public async Task<IActionResult> DeleteStudent(string id)
    {
        var db = await ReadDbAsync();
        var student = db.Students.FirstOrDefault(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student nahi mila." });

        db.Students.Remove(student);
        await WriteDbAsync(db);
        return Ok(new { message = "Student deleted" });
    }

    // ---------------- DASHBOARD & CLASSES ----------------

    [HttpGet("dashboard")]
    [OutputCache(Duration = 5)]
    public async Task<ActionResult<AdminDashboardSummary>> GetDashboard()
    {
        var db = await ReadDbAsync();
        return Ok(new AdminDashboardSummary
        {
            TotalStudents = db.BaseStudents + db.Students.Count,
            TotalTests = db.Tests.Count,
            TotalClasses = db.Classes.Count,
            PendingApprovals = db.Students.Count(s => !s.IsApproved)
        });
    }

    [HttpGet("all-classes")]
    [OutputCache(Duration = 5)]
    public async Task<ActionResult<IEnumerable<ClassItem>>> GetAllClasses([FromQuery] string? subject = null)
    {
        var db = await ReadDbAsync();
        var query = db.Classes.AsEnumerable();

        if (!string.IsNullOrWhiteSpace(subject) && !subject.Equals("All", StringComparison.OrdinalIgnoreCase))
            query = query.Where(c => c.Subject.Equals(subject.Trim(), StringComparison.OrdinalIgnoreCase));

        return Ok(query.OrderByDescending(c => c.CreatedAt).ToList());
    }

    [HttpPost("add-class")]
    public async Task<IActionResult> AddClass([FromBody] ClassItem model)
    {
        if (string.IsNullOrWhiteSpace(model.Title) || string.IsNullOrWhiteSpace(model.VideoUrl))
            return BadRequest(new { message = "Class Title aur Video URL zaroori hai." });

        model.Id = Guid.NewGuid().ToString("N")[..8];
        model.CreatedAt = DateTime.UtcNow;
        if (string.IsNullOrWhiteSpace(model.Date))
            model.Date = DateTime.UtcNow.ToString("yyyy-MM-dd");

        var db = await ReadDbAsync();
        db.Classes.Add(model);
        await WriteDbAsync(db);

        return Ok(new { message = "Class added", data = model });
    }

    // ---------------- MOCK TESTS, SUBMIT & RESULTS ----------------

    [HttpGet("all-tests")]
    [OutputCache(Duration = 5)]
    public async Task<ActionResult<IEnumerable<MockTestItem>>> GetAllTests()
    {
        var db = await ReadDbAsync();
        return Ok(db.Tests.OrderByDescending(t => t.CreatedAt).ToList());
    }

    [HttpPost("add-test")]
    public async Task<IActionResult> AddTest([FromBody] MockTestItem model)
    {
        if (string.IsNullOrWhiteSpace(model.Title) || model.Questions.Count == 0)
            return BadRequest(new { message = "Test Title aur kam se kam 1 MCQ question zaroori hai." });

        model.Id = Guid.NewGuid().ToString("N")[..8];
        model.TimerMinutes = model.TimerMinutes > 0 ? model.TimerMinutes : 5;
        model.CreatedAt = DateTime.UtcNow;

        foreach (var q in model.Questions)
        {
            if (string.IsNullOrWhiteSpace(q.Id))
                q.Id = Guid.NewGuid().ToString("N")[..8];
            q.CorrectOption = (q.CorrectOption ?? "A").Trim().ToUpperInvariant();
            if (q.Marks <= 0) q.Marks = 1;
        }

        var db = await ReadDbAsync();
        db.Tests.Add(model);
        await WriteDbAsync(db);

        return Ok(new { message = "Mock test created", data = model });
    }

    [HttpPost("submit-test")]
    public async Task<ActionResult<TestResultRecord>> SubmitTest([FromBody] SubmitTestRequest req)
    {
        var db = await ReadDbAsync();
        var test = db.Tests.FirstOrDefault(t => t.Id == req.TestId) ?? db.Tests.FirstOrDefault();
        if (test == null)
            return NotFound(new { message = "Mock test nahi mila." });

        var mobile = NormalizeMobile(req.StudentMobile);
        var student = db.Students.FirstOrDefault(s =>
            (!string.IsNullOrWhiteSpace(req.StudentId) && s.Id == req.StudentId) ||
            (!string.IsNullOrWhiteSpace(mobile) && NormalizeMobile(s.Mobile) == mobile));

        if (student != null && !student.IsApproved)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Student approved nahi hai." });

        int score = 0;
        int totalMarks = 0;
        int correctCount = 0;
        int wrongCount = 0;
        var evaluations = new List<QuestionEvaluation>();

        foreach (var q in test.Questions)
        {
            totalMarks += q.Marks;
            req.Answers.TryGetValue(q.Id, out var chosenRaw);
            var chosen = (chosenRaw ?? string.Empty).Trim().ToUpperInvariant();
            var correct = (q.CorrectOption ?? "A").Trim().ToUpperInvariant();

            bool isCorrect = !string.IsNullOrWhiteSpace(chosen) && chosen == correct;
            int awarded = isCorrect ? q.Marks : 0;

            if (isCorrect)
            {
                score += awarded;
                correctCount++;
            }
            else if (!string.IsNullOrWhiteSpace(chosen))
            {
                wrongCount++;
            }

            evaluations.Add(new QuestionEvaluation
            {
                QuestionId = q.Id,
                QuestionText = q.QuestionText,
                OptionA = q.OptionA,
                OptionB = q.OptionB,
                OptionC = q.OptionC,
                OptionD = q.OptionD,
                SelectedOption = chosen,
                CorrectOption = correct,
                IsCorrect = isCorrect,
                MarksAwarded = awarded,
                MaxMarks = q.Marks,
                Explanation = q.Explanation
            });
        }

        var rank = CalculateRank(db, test.Id, score);

        var record = new TestResultRecord
        {
            ResultId = Guid.NewGuid().ToString("N")[..8],
            TestId = test.Id,
            TestTitle = test.Title,
            StudentId = student?.Id ?? req.StudentId,
            StudentName = student?.Name ?? (string.IsNullOrWhiteSpace(req.StudentName) ? "Student" : req.StudentName.Trim()),
            StudentMobile = mobile,
            Score = score,
            TotalMarks = totalMarks,
            CorrectCount = correctCount,
            WrongCount = wrongCount,
            Rank = rank,
            TotalAttemptsForTest = db.Results.Count(r => r.TestId == test.Id) + 1,
            SubmittedAt = DateTime.UtcNow,
            Evaluations = evaluations
        };

        db.Results.Add(record);
        await WriteDbAsync(db);

        return Ok(record);
    }

    [HttpGet("student-progress")]
    [OutputCache(Duration = 5)]
    public async Task<ActionResult<IEnumerable<TestResultRecord>>> GetStudentProgress(
        [FromQuery] string? studentId = null,
        [FromQuery] string? mobile = null)
    {
        var cleanMobile = NormalizeMobile(mobile);
        var db = await ReadDbAsync();

        var records = db.Results
            .Where(r =>
                (!string.IsNullOrWhiteSpace(studentId) && r.StudentId == studentId) ||
                (!string.IsNullOrWhiteSpace(cleanMobile) && NormalizeMobile(r.StudentMobile) == cleanMobile))
            .OrderByDescending(r => r.SubmittedAt)
            .ToList();

        return Ok(records);
    }

    [HttpGet("admin/results")]
    [OutputCache(Duration = 5)]
    public async Task<IActionResult> GetAllResults()
    {
        var db = await ReadDbAsync();
        var ordered = db.Results
            .OrderByDescending(r => r.Score)
            .ThenBy(r => r.SubmittedAt)
            .Select(r => new
            {
                r.ResultId,
                r.TestTitle,
                r.StudentName,
                r.StudentMobile,
                r.Score,
                r.TotalMarks,
                r.Rank,
                r.SubmittedAt
            });

        return Ok(ordered);
    }
}