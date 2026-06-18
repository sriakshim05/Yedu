const navLinks = document.querySelectorAll('.nav-links a, .mobile-nav a');
const mobileMenuButton = document.querySelector('.mobile-menu');
const mobileNav = document.querySelector('.mobile-nav');

let learningChatHistory = [];
let conversationStarted = false;
let currentLearningGoal = '';
let jitsiApi = null;

function logDebug(message) { console.log(`[DEBUG] ${message}`); }
function getElementOrWarn(id) {
    const element = document.getElementById(id);
    if (!element) console.warn(`Element with ID '${id}' not found`);
    return element;
}
function validateFormInput(value, fieldName) {
    if (!value.trim()) {
        alert(`Please enter a valid ${fieldName}`);
        return false;
    }
    return true;
}

document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    initSmoothScroll();
    initPageSpecific();
    checkAuthAndUpdateUI();
    initChatbot();
});

function initMobileMenu() {
    logDebug('Setting up mobile menu');
    if (mobileMenuButton) {
        mobileMenuButton.addEventListener('click', (e) => {
            e.stopPropagation();
            mobileNav.classList.toggle('active');
            logDebug('Mobile menu toggled');
        });
    }
    document.addEventListener('click', () => {
        mobileNav.classList.remove('active');
        logDebug('Mobile menu closed via outside click');
    });
}

function initSmoothScroll() {
    logDebug('Initializing smooth scroll');
    navLinks.forEach(link => {
        if (link.classList.contains('dropbtn')) return;
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const href = link.getAttribute('href');
            if (href.startsWith('#')) {
                const targetId = href.substring(1);
                document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
            } else {
                window.location.href = href;
            }
            mobileNav.classList.remove('active');
        });
    });
}



async function checkAuthAndUpdateUI() {
    try {
        const response = await fetch('/session');
        const data = await response.json();
        const loginBtn = getElementOrWarn('login-btn');
        const signupBtn = getElementOrWarn('signup-btn');
        const logoutBtn = getElementOrWarn('logout-btn');
        const userWelcome = getElementOrWarn('user-welcome');

        if (data.loggedIn) {
            if (loginBtn) loginBtn.style.display = 'none';
            if (signupBtn) signupBtn.style.display = 'none';
            if (logoutBtn) logoutBtn.style.display = 'inline-block';
            if (userWelcome) {
                userWelcome.textContent = `Welcome, ${data.user}!`;
                userWelcome.style.display = 'inline';
            }
            localStorage.setItem('username', data.user);
        } else {
            if (loginBtn) loginBtn.style.display = 'inline-block';
            if (signupBtn) signupBtn.style.display = 'inline-block';
            if (logoutBtn) logoutBtn.style.display = 'none';
            if (userWelcome) userWelcome.style.display = 'none';
            localStorage.removeItem('username');
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', async () => {
                await fetch('/logout');
                localStorage.removeItem('username');
                window.location.href = '/index.html';
            });
        }
    } catch (error) {
        console.error('Error checking session:', error);
    }
}

function checkAuth() {
    fetch('/session')
        .then(response => response.json())
        .then(data => {
            if (!data.loggedIn && 
                window.location.pathname !== '/index.html' && 
                window.location.pathname !== '/login.html' && 
                window.location.pathname !== '/signup.html') {
                window.location.href = '/login.html';
            }
        });
}

function initPageSpecific() {
    const path = window.location.pathname.split('/').pop();
    switch (path) {
        case 'learning-path.html':
            initLearningPath();
            break;
        case 'study-materials.html':
            initStudyMaterials();
            break;

        case 'career-guidance.html':
            initCareerGuidance();
            break;
        case 'youtube-summarizer.html':
            // Handled inline in youtube-summarizer.html
            break;
        case 'dashboard.html':
            initDashboard();
            break;
    }
}


// Dashboard Initialization
function initDashboard() {
    logDebug('Initializing Dashboard (delegated to inline script)');
}

// Learning Path Functions
function initLearningPath() {
    const interestForm = getElementOrWarn('interest-form');
    const learningChatInput = getElementOrWarn('learning-chat-input');
    
    if (interestForm) {
        interestForm.addEventListener('submit', (e) => {
            e.preventDefault();
            generateLearningPath();
        });
    }
    
    if (learningChatInput) {
        learningChatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendLearningMessage();
        });
        
        const sendButton = document.querySelector('.chat-input-container button');
        if (sendButton) {
            sendButton.addEventListener('click', sendLearningMessage);
        }
    }

    const urlParams = new URLSearchParams(window.location.search);
    const pathId = urlParams.get('pathId');
    if (pathId) {
        fetchLearningPathById(pathId);
    }
}

async function fetchLearningPathById(pathId) {
    try {
        const response = await fetch(`/api/history/learning-paths/${pathId}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' }
        });
        if (!response.ok) throw new Error(`Failed to fetch learning path: ${response.statusText}`);
        const learningPathData = await response.json();

        currentLearningGoal = learningPathData.interest;
        learningChatHistory = learningPathData.chatHistory || [];

        const chatOutput = getElementOrWarn('learning-chat-output');
        if (chatOutput) {
            chatOutput.innerHTML = '';
            if (learningChatHistory.length === 0) {
                chatOutput.innerHTML = `<div class="chat-message bot"><p>No chat history available for this learning path.</p></div>`;
            } else {
                learningChatHistory.forEach(msg => {
                    chatOutput.innerHTML += `
                        <div class="chat-message ${msg.role}">
                            <p style="white-space: pre-line;">${msg.content}</p>
                        </div>
                    `;
                });
                chatOutput.scrollTop = chatOutput.scrollHeight;
            }
            conversationStarted = true;
            const chatContainer = document.querySelector('.chat-container');
            const learningPathContainer = document.querySelector('.learning-path-container');
            if (chatContainer) chatContainer.classList.add('expanded');
            if (learningPathContainer) learningPathContainer.classList.add('conversation-active');
        }

        const skillLevel = getElementOrWarn('skill-level');
        const learningGoal = getElementOrWarn('learning-goal');
        const weeklyTime = getElementOrWarn('weekly-time');
        if (skillLevel) skillLevel.value = learningPathData.skill;
        if (learningGoal) learningGoal.value = learningPathData.interest;
        if (weeklyTime) weeklyTime.value = learningPathData.time;

    } catch (error) {
        const chatOutput = getElementOrWarn('learning-chat-output');
        if (chatOutput) {
            chatOutput.innerHTML = `<div class="chat-message bot"><p>Error: ${error.message}</p></div>`;
        }
        console.error('Error fetching learning path:', error);
    }
}

async function generateLearningPath() {
    const skillLevel = getElementOrWarn('skill-level')?.value;
    const learningGoal = getElementOrWarn('learning-goal')?.value;
    const weeklyTime = getElementOrWarn('weekly-time')?.value;
    
    if (!validateFormInput(learningGoal, 'learning goal')) return;

    currentLearningGoal = learningGoal;
    const chatOutput = getElementOrWarn('learning-chat-output');
    const chatContainer = document.querySelector('.chat-container');
    const learningPathContainer = document.querySelector('.learning-path-container');
    
    if (!chatOutput || !chatContainer || !learningPathContainer) return;

    chatOutput.innerHTML = '';
    learningChatHistory = [];
    conversationStarted = true;
    learningPathContainer.classList.add('conversation-active');
    chatContainer.classList.add('expanded');

    const message = `I want to learn ${learningGoal}. My level is ${skillLevel} and I can study ${weeklyTime} hours per week.`;
    chatOutput.innerHTML += `<div class="chat-message user"><p>${message}</p></div>`;
    learningChatHistory.push({ role: 'user', content: message });

    try {
        const response = await fetch('/api/learning-paths', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                interest: learningGoal, 
                skill: skillLevel, 
                time: weeklyTime 
            })
        });

        if (!response.ok) throw new Error('Failed to fetch learning path');
        
        const data = await response.json();
        const pathOutput = data.path.map((step, index) => {
            const subs = step.subtopics.map(sub => {
                const subName = typeof sub === 'object' ? (sub.name || sub.title || 'Topic') : sub;
                return `- ${subName}`;
            }).join('<br>');
            return `<strong>Step ${index + 1}: ${step.title}</strong><br>${subs}`;
        }).join('<br><br>');
        
        const botMessage = `Here's your learning path for ${learningGoal}:<br><br>${pathOutput}`;
        chatOutput.innerHTML += `<div class="chat-message bot"><p style="white-space: pre-line;">${botMessage}</p></div>`;
        learningChatHistory.push({ 
            role: 'assistant', 
            content: botMessage.replace(/<br>/g, '\n') 
        });
    } catch (error) {
        chatOutput.innerHTML += `<div class="chat-message bot"><p>Error: ${error.message}</p></div>`;
    }
    
    chatOutput.scrollTop = chatOutput.scrollHeight;
}

async function sendLearningMessage() {
    const inputElement = getElementOrWarn('learning-chat-input');
    const input = inputElement?.value.trim();
    if (!input) return;

    const chatOutput = getElementOrWarn('learning-chat-output');
    const chatContainer = document.querySelector('.chat-container');
    const learningPathContainer = document.querySelector('.learning-path-container');
    
    if (!chatOutput || !chatContainer || !learningPathContainer) return;

    chatOutput.innerHTML += `<div class="chat-message user"><p>${input}</p></div>`;
    learningChatHistory.push({ role: 'user', content: input });
    inputElement.value = '';
    chatOutput.scrollTop = chatOutput.scrollHeight;

    if (!conversationStarted) {
        conversationStarted = true;
        learningPathContainer.classList.add('conversation-active');
        chatContainer.classList.add('expanded');
    }

    const typingDiv = document.createElement('div');
    typingDiv.className = 'chat-message bot';
    typingDiv.innerHTML = '<p class="typing-indicator">Thinking...</p>';
    chatOutput.appendChild(typingDiv);
    chatOutput.scrollTop = chatOutput.scrollHeight;

    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                message: input, 
                history: learningChatHistory, 
                learningGoal: currentLearningGoal 
            })
        });

        typingDiv.remove();
        if (!response.ok) throw new Error('Chat response failed');
        
        const data = await response.json();
        chatOutput.innerHTML += `<div class="chat-message bot"><p style="white-space: pre-line;">${data.reply}</p></div>`;
        learningChatHistory.push({ 
            role: 'assistant', 
            content: data.reply 
        });
    } catch (error) {
        typingDiv.remove();
        chatOutput.innerHTML += `<div class="chat-message bot"><p>Error: ${error.message}</p></div>`;
    }
    
    chatOutput.scrollTop = chatOutput.scrollHeight;
}

// Study Materials Functions
function initStudyMaterials() {
    const materialsSearchInput = getElementOrWarn('materials-search');
    if (materialsSearchInput) materialsSearchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') searchMaterials(); });
    initializeFilterButtons();
}

function initializeFilterButtons() {
    const filterButtons = document.querySelectorAll('.filter-selection .filter-btn');
    filterButtons.forEach(btn => {
        btn.removeEventListener('click', handleFilterClick);
        btn.addEventListener('click', handleFilterClick);
    });
}

function handleFilterClick(event) {
    const btn = event.target;
    const searchTerm = getElementOrWarn('materials-search')?.value.trim();
    if (!validateFormInput(searchTerm, 'search term')) return;

    document.querySelectorAll('.filter-selection .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const filter = btn.dataset.filter;
    fetchMaterials(searchTerm, filter);
}

async function searchMaterials() {
    const searchTerm = getElementOrWarn('materials-search')?.value.trim();
    if (!validateFormInput(searchTerm, 'search term')) return;

    const materialsBox = document.querySelector('.materials-box');
    const filterSelection = document.querySelector('.filter-selection');
    const placeholderMessage = document.querySelector('.placeholder-message');
    if (!materialsBox || !filterSelection || !placeholderMessage) return;

    filterSelection.style.display = 'block';
    placeholderMessage.style.display = 'none';

    const activeFilter = document.querySelector('.filter-selection .filter-btn.active')?.dataset.filter;
    if (activeFilter) {
        await fetchMaterials(searchTerm, activeFilter);
        return;
    }

        materialsBox.innerHTML = `
            <div class="search-container">
                <input type="text" id="materials-search" placeholder="Search for topics (e.g., Python, AI)..." value="${searchTerm}">
                <button onclick="searchMaterials()" class="cta-button">Search</button>
            </div>
            <div class="filter-selection">
                <h3>Select Study Material Type</h3>
                <button class="filter-btn active" data-filter="all">All</button>
                <button class="filter-btn" data-filter="video">Videos</button>
                <button class="filter-btn" data-filter="article">Articles</button>
                <button class="filter-btn" data-filter="tutorial">Tutorials</button>
            </div>
        `;
    initializeFilterButtons();
}

async function fetchMaterials(searchTerm, filter) {
    const materialsBox = document.querySelector('.materials-box');
    if (!materialsBox) return;

    try {
        const response = await fetch('/api/study-materials', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic: searchTerm, filter })
        });

        if (!response.ok) throw new Error('Failed to fetch materials');
        const data = await response.json();

        const formatUrl = (url) => {
            try {
                new URL(url);
                return url;
            } catch {
                return '#';
            }
        };

        const resources = Array.isArray(data) ? data : [];
        const filtered = filter === 'all' ? resources : resources.filter(r => r.type === filter);

        materialsBox.innerHTML = `
            <div class="search-container">
                <input type="text" id="materials-search" placeholder="Search for topics (e.g., Python, AI)..." value="${searchTerm}">
                <button onclick="searchMaterials()" class="cta-button">Search</button>
            </div>
            <div class="filter-selection">
                <h3>Select Study Material Type</h3>
                <button class="filter-btn ${filter === 'all' ? 'active' : ''}" data-filter="all">All</button>
                <button class="filter-btn ${filter === 'video' ? 'active' : ''}" data-filter="video">Videos</button>
                <button class="filter-btn ${filter === 'article' ? 'active' : ''}" data-filter="article">Articles</button>
                <button class="filter-btn ${filter === 'tutorial' ? 'active' : ''}" data-filter="tutorial">Tutorials</button>
            </div>
            <h3>Recommended Resources for "${searchTerm}"</h3>
            ${filtered.length === 0 ? '<p style="color:rgba(255,255,255,0.5);">No resources found for this filter.</p>' :
                filtered.map(resource => `
                    <div class="search-result ${resource.type}">
                        <span class="material-type">${(resource.type || 'resource').charAt(0).toUpperCase() + (resource.type || 'resource').slice(1)}</span>
                        <h4>${resource.title}</h4>
                        <p>
                            ${resource.description || 'No description available'}
                            ${resource.duration ? ` - Duration: ${resource.duration}` : ''}
                        </p>
                        <div class="button-container">
                            <a href="${formatUrl(resource.url)}" target="_blank" class="cta-button">View Resource</a>
                            <button class="cta-button learn-more-btn" onclick="getStudyDetails(this, '${resource.title.replace(/'/g, "\\'")}')">Learn More</button>
                        </div>
                        <div class="learn-more-content" style="display: none;"></div>
                        <p class="source">Source: ${resource.source || 'N/A'}</p>
                    </div>
                `).join('')
            }
        `;
        initializeFilterButtons();
    } catch (error) {
        materialsBox.innerHTML = `
            <div class="search-container">
                <input type="text" id="materials-search" placeholder="Search for topics (e.g., Python, AI)..." value="${searchTerm}">
                <button onclick="searchMaterials()" class="cta-button">Search</button>
            </div>
            <div class="filter-selection">
                <h3>Select Study Material Type</h3>
                <button class="filter-btn ${filter === 'all' ? 'active' : ''}" data-filter="all">All</button>
                <button class="filter-btn ${filter === 'book' ? 'active' : ''}" data-filter="book">Books</button>
                <button class="filter-btn ${filter === 'article' ? 'active' : ''}" data-filter="article">Articles</button>
                <button class="filter-btn ${filter === 'course' ? 'active' : ''}" data-filter="course">Courses</button>
                <button class="filter-btn ${filter === 'video' ? 'active' : ''}" data-filter="video">Videos</button>
            </div>
            <p>Error: ${error.message}</p>
        `;
        initializeFilterButtons();
    }
}

async function getStudyDetails(button, title) {
    const searchResult = button.closest('.search-result');
    const learnMoreContent = searchResult.querySelector('.learn-more-content');
    if (!searchResult || !learnMoreContent) return;

    if (learnMoreContent.innerHTML.trim()) {
        learnMoreContent.style.display = learnMoreContent.style.display === 'none' ? 'block' : 'none';
        button.textContent = learnMoreContent.style.display === 'none' ? 'Learn More' : 'Hide Details';
        return;
    }

    try {
        button.disabled = true;
        button.textContent = 'Loading...';

        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: `Tell me more about ${title}` })
        });

        if (!response.ok) throw new Error('Failed to fetch details');
        const data = await response.json();

        learnMoreContent.innerHTML = `
            <h5>More About ${title}</h5>
            <p>${data.reply}</p>
        `;
        learnMoreContent.style.display = 'block';
        button.textContent = 'Hide Details';
    } catch (error) {
        learnMoreContent.innerHTML = `<p>Error: ${error.message}</p>`;
        learnMoreContent.style.display = 'block';
        button.textContent = 'Hide Details';
    } finally {
        button.disabled = false;
    }
}

// Career Guidance Functions
function initCareerGuidance() {
    const careerForm = getElementOrWarn('career-form');
    if (careerForm) {
        careerForm.addEventListener('submit', (e) => { 
            e.preventDefault(); 
            console.log('[DEBUG] Career form submitted');
            generateCareerRecommendations(); 
        });
    } else {
        console.warn('[DEBUG] Career form not found');
    }
}

async function generateCareerRecommendations() {
    const skills = getElementOrWarn('skills')?.value;
    const interests = getElementOrWarn('interests')?.value;
    const experience = getElementOrWarn('experience')?.value;
    const careerResults = getElementOrWarn('career-results');
    
    if (!validateFormInput(skills, 'skills') || 
        !validateFormInput(interests, 'interests') || 
        !validateFormInput(experience, 'experience') || 
        !careerResults) {
        console.log('[DEBUG] Validation failed for career inputs');
        return;
    }

    console.log('[DEBUG] Sending career guidance request:', { skills, interests, experience });
    careerResults.innerHTML = '<p>Loading career recommendations...</p>';

    try {
        const response = await fetch('/api/career-guidance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ skills, interests, experience })
        });

        console.log('[DEBUG] Career guidance response status:', response.status);
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API request failed: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        console.log('[DEBUG] Career guidance response data:', data);

        if (data.success && Array.isArray(data.recommendations) && data.recommendations.length > 0) {
            careerResults.innerHTML = `
                <h3>Your Career Recommendations</h3>
                ${data.recommendations.map(career => `
                    <div class="career-card">
                        <h4>${career.Title || 'Unknown Career'}</h4>
                        <p>${career.Description || 'No description available.'}</p>
                        <div class="career-stats">
                            <span>Match: ${career.Match || 'N/A'}%</span>
                            <span>Growth: ${career.Growth || 'N/A'}</span>
                            <span>Solution: ${career.Solution || 'Explore relevant opportunities.'}</span>
                        </div>
                        <button class="cta-button" onclick="getChatbotHelp('Tell me more about ${career.Title.replace(/'/g, "\\'")}')">Learn More</button>
                    </div>
                `).join('')}
            `;
            console.log('[DEBUG] Career recommendations rendered successfully');
        } else {
            careerResults.innerHTML = '<p>No valid career recommendations received. Please try different inputs.</p>';
            console.log('[DEBUG] No valid recommendations in response');
        }
    } catch (error) {
        console.error('[DEBUG] Error in generateCareerRecommendations:', error);
        careerResults.innerHTML = `<p>Error loading recommendations: ${error.message}</p>`;
    }
}

/* ── Floating Chatbot Widget ── */
let chatbotHistory = [];
let chatbotOpen = false;

function initChatbot() {
    const existing = document.querySelector('.chatbot-widget');
    if (existing) return;

    const widget = document.createElement('div');
    widget.className = 'chatbot-widget';
    widget.innerHTML = `
        <div class="chatbot-panel" id="chatbot-panel">
            <div class="chatbot-header">
                <div class="chatbot-header-avatar">&#x1F916;</div>
                <span>AI Assistant</span>
                <button class="chatbot-header-close" id="chatbot-close">&times;</button>
            </div>
            <div class="chatbot-messages" id="chatbot-messages">
                <div class="chatbot-msg bot">Hi! I'm your AI learning assistant. Ask me anything about your courses, career, or studies!</div>
            </div>
            <div class="chatbot-input-area">
                <input type="text" id="chatbot-input" placeholder="Ask me anything..." autocomplete="off">
                <button id="chatbot-send">Send</button>
            </div>
        </div>
        <button class="chatbot-toggle" id="chatbot-toggle">
            <span class="chatbot-notification" id="chatbot-notif">1</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        </button>
    `;
    document.body.appendChild(widget);

    const toggle = document.getElementById('chatbot-toggle');
    const panel = document.getElementById('chatbot-panel');
    const close = document.getElementById('chatbot-close');
    const input = document.getElementById('chatbot-input');
    const send = document.getElementById('chatbot-send');
    const notif = document.getElementById('chatbot-notif');

    toggle.addEventListener('click', () => {
        chatbotOpen = !chatbotOpen;
        panel.classList.toggle('open', chatbotOpen);
        notif.classList.remove('show');
        if (chatbotOpen) setTimeout(() => input.focus(), 300);
    });

    close.addEventListener('click', () => {
        chatbotOpen = false;
        panel.classList.remove('open');
    });

    const sendMsg = () => {
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        addChatbotMsg(text, 'user');
        send.disabled = true;
        send.textContent = '...';
        showChatbotTyping();

        fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text, history: chatbotHistory })
        })
        .then(r => r.json())
        .then(data => {
            removeChatbotTyping();
            const reply = data.reply || data.message || 'Sorry, I could not process that.';
            addChatbotMsg(reply, 'bot');
            chatbotHistory.push({ role: 'user', content: text });
            chatbotHistory.push({ role: 'assistant', content: reply });
        })
        .catch(() => {
            removeChatbotTyping();
            addChatbotMsg('Sorry, something went wrong. Please try again.', 'bot');
        })
        .finally(() => {
            send.disabled = false;
            send.textContent = 'Send';
        });
    };

    send.addEventListener('click', sendMsg);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendMsg(); });
}

function addChatbotMsg(text, role) {
    const container = document.getElementById('chatbot-messages');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `chatbot-msg ${role}`;
    div.textContent = text;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function showChatbotTyping() {
    const container = document.getElementById('chatbot-messages');
    if (!container) return;
    const div = document.createElement('div');
    div.className = 'chatbot-msg bot';
    div.id = 'chatbot-typing';
    div.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function removeChatbotTyping() {
    const el = document.getElementById('chatbot-typing');
    if (el) el.remove();
}

async function getChatbotHelp(message) {
    const careerResults = getElementOrWarn('career-results');
    if (!careerResults) return;

    console.log('[DEBUG] Requesting chatbot help for:', message);

    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });

        if (!response.ok) throw new Error('Chatbot response failed');
        const data = await response.json();
        console.log('[DEBUG] Chatbot response:', data);

        careerResults.innerHTML += `
            <div class="chat-message bot">
                <p>${data.reply}</p>
            </div>
        `;
    } catch (error) {
        console.error('[DEBUG] Chatbot error:', error);
        careerResults.innerHTML += `<p>Chatbot error: ${error.message}</p>`;
    }
}

