namespace TuitionWalaTopper.Api.Models;

public class StudentAccount
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string Name { get; set; } = string.Empty;
    public string Mobile { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public bool IsApproved { get; set; } = false;
    public DateTime RegisteredAt { get; set; } = DateTime.UtcNow;
}

public class StudentLoginRequest
{
    public string Name { get; set; } = string.Empty;
    public string Mobile { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public bool IsSignup { get; set; } = false;
}

public class ClassItem
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string Title { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Chapter { get; set; } = string.Empty;
    public string Date { get; set; } = string.Empty;
    public string VideoType { get; set; } = "youtube";
    public string VideoUrl { get; set; } = string.Empty;
    public string PdfUrl { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class McqQuestion
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string QuestionText { get; set; } = string.Empty;
    public string OptionA { get; set; } = string.Empty;
    public string OptionB { get; set; } = string.Empty;
    public string OptionC { get; set; } = string.Empty;
    public string OptionD { get; set; } = string.Empty;
    public string CorrectOption { get; set; } = "A";
    public int Marks { get; set; } = 1;
    public string Explanation { get; set; } = string.Empty;
}

public class MockTestItem
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string Title { get; set; } = string.Empty;
    public string Subject { get; set; } = "General";
    public int TimerMinutes { get; set; } = 5;
    public List<McqQuestion> Questions { get; set; } = new();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class SubmitTestRequest
{
    public string TestId { get; set; } = string.Empty;
    public string StudentId { get; set; } = string.Empty;
    public string StudentName { get; set; } = string.Empty;
    public string StudentMobile { get; set; } = string.Empty;
    public Dictionary<string, string> Answers { get; set; } = new();
}

public class QuestionEvaluation
{
    public string QuestionId { get; set; } = string.Empty;
    public string QuestionText { get; set; } = string.Empty;
    public string OptionA { get; set; } = string.Empty;
    public string OptionB { get; set; } = string.Empty;
    public string OptionC { get; set; } = string.Empty;
    public string OptionD { get; set; } = string.Empty;
    public string SelectedOption { get; set; } = string.Empty;
    public string CorrectOption { get; set; } = "A";
    public bool IsCorrect { get; set; }
    public int MarksAwarded { get; set; }
    public int MaxMarks { get; set; }
    public string Explanation { get; set; } = string.Empty;
}

public class TestResultRecord
{
    public string ResultId { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string TestId { get; set; } = string.Empty;
    public string TestTitle { get; set; } = string.Empty;
    public string StudentId { get; set; } = string.Empty;
    public string StudentName { get; set; } = string.Empty;
    public string StudentMobile { get; set; } = string.Empty;
    public int Score { get; set; }
    public int TotalMarks { get; set; }
    public int CorrectCount { get; set; }
    public int WrongCount { get; set; }
    public int Rank { get; set; }
    public int TotalAttemptsForTest { get; set; }
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public List<QuestionEvaluation> Evaluations { get; set; } = new();
}

public class AdminDashboardSummary
{
    public int TotalStudents { get; set; }
    public int TotalTests { get; set; }
    public int TotalClasses { get; set; }
    public int PendingApprovals { get; set; }
}

public class PlatformDatabase
{
    public int BaseStudents { get; set; } = 2145;
    public List<StudentAccount> Students { get; set; } = new();
    public List<ClassItem> Classes { get; set; } = new();
    public List<MockTestItem> Tests { get; set; } = new();
    public List<TestResultRecord> Results { get; set; } = new();
}