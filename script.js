const API_BASE =" https://anuruddhprajapati726-cyber.github.io/tuition-wala-topper";
const ADMIN_USER = "admin";
const ADMIN_PASS = "topper@123";

let session = JSON.parse(sessionStorage.getItem("twt_session_v2") || "null");
let studentAuthMode = "login"; // "login" or "signup"

let allClasses = [];
let filteredClasses = [];
let activeClass = null;
let currentSubjectFilter = "All";

let allTests = [];
let activeTest = null;
let currentQIndex = 0;
let userAnswers = {}; // questionId -> "A" | "B" | "C" | "D"
let markedQuestions = {}; // questionId -> true
let testTimerInterval = null;
let testSecondsLeft = 0;

let latestResultRecord = null;
let studentProgressList = [];

document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    addMcqDraftCard();
    applySession();
});

// ---------------- THEME ----------------
function initTheme() {
    const saved = localStorage.getItem("twt_theme") || "light";
    applyTheme(saved);
}

function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("twt_theme", theme);
    document.querySelectorAll(".theme-label").forEach(el => {
        el.innerText = theme === "dark" ? "☀️ Light" : "🌙 Dark";
    });
}

function toggleTheme() {
    const curr = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(curr === "dark" ? "light" : "dark");
}

// ---------------- AUTH ----------------
function switchAuthTab(role) {
    hideMsg("student-auth-msg");
    hideMsg("admin-auth-msg");
    const isStu = role === "student";
    document.getElementById("tab-student").classList.toggle("active", isStu);
    document.getElementById("tab-admin").classList.toggle("active", !isStu);
    document.getElementById("student-auth-box").classList.toggle("hidden", !isStu);
    document.getElementById("admin-auth-form").classList.toggle("hidden", isStu);
}

function setStudentAuthMode(mode) {
    studentAuthMode = mode;
    hideMsg("student-auth-msg");
    const isSignup = mode === "signup";
    document.getElementById("mode-login").classList.toggle("active", !isSignup);
    document.getElementById("mode-signup").classList.toggle("active", isSignup);
    document.getElementById("student-name-label").innerText = isSignup
        ? "Student Full Name *"
        : "Student Name (Optional)";
    document.getElementById("stu-auth-name").required = isSignup;
    document.getElementById("student-auth-submit").innerText = isSignup
        ? "Create Account (Signup) →"
        : "Student Login →";
}

function showMsg(id, text, type = "error") {
    const el = document.getElementById(id);
    el.innerText = text;
    el.className = `msg-box ${type}`;
}

function hideMsg(id) {
    const el = document.getElementById(id);
    el.innerText = "";
    el.className = "msg-box hidden";
}

async function handleStudentAuth(e) {
    e.preventDefault();
    hideMsg("student-auth-msg");

    const name = document.getElementById("stu-auth-name").value.trim();
    const mobile = document.getElementById("stu-auth-mobile").value.replace(/\D/g, "");
    const password = document.getElementById("stu-auth-password").value;

    if (mobile.length < 10) {
        showMsg("student-auth-msg", "10-digit mobile number darj karein.", "error");
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/auth/student`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name,
                mobile,
                password,
                isSignup: studentAuthMode === "signup"
            })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            showMsg("student-auth-msg", data.message || "Authentication failed.", "error");
            return;
        }

        if (studentAuthMode === "signup") {
            showMsg("student-auth-msg", data.message || "Signup successful! Admin approval ka wait karein.", "success");
            e.target.reset();
            return;
        }

        session = {
            role: "student",
            id: data.student.id,
            name: data.student.name,
            mobile: data.student.mobile
        };
        sessionStorage.setItem("twt_session_v2", JSON.stringify(session));
        applySession();
    } catch {
        showMsg("student-auth-msg", "Backend connect nahi ho raha. Port 5000 check karein.", "error");
    }
}

function handleAdminLogin(e) {
    e.preventDefault();
    hideMsg("admin-auth-msg");
    const u = document.getElementById("admin-auth-user").value.trim();
    const p = document.getElementById("admin-auth-pass").value;

    if (u === ADMIN_USER && p === ADMIN_PASS) {
        session = { role: "admin", name: "Admin" };
        sessionStorage.setItem("twt_session_v2", JSON.stringify(session));
        applySession();
    } else {
        showMsg("admin-auth-msg", "Galat Admin username ya password.", "error");
    }
}

function logoutUser() {
    clearInterval(testTimerInterval);
    testTimerInterval = null;
    session = null;
    sessionStorage.removeItem("twt_session_v2");
    document.getElementById("auth-gate").classList.remove("hidden");
    document.getElementById("app-shell").classList.add("hidden");
}

async function applySession() {
    if (!session) {
        document.getElementById("auth-gate").classList.remove("hidden");
        document.getElementById("app-shell").classList.add("hidden");
        return;
    }

    document.getElementById("auth-gate").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");

    if (session.role === "admin") {
        document.getElementById("session-chip").innerText = "Admin";
        document.getElementById("student-nav").classList.add("hidden");
        document.getElementById("admin-nav").classList.remove("hidden");
        await showAdminPage("dashboard");
    } else {
        document.getElementById("session-chip").innerText = `${session.name} • ${session.mobile}`;
        document.getElementById("welcome-student-text").innerText = `Swagat hai ${session.name}! Latest classes dekhein ya mock test start karein.`;
        document.getElementById("student-nav").classList.remove("hidden");
        document.getElementById("admin-nav").classList.add("hidden");
        await refreshStudentData();
        showStudentPage("home");
    }
}

function goHomeByRole() {
    if (!session) return;
    if (session.role === "admin") showAdminPage("dashboard");
    else showStudentPage("home");
}

function toggleMobileMenu() {
    if (!session) return;
    const navId = session.role === "admin" ? "admin-nav" : "student-nav";
    document.getElementById(navId).classList.toggle("open");
}

// ---------------- STUDENT NAVIGATION & DATA ----------------
async function refreshStudentData() {
    await Promise.all([loadClasses(), loadTests(), loadStudentProgress()]);
    renderStudentHome();
}

function showStudentPage(page) {
    if (!session || session.role !== "student") return;
    document.querySelectorAll(".page-section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll("#student-nav a").forEach(a => a.classList.remove("active"));

    document.getElementById(`page-stu-${page}`).classList.add("active");
    const link = document.getElementById(`nav-stu-${page}`);
    if (link) link.classList.add("active");
    document.getElementById("student-nav").classList.remove("open");

    if (page === "home") renderStudentHome();
    if (page === "classes") renderStudentClassesView();
    if (page === "test") renderTestSelector();
    if (page === "progress") renderStudentProgressTable();
}

function renderStudentHome() {
    const clsBox = document.getElementById("home-latest-classes");
    const tstBox = document.getElementById("home-upcoming-tests");

    clsBox.innerHTML = allClasses.slice(0, 3).map(c => `
        <div class="list-item" onclick="showStudentPage('classes'); selectClassById('${c.id}')">
            <div>
                <span class="pill blue">${escapeHtml(c.subject)} • ${escapeHtml(c.chapter)}</span>
                <h4 class="mt-4">${escapeHtml(c.title)}</h4>
                <small class="muted">${escapeHtml(c.date)}</small>
            </div>
            <span class="btn btn-outline btn-sm">Watch</span>
        </div>
    `).join("") || `<p class="muted">Abhi koi class available nahi hai.</p>`;

    tstBox.innerHTML = allTests.slice(0, 3).map(t => `
        <div class="list-item" onclick="showStudentPage('test'); startMockTestById('${t.id}')">
            <div>
                <span class="pill red">${escapeHtml(t.subject)} • ${t.timerMinutes} Min</span>
                <h4 class="mt-4">${escapeHtml(t.title)}</h4>
                <small class="muted">${t.questions.length} Questions</small>
            </div>
            <span class="btn btn-primary btn-sm">Start</span>
        </div>
    `).join("") || `<p class="muted">Abhi koi mock test available nahi hai.</p>`;
}

// ---------------- CLASSES (VIDEO + PDF SIDE BY SIDE) ----------------
async function loadClasses() {
    try {
        const res = await fetch(`${API_BASE}/all-classes`);
        if (res.ok) {
            allClasses = await res.json();
            filteredClasses = [...allClasses];
            if (!activeClass && allClasses.length > 0) activeClass = allClasses[0];
        }
    } catch {
        allClasses = [];
        filteredClasses = [];
    }
}

function filterClasses(subject, btnEl) {
    currentSubjectFilter = subject;
    document.querySelectorAll("#subject-filter-bar .filter-btn").forEach(b => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");

    filteredClasses = subject === "All"
        ? [...allClasses]
        : allClasses.filter(c => c.subject.toLowerCase() === subject.toLowerCase());

    if (filteredClasses.length > 0) activeClass = filteredClasses[0];
    renderStudentClassesView();
}

function selectClassById(id) {
    const found = allClasses.find(c => c.id === id);
    if (found) {
        activeClass = found;
        renderStudentClassesView();
    }
}

function toYouTubeEmbed(url) {
    try {
        const u = new URL(url);
        let id = "";
        if (u.hostname.includes("youtu.be")) id = u.pathname.replace("/", "").trim();
        else if (u.hostname.includes("youtube.com")) {
            if (u.pathname.startsWith("/embed/")) id = u.pathname.replace("/embed/", "").trim();
            else if (u.pathname.startsWith("/shorts/")) id = u.pathname.replace("/shorts/", "").trim();
            else id = u.searchParams.get("v") || "";
        }
        return id ? `https://www.youtube.com/embed/${id}?rel=0` : url;
    } catch {
        return url;
    }
}

function renderStudentClassesView() {
    const listEl = document.getElementById("student-chapter-list");
    const videoBox = document.getElementById("student-video-container");

    if (!filteredClasses.length) {
        listEl.innerHTML = `<p class="muted">Is subject mein koi class nahi hai.</p>`;
        videoBox.innerHTML = `<p class="muted" style="padding:20px;">No class selected</p>`;
        return;
    }

    if (!activeClass || !filteredClasses.some(c => c.id === activeClass.id)) {
        activeClass = filteredClasses[0];
    }

    listEl.innerHTML = filteredClasses.map(c => `
        <div class="list-item ${c.id === activeClass.id ? "active" : ""}" onclick="selectClassById('${c.id}')">
            <div>
                <small class="muted">${escapeHtml(c.subject)} • ${escapeHtml(c.chapter)}</small>
                <h4>${escapeHtml(c.title)}</h4>
                <small class="muted">${escapeHtml(c.date)}</small>
            </div>
        </div>
    `).join("");

    document.getElementById("active-cls-meta").innerText = `${activeClass.subject} • ${activeClass.chapter}`;
    document.getElementById("active-cls-title").innerText = activeClass.title;
    document.getElementById("active-cls-date").innerText = `Class Date: ${activeClass.date || "-"}`;

    if (activeClass.videoType === "mp4") {
        videoBox.innerHTML = `<video src="${escapeAttr(activeClass.videoUrl)}" controls preload="metadata"></video>`;
    } else {
        const embed = toYouTubeEmbed(activeClass.videoUrl);
        videoBox.innerHTML = `<iframe src="${escapeAttr(embed)}" title="Class Video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }

    const pdfLink = document.getElementById("active-cls-pdf-link");
    const pdfLabel = document.getElementById("active-cls-pdf-label");
    if (activeClass.pdfUrl) {
        pdfLink.href = activeClass.pdfUrl;
        pdfLink.classList.remove("hidden");
        pdfLabel.innerText = `${activeClass.title} - Notes PDF`;
    } else {
        pdfLink.classList.add("hidden");
        pdfLabel.innerText = "PDF Notes available nahi hain.";
    }
}

// ---------------- MOCK TEST + PALETTE + RESULT ----------------
async function loadTests() {
    try {
        const res = await fetch(`${API_BASE}/all-tests`);
        if (res.ok) allTests = await res.json();
    } catch {
        allTests = [];
    }
}

function renderTestSelector() {
    clearInterval(testTimerInterval);
    document.getElementById("test-selector-view").classList.remove("hidden");
    document.getElementById("test-runner-view").classList.add("hidden");
    document.getElementById("test-result-view").classList.add("hidden");

    const box = document.getElementById("available-tests-list");
    if (!allTests.length) {
        box.innerHTML = `<div class="card"><p class="muted">Abhi koi mock test publish nahi hua hai.</p></div>`;
        return;
    }

    box.innerHTML = allTests.map(t => {
        const totalMarks = t.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
        return `
            <div class="card">
                <span class="pill blue">${escapeHtml(t.subject)}</span>
                <h3 class="mt-12">${escapeHtml(t.title)}</h3>
                <p class="muted mt-8">${t.questions.length} MCQs • ${totalMarks} Marks • ${t.timerMinutes} Mins</p>
                <button type="button" class="btn btn-primary w-100 mt-16" onclick="startMockTestById('${t.id}')">
                    Start Test →
                </button>
            </div>
        `;
    }).join("");
}

function backToTestList() {
    renderTestSelector();
}

function startMockTestById(testId) {
    const found = allTests.find(t => t.id === testId);
    if (!found || !found.questions.length) return;

    activeTest = found;
    currentQIndex = 0;
    userAnswers = {};
    markedQuestions = {};
    testSecondsLeft = (found.timerMinutes || 5) * 60;

    document.getElementById("test-selector-view").classList.add("hidden");
    document.getElementById("test-result-view").classList.add("hidden");
    document.getElementById("test-runner-view").classList.remove("hidden");
    document.getElementById("runner-test-title").innerText = found.title;

    renderQuestionAndPalette();
    startCountdown();
}

function startCountdown() {
    clearInterval(testTimerInterval);
    updateTimerText();

    testTimerInterval = setInterval(() => {
        testSecondsLeft--;
        updateTimerText();
        if (testSecondsLeft <= 0) {
            clearInterval(testTimerInterval);
            submitActiveTest(true);
        }
    }, 1000);
}

function updateTimerText() {
    const mins = String(Math.floor(Math.max(0, testSecondsLeft) / 60)).padStart(2, "0");
    const secs = String(Math.max(0, testSecondsLeft) % 60).padStart(2, "0");
    document.getElementById("runner-timer").innerText = `${mins}:${secs}`;
}

function renderQuestionAndPalette() {
    if (!activeTest) return;
    const qs = activeTest.questions;
    const q = qs[currentQIndex];
    const selected = userAnswers[q.id] || "";

    document.getElementById("runner-q-progress").innerText = `Question ${currentQIndex + 1} of ${qs.length}`;
    document.getElementById("runner-q-marks").innerText = `Marks: +${q.marks || 1}`;
    document.getElementById("runner-q-text").innerText = `${currentQIndex + 1}. ${q.questionText}`;

    const opts = [
        { key: "A", val: q.optionA },
        { key: "B", val: q.optionB },
        { key: "C", val: q.optionC },
        { key: "D", val: q.optionD }
    ];

    document.getElementById("runner-options-box").innerHTML = opts.map(o => `
        <button type="button" class="opt-btn ${selected === o.key ? "selected" : ""}" onclick="chooseOption('${q.id}', '${o.key}')">
            <strong>${o.key}.</strong> <span>${escapeHtml(o.val)}</span>
        </button>
    `).join("");

    document.getElementById("prev-q-btn").disabled = currentQIndex === 0;
    document.getElementById("next-q-btn").disabled = currentQIndex === qs.length - 1;

    document.getElementById("question-palette").innerHTML = qs.map((item, idx) => {
        const isAttempted = Boolean(userAnswers[item.id]);
        const isMarked = Boolean(markedQuestions[item.id]);
        const isCurrent = idx === currentQIndex;
        let cls = "pal-btn";
        if (isMarked) cls += " marked";
        else if (isAttempted) cls += " attempted";
        if (isCurrent) cls += " current";
        return `<button type="button" class="${cls}" onclick="jumpToQuestion(${idx})">${idx + 1}</button>`;
    }).join("");
}

function chooseOption(qId, optKey) {
    userAnswers[qId] = optKey;
    renderQuestionAndPalette();
}

function clearCurrentAnswer() {
    const q = activeTest.questions[currentQIndex];
    delete userAnswers[q.id];
    renderQuestionAndPalette();
}

function toggleMarkCurrentQuestion() {
    const q = activeTest.questions[currentQIndex];
    if (markedQuestions[q.id]) delete markedQuestions[q.id];
    else markedQuestions[q.id] = true;
    renderQuestionAndPalette();
}

function prevQuestion() {
    if (currentQIndex > 0) {
        currentQIndex--;
        renderQuestionAndPalette();
    }
}

function nextQuestion() {
    if (currentQIndex < activeTest.questions.length - 1) {
        currentQIndex++;
        renderQuestionAndPalette();
    }
}

function jumpToQuestion(idx) {
    currentQIndex = idx;
    renderQuestionAndPalette();
}

function confirmAndSubmitTest() {
    if (!confirm("Kya aap sure hain ki aap test submit karna chahte hain?")) return;
    submitActiveTest(false);
}

async function submitActiveTest(autoSubmitted) {
    clearInterval(testTimerInterval);
    if (!activeTest || !session) return;

    try {
        const res = await fetch(`${API_BASE}/submit-test`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                testId: activeTest.id,
                studentId: session.id,
                studentName: session.name,
                studentMobile: session.mobile,
                answers: userAnswers
            })
        });

        if (!res.ok) {
            alert("Test submit karne mein problem aayi.");
            return;
        }

        const record = await res.json();
        latestResultRecord = record;
        await loadStudentProgress();
        renderResultView(record, autoSubmitted);
    } catch {
        alert("Server se connect nahi ho paya.");
    }
}

function renderResultView(record, autoSubmitted = false) {
    document.getElementById("test-selector-view").classList.add("hidden");
    document.getElementById("test-runner-view").classList.add("hidden");
    document.getElementById("test-result-view").classList.remove("hidden");

    document.getElementById("res-test-title").innerText = autoSubmitted
        ? `${record.testTitle} (Time Up - Auto Submitted)`
        : record.testTitle;
    document.getElementById("res-score").innerText = `${record.score} / ${record.totalMarks}`;
    document.getElementById("res-rank").innerText = `#${record.rank}`;
    document.getElementById("res-correct").innerText = record.correctCount;
    document.getElementById("res-wrong").innerText = record.wrongCount;
    document.getElementById("res-solutions-list").innerHTML = (record.evaluations || []).map((ev, i) => {
        const statusClass = ev.isCorrect ? "ok" : "err";
        const badgeText = ev.isCorrect ? `Correct (+${ev.marksAwarded})` : `Wrong (0/${ev.maxMarks})`;
        const userChoiceText = ev.selectedOption ? `Option ${ev.selectedOption}` : "Not Attempted";
        return `
            <div class="sol-card ${statusClass}">
                <div class="card-top">
                    <h4>Q${i + 1}. ${escapeHtml(ev.questionText)}</h4>
                    <span class="pill ${statusClass}">${badgeText}</span>
                </div>
                <p class="mt-8"><strong>Aapka Answer:</strong> ${escapeHtml(userChoiceText)} | <strong>Correct Answer:</strong> Option ${escapeHtml(ev.correctOption)}</p>
                <p class="muted mt-4">A: ${escapeHtml(ev.optionA)} • B: ${escapeHtml(ev.optionB)} • C: ${escapeHtml(ev.optionC)} • D: ${escapeHtml(ev.optionD)}</p>
                <div class="exp-box"><strong>Aasaan Explanation:</strong> ${escapeHtml(ev.explanation || "Sahi option rule/concept ke hisaab se chuna gaya hai.")}</div>
            </div>
        `;
    }).join("");
}

// ---------------- STUDENT PROGRESS ----------------
async function loadStudentProgress() {
    if (!session || session.role !== "student") return;
    try {
        const res = await fetch(`${API_BASE}/student-progress?studentId=${encodeURIComponent(session.id)}&mobile=${encodeURIComponent(session.mobile)}`);
        if (res.ok) studentProgressList = await res.json();
    } catch {
        studentProgressList = [];
    }
}

function renderStudentProgressTable() {
    const tbody = document.getElementById("student-progress-table");
    const attempts = studentProgressList.length;
    document.getElementById("prog-total-attempts").innerText = attempts;

    if (!attempts) {
        document.getElementById("prog-best-rank").innerText = "-";
        document.getElementById("prog-avg-score").innerText = "0%";
        tbody.innerHTML = `<tr><td colspan="5">Aapne abhi koi mock test attempt nahi kiya hai.</td></tr>`;
        return;
    }

    const bestRank = Math.min(...studentProgressList.map(r => r.rank || 999));
    const avgPct = Math.round(
        studentProgressList.reduce((acc, r) => acc + (r.totalMarks > 0 ? (r.score / r.totalMarks) * 100 : 0), 0) / attempts
    );

    document.getElementById("prog-best-rank").innerText = `#${bestRank}`;
    document.getElementById("prog-avg-score").innerText = `${avgPct}%`;

    tbody.innerHTML = studentProgressList.map(r => `
        <tr>
            <td><strong>${escapeHtml(r.testTitle)}</strong></td>
            <td>${r.score} / ${r.totalMarks}</td>
            <td>#${r.rank}</td>
            <td>${new Date(r.submittedAt).toLocaleString()}</td>
            <td><button type="button" class="btn btn-outline btn-sm" onclick="openSavedResult('${r.resultId}')">View Solution</button></td>
        </tr>
    `).join("");
}

function openSavedResult(resultId) {
    const rec = studentProgressList.find(r => r.resultId === resultId);
    if (!rec) return;
    showStudentPage("test");
    document.getElementById("test-selector-view").classList.add("hidden");
    document.getElementById("test-runner-view").classList.add("hidden");
    renderResultView(rec, false);
}

// ---------------- ADMIN PAGES ----------------
async function showAdminPage(page) {
    if (!session || session.role !== "admin") return;
    document.querySelectorAll(".page-section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll("#admin-nav a").forEach(a => a.classList.remove("active"));

    document.getElementById(`page-adm-${page}`).classList.add("active");
    const link = document.getElementById(`nav-adm-${page}`);
    if (link) link.classList.add("active");
    document.getElementById("admin-nav").classList.remove("open");

    if (page === "dashboard") await loadAdminDashboard();
    if (page === "upload-class") {
        const dateInput = document.getElementById("cls-date");
        if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
    }
    if (page === "students") await loadAdminStudents();
    if (page === "results") await loadAdminResults();
}

async function loadAdminDashboard() {
    try {
        const res = await fetch(`${API_BASE}/dashboard`);
        if (res.ok) {
            const d = await res.json();
            document.getElementById("adm-stat-students").innerText = d.totalStudents;
            document.getElementById("adm-stat-tests").innerText = d.totalTests;
            document.getElementById("adm-stat-classes").innerText = d.totalClasses;
            document.getElementById("adm-stat-pending").innerText = d.pendingApprovals;
            document.getElementById("adm-api-status").innerText = "● Connected";
        }
    } catch {
        document.getElementById("adm-api-status").innerText = "● Offline";
    }
}

function updateVideoInputHint() {
    const type = document.getElementById("cls-video-type").value;
    const label = document.getElementById("cls-video-label");
    const input = document.getElementById("cls-video-url");
    if (type === "mp4") {
        label.innerText = "MP4 Video URL (Cloud / Direct .mp4 Link)";
        input.placeholder = "https://example.com/lecture.mp4";
    } else {
        label.innerText = "YouTube Video Link (Watch / Share / Embed)";
        input.placeholder = "https://youtu.be/... ya https://www.youtube.com/watch?v=...";
    }
}

async function handleAdminUploadClass(e) {
    e.preventDefault();
    hideMsg("upload-class-msg");

    const payload = {
        title: document.getElementById("cls-title").value.trim(),
        subject: document.getElementById("cls-subject").value,
        chapter: document.getElementById("cls-chapter").value.trim(),
        date: document.getElementById("cls-date").value,
        videoType: document.getElementById("cls-video-type").value,
        videoUrl: document.getElementById("cls-video-url").value.trim(),
        pdfUrl: document.getElementById("cls-pdf-url").value.trim()
    };

    try {
        const res = await fetch(`${API_BASE}/add-class`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            showMsg("upload-class-msg", data.message || "Class upload fail hua.", "error");
            return;
        }
        showMsg("upload-class-msg", "Class aur PDF notes successfully upload ho gaye!", "success");
        e.target.reset();
        document.getElementById("cls-date").value = new Date().toISOString().slice(0, 10);
    } catch {
        showMsg("upload-class-msg", "Backend server error.", "error");
    }
}

// MCQ Builder in Admin
function addMcqDraftCard() {
    const list = document.getElementById("mcq-builder-list");
    const idx = list.children.length + 1;
    const card = document.createElement("div");
    card.className = "mcq-draft";
    card.innerHTML = `
        <div class="card-top">
            <strong>Question ${idx}</strong>
            <button type="button" class="btn-link" onclick="this.parentElement.parentElement.remove()">Remove</button>
        </div>
        <div class="form-group mt-12">
            <label>Question Text</label>
            <input type="text" class="mcq-q-text" placeholder="Sawal likhein" required>
        </div>
        <div class="two-col">
            <div class="form-group"><label>Option A</label><input type="text" class="mcq-opt-a" required></div>
            <div class="form-group"><label>Option B</label><input type="text" class="mcq-opt-b" required></div>
            <div class="form-group"><label>Option C</label><input type="text" class="mcq-opt-c" required></div>
            <div class="form-group"><label>Option D</label><input type="text" class="mcq-opt-d" required></div>
        </div>
        <div class="two-col">
            <div class="form-group">
                <label>Correct Answer</label>
                <select class="mcq-correct">
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                </select>
            </div>
            <div class="form-group">
                <label>Marks</label>
                <input type="number" class="mcq-marks" min="1" value="1" required>
            </div>
        </div>
        <div class="form-group">
            <label>Solution / Explanation</label>
            <textarea class="mcq-exp" rows="2" placeholder="Aasaan bhasha mein samjhayein ki ye answer kyun sahi hai" required></textarea>
        </div>
    `;
    list.appendChild(card);
}

async function handleAdminCreateTest(e) {
    e.preventDefault();
    hideMsg("create-test-msg");

    const draftCards = [...document.querySelectorAll("#mcq-builder-list .mcq-draft")];
    if (!draftCards.length) {
        showMsg("create-test-msg", "Kam se kam 1 MCQ question add karein.", "error");
        return;
    }

    const questions = draftCards.map(card => ({
        questionText: card.querySelector(".mcq-q-text").value.trim(),
        optionA: card.querySelector(".mcq-opt-a").value.trim(),
        optionB: card.querySelector(".mcq-opt-b").value.trim(),
        optionC: card.querySelector(".mcq-opt-c").value.trim(),
        optionD: card.querySelector(".mcq-opt-d").value.trim(),
        correctOption: card.querySelector(".mcq-correct").value,
        marks: parseInt(card.querySelector(".mcq-marks").value, 10) || 1,
        explanation: card.querySelector(".mcq-exp").value.trim()
    }));

    const payload = {
        title: document.getElementById("new-test-title").value.trim(),
        subject: document.getElementById("new-test-subject").value,
        timerMinutes: parseInt(document.getElementById("new-test-timer").value, 10) || 5,
        questions
    };

    try {
        const res = await fetch(`${API_BASE}/add-test`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            showMsg("create-test-msg", data.message || "Test save nahi ho paya.", "error");
            return;
        }
        showMsg("create-test-msg", "Mock test successfully create ho gaya!", "success");
        e.target.reset();
        document.getElementById("mcq-builder-list").innerHTML = "";
        addMcqDraftCard();
    } catch {
        showMsg("create-test-msg", "Backend server error.", "error");
    }
}

async function loadAdminStudents() {
    const tbody = document.getElementById("admin-students-table");
    try {
        const res = await fetch(`${API_BASE}/admin/students`);
        if (!res.ok) throw new Error();
        const students = await res.json();

        if (!students.length) {
            tbody.innerHTML = `<tr><td colspan="4">Koi student registered nahi hai.</td></tr>`;
            return;
        }

        tbody.innerHTML = students.map(s => `
            <tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td>${escapeHtml(s.mobile)}</td>
                <td><span class="pill ${s.isApproved ? "ok" : "warn"}">${s.isApproved ? "Approved" : "Pending"}</span></td>
                <td>
                    <div class="btn-row" style="margin-top:0;">
                        ${!s.isApproved ? `<button type="button" class="btn btn-primary btn-sm" onclick="approveStudent('${s.id}')">Approve</button>` : ""}
                        <button type="button" class="btn btn-danger btn-sm" onclick="deleteStudent('${s.id}')">Delete</button>
                    </div>
                </td>
            </tr>
        `).join("");
    } catch {
        tbody.innerHTML = `<tr><td colspan="4">Students load nahi ho paye.</td></tr>`;
    }
}

async function approveStudent(id) {
    await fetch(`${API_BASE}/admin/students/${encodeURIComponent(id)}/approve`, { method: "POST" });
    await loadAdminStudents();
}

async function deleteStudent(id) {
    if (!confirm("Kya aap is student ko delete karna chahte hain?")) return;
    await fetch(`${API_BASE}/admin/students/${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadAdminStudents();
}

async function loadAdminResults() {
    const tbody = document.getElementById("admin-results-table");
    try {
        const res = await fetch(`${API_BASE}/admin/results`);
        if (!res.ok) throw new Error();
        const rows = await res.json();

        if (!rows.length) {
            tbody.innerHTML = `<tr><td colspan="6">Abhi kisi student ne test attempt nahi kiya hai.</td></tr>`;
            return;
        }

        tbody.innerHTML = rows.map(r => `
            <tr>
                <td><strong>#${r.rank}</strong></td>
                <td>${escapeHtml(r.studentName)}</td>
                <td>${escapeHtml(r.studentMobile)}</td>
                <td>${escapeHtml(r.testTitle)}</td>
                <td><strong>${r.score} / ${r.totalMarks}</strong></td>
                <td>${new Date(r.submittedAt).toLocaleString()}</td>
            </tr>
        `).join("");
    } catch {
        tbody.innerHTML = `<tr><td colspan="6">Results load nahi ho paye.</td></tr>`;
    }
}

function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
    return String(str ?? "").replace(/"/g, "&quot;");
}