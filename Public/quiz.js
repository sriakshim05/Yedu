let currentQuizQuestions = [];
let currentQuizTopic = '';

function logDebug(message) { console.log(`[DEBUG] ${message}`); }
function getElementOrWarn(id) {
    const element = document.getElementById(id);
    if (!element) console.warn(`Element with ID '${id}' not found`);
    return element;
}

document.addEventListener('DOMContentLoaded', () => {
    logDebug('Initializing Quiz Page');
    initQuizPage();
});

function initQuizPage() {
    checkAuth();
    const generateBtn = getElementOrWarn('generate-quiz-btn');
    if (generateBtn) generateBtn.addEventListener('click', generateQuizFromFiles);
    const topicBtn = getElementOrWarn('generate-topic-quiz-btn');
    if (topicBtn) topicBtn.addEventListener('click', generateQuizByTopic);
}

function checkAuth() {
    fetch('/session')
        .then(response => response.json())
        .then(data => {
            if (!data.loggedIn && window.location.pathname !== '/login.html' && window.location.pathname !== '/signup.html') {
                window.location.href = '/login.html';
            }
        })
        .catch(error => console.error('Error checking auth:', error));
}

async function generateQuizByTopic() {
    const topicInput = getElementOrWarn('quiz-topic-input');
    const topic = topicInput.value.trim();
    if (!topic) {
        alert('Please enter a topic.');
        return;
    }
    currentQuizTopic = topic;
    await fetchAndRenderQuiz('/api/quiz-generate', { topic });
}

async function generateQuizFromFiles() {
    const fileInput = getElementOrWarn('quiz-file-upload');
    if (!fileInput || fileInput.files.length === 0) {
        alert('Please select a PDF or Word document to upload.');
        return;
    }
    const validTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    const invalidFiles = Array.from(fileInput.files).filter(file => !validTypes.includes(file.type));
    if (invalidFiles.length > 0) {
        alert('Only PDF (.pdf), Word (.doc), or Word (.docx) files are allowed.');
        return;
    }
    currentQuizTopic = Array.from(fileInput.files).map(f => f.name).join(', ');
    const formData = new FormData();
    Array.from(fileInput.files).forEach(file => formData.append('files', file));
    await fetchAndRenderQuiz('/api/quiz-upload', formData, true);
}

async function fetchAndRenderQuiz(url, body, isFormData = false) {
    const container = getElementOrWarn('generated-quiz');
    const results = getElementOrWarn('quiz-results');
    container.innerHTML = '<p>Generating quiz... this may take a moment.</p>';
    results.innerHTML = '';

    try {
        const opts = { method: 'POST' };
        if (isFormData) {
            opts.body = body;
        } else {
            opts.headers = { 'Content-Type': 'application/json' };
            opts.body = JSON.stringify(body);
        }
        const response = await fetch(url, opts);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to generate quiz');
        if (data.success && data.questions && data.questions.length > 0) {
            currentQuizQuestions = data.questions;
            renderQuiz(container);
        } else {
            container.innerHTML = '<p>No questions generated. Please try again.</p>';
        }
    } catch (error) {
        container.innerHTML = `<p>Error: ${error.message}</p>`;
    }
}

function renderQuiz(container) {
    if (!currentQuizQuestions.length) {
        container.innerHTML = '<p>No questions available.</p>';
        return;
    }
    container.innerHTML = `
        <form id="quiz-form">
            ${currentQuizQuestions.map((q, i) => `
                <div class="quiz-question" data-qindex="${i}">
                    <p><strong>${i + 1}. ${q.question}</strong></p>
                    ${q.options.map((opt, j) => `
                        <label class="quiz-option">
                            <input type="radio" name="q${i}" value="${j}" required>
                            <span>${opt}</span>
                        </label>
                    `).join('')}
                </div>
            `).join('')}
        </form>
        <button class="cta-button" id="submit-quiz-btn">Submit Quiz</button>
    `;
    container.scrollIntoView({ behavior: 'smooth' });
    document.getElementById('submit-quiz-btn').addEventListener('click', submitQuiz);
}

async function submitQuiz() {
    const quizForm = getElementOrWarn('quiz-form');
    const container = getElementOrWarn('generated-quiz');
    const results = getElementOrWarn('quiz-results');
    const submitBtn = getElementOrWarn('submit-quiz-btn');
    if (!quizForm || !container || !results || !submitBtn) return;

    const answers = currentQuizQuestions.map((q, i) => {
        const selected = quizForm.elements[`q${i}`]?.value;
        return {
            question: q.question,
            selectedAnswer: selected !== undefined ? parseInt(selected) : -1,
            correctAnswer: q.correct
        };
    });

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
        const response = await fetch('/api/submit-quiz', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ answers, topic: currentQuizTopic })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Submission failed');

        if (data.success) {
            let correctCount = 0;
            currentQuizQuestions.forEach((q, i) => {
                const questionDiv = container.querySelector(`.quiz-question[data-qindex="${i}"]`);
                if (!questionDiv) return;
                const options = questionDiv.querySelectorAll('.quiz-option');
                const isCorrect = answers[i].selectedAnswer === q.correct;
                if (isCorrect) correctCount++;
                options.forEach((opt, j) => {
                    if (j === q.correct) opt.classList.add('correct');
                    if (j === answers[i].selectedAnswer && j !== q.correct) opt.classList.add('incorrect');
                });
                const selected = answers[i].selectedAnswer;
                if (selected === -1) {
                    questionDiv.innerHTML += `<p class="quiz-feedback unanswered">(Not answered)</p>`;
                }
            });

            submitBtn.style.display = 'none';
            results.innerHTML = `
                <div class="quiz-score-card">
                    <h3>Quiz Complete</h3>
                    <p class="score">You scored <strong>${data.result.correctAnswers}/${data.result.totalQuestions}</strong> (${data.result.percentage}%)</p>
                    <button class="cta-button" id="retry-quiz-btn">Try Again</button>
                </div>
            `;
            const retryBtn = document.getElementById('retry-quiz-btn');
            if (retryBtn) retryBtn.addEventListener('click', () => {
                results.innerHTML = '';
                renderQuiz(container);
            });
        } else {
            results.innerHTML = `<p>Error: ${data.error || 'Unknown error'}</p>`;
        }
    } catch (error) {
        results.innerHTML = `<p>Error submitting quiz: ${error.message}</p>`;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Quiz';
    }
}
