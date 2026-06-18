require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const bcrypt = require('bcrypt');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const axios = require('axios');
const cheerio = require('cheerio');
const { google } = require('googleapis');
const youtubeTranscript = require('youtube-transcript').default;
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');

const app = express();
const port = process.env.PORT || 4000;

// MongoDB Connection (removed deprecated options)
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/userAuth';
mongoose.connect(MONGODB_URI)
    .then(() => console.log('Connected to MongoDB'))
    .catch(err => console.error('MongoDB connection error:', err));

// Schemas
const UserSchema = new mongoose.Schema({
    username: String,
    password: String
});
const LearningPathSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    interest: String,
    skill: String,
    time: String,
    path: [{ title: String, subtopics: [String] }],
    chatHistory: [{
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true },
        timestamp: { type: Date, default: Date.now }
    }],
    createdAt: { type: Date, default: Date.now }
});
const StudyMaterialSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    topic: String,
    filter: String,
    results: Object,
    createdAt: { type: Date, default: Date.now }
});
const QuizScoreSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    topic: String,
    score: Number,
    total: Number,
    createdAt: { type: Date, default: Date.now }
});
const MeetingLinkSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    meetingLink: String,
    roomName: String,
    createdAt: { type: Date, default: Date.now }
});
const PathProgressSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    pathId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningPath' },
    completedSteps: [{ stepIndex: Number, subtopicIndex: Number, completedAt: Date }],
    createdAt: { type: Date, default: Date.now }
});
const ResourceRecommendationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    topic_id: String,
    topic_name: String,
    resources: [{
        type: String,
        title: String,
        url: String,
        completed: { type: Boolean, default: false }
    }],
    createdAt: { type: Date, default: Date.now }
});
const UserRoadmapSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roadmapId: { type: String, required: true },
    roadmapTitle: { type: String, required: true },
    roadmapUrl: { type: String, required: true },
    roadmapType: { type: String, enum: ['role-based', 'skill-based'], required: true },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    notes: { type: String },
    selectedAt: { type: Date, default: Date.now },
    lastAccessedAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const LearningPath = mongoose.model('LearningPath', LearningPathSchema);
const StudyMaterial = mongoose.model('StudyMaterial', StudyMaterialSchema);
const QuizScore = mongoose.model('QuizScore', QuizScoreSchema);
const MeetingLink = mongoose.model('MeetingLink', MeetingLinkSchema);
const PathProgress = mongoose.model('PathProgress', PathProgressSchema);
const ResourceRecommendation = mongoose.model('ResourceRecommendation', ResourceRecommendationSchema);
const UserRoadmap = mongoose.model('UserRoadmap', UserRoadmapSchema);

// Security Middleware
// Configure helmet to allow inline scripts for compatibility with existing frontend
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"], // Allow inline scripts
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"]
        }
    }
}));
app.use(cors()); // Enable CORS
app.use(mongoSanitize()); // Prevent NoSQL injection
app.use(xss()); // Prevent XSS attacks

// Body Parser Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'Public')));

// Session Configuration with secure secret from environment
app.use(session({
    secret: process.env.SESSION_SECRET || 'fallback-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

const Groq = require('groq-sdk');
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

function trimConversationHistory(history, maxTokens = 2000) {
  const result = [...history];
  let totalTokens = result.reduce((sum, msg) => sum + estimateTokens(msg.content), 0);
  while (totalTokens > maxTokens && result.length > 2) {
    const removed = result.shift();
    totalTokens -= estimateTokens(removed.content);
  }
  return result;
}

const responseCache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

function getCacheKey(messages) {
  return messages.map(m => m.content).join('|').slice(0, 200);
}

function getCachedResponse(key) {
  if (responseCache.has(key)) {
    const entry = responseCache.get(key);
    if (Date.now() - entry.timestamp < CACHE_TTL) return entry.data;
    responseCache.delete(key);
  }
  return null;
}

function setCachedResponse(key, data) {
  responseCache.set(key, { data, timestamp: Date.now() });
  if (responseCache.size > 100) {
    const firstKey = responseCache.keys().next().value;
    responseCache.delete(firstKey);
  }
}

const upload = multer({ dest: 'uploads/' });
const youtube = google.youtube({ version: 'v3', auth: process.env.YOUTUBE_API_KEY });

// Middleware
function validateInput(req, res, next) {
    if (!req.body || Object.keys(req.body).length === 0) {
        return res.status(400).json({ error: 'No input provided' });
    }
    next();
}

function ensureAuthenticated(req, res, next) {
    if (req.session.user) {
        console.log(`Authenticated user: ${req.session.user._id} accessing ${req.path}`);
        return next();
    }
    console.log(`Unauthorized access attempt to ${req.path}`);
    if (req.path.startsWith('/api')) {
        res.status(401).json({ success: false, message: 'Please log in to access this resource' });
    } else {
        res.redirect('/login.html');
    }
}

function ensureAdmin(req, res, next) {
    if (req.session.isAdmin) {
        console.log(`Admin access granted to ${req.path}`);
        return next();
    }
    console.log(`Admin access denied to ${req.path}`);
    res.status(403).json({ success: false, message: 'Admin access required' });
}

function errorHandler(err, req, res, next) {
    console.error('Server Error:', err.stack);
    res.status(500).json({ error: 'Something went wrong!', message: err.message });
}

// Rate Limiting for Authentication Routes
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Limit each IP to 5 requests per windowMs
    message: 'Too many authentication attempts, please try again later.',
    standardHeaders: true,
    legacyHeaders: false
});

// Authentication Routes
app.post('/signup', authLimiter, async (req, res) => {
    const { username, password } = req.body;
    try {
        if (!username || !password) {
            return res.status(400).json({ success: false, message: 'Username and password are required' });
        }
        if (password.length < 6) {
            return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
        }
        const existingUser = await User.findOne({ username });
        if (existingUser) return res.json({ success: false, message: 'Username already exists' });
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ username, password: hashedPassword });
        await newUser.save();
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Signup failed', error: error.message });
    }
});

app.post('/login', authLimiter, async (req, res) => {
    const { username, password } = req.body;
    try {
        if (!username || !password) {
            return res.status(400).json({ success: false, message: 'Username and password are required' });
        }
        const user = await User.findOne({ username });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.json({ success: false, message: 'Invalid credentials' });
        }
        req.session.user = user;
        console.log(`User ${user._id} logged in successfully`);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Login failed', error: error.message });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/session', (req, res) => {
    if (req.session.user) {
        res.json({ loggedIn: true, user: req.session.user.username });
    } else {
        res.json({ loggedIn: false });
    }
});

app.post('/admin-login', authLimiter, async (req, res) => {
    const { username, password } = req.body;
    // Admin credentials from environment variables
    const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
    try {
        if (!username || !password) {
            return res.status(400).json({ success: false, message: 'Username and password are required' });
        }
        if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
            req.session.isAdmin = true;
            res.json({ success: true });
        } else {
            res.json({ success: false, message: 'Invalid admin credentials' });
        }
    } catch (error) {
        res.status(500).json({ success: false, message: 'Admin login failed', error: error.message });
    }
});

// Serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'Public', 'index.html'));
});

function splitContent(content, maxTokens) {
    const chunks = [];
    const tokenPerChar = 4;
    const maxChars = maxTokens * tokenPerChar;
    let currentChunk = '';
    const lines = content.split('\n');

    for (const line of lines) {
        const lineTokenEstimate = Math.ceil(line.length / tokenPerChar);
        const currentTokenEstimate = Math.ceil(currentChunk.length / tokenPerChar);

        if (currentTokenEstimate + lineTokenEstimate > maxTokens) {
            if (currentChunk.trim()) chunks.push(currentChunk.trim());
            currentChunk = line;
        } else {
            currentChunk += (currentChunk ? '\n' : '') + line;
        }

        if (Math.ceil(currentChunk.length / tokenPerChar) > maxTokens) {
            let remaining = currentChunk;
            while (remaining.length > 0) {
                const subChunk = remaining.slice(0, maxChars);
                chunks.push(subChunk.trim());
                remaining = remaining.slice(maxChars);
            }
            currentChunk = '';
        }
    }

    if (currentChunk.trim()) chunks.push(currentChunk.trim());
    return chunks;
}

// Learning Paths Endpoint
app.post('/api/learning-paths', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { interest, skill = 'beginner', time = '5-10' } = req.body;
    if (!process.env.GROQ_API_KEY) {
        return res.status(500).json({ error: 'Groq API key not configured' });
    }
    try {
        const initialMessage = `Generate a learning path for ${interest} with a skill level of ${skill} and ${time} hours per week available.`;
        const cacheMessages = [
            { role: 'system', content: `Generate a structured learning path with 5 steps for "${interest}" (skill: ${skill}, ${time} hrs/week). Each step has a title and 4-6 subtopics. Return JSON.` },
            { role: 'user', content: initialMessage }
        ];
        const cacheKey = getCacheKey(cacheMessages);
        const cached = getCachedResponse(cacheKey);
        let rawPath, steps;
        if (cached) {
            rawPath = cached.rawPath;
            steps = cached.steps;
        } else {
            const messages = [
                {
                    role: 'system',
                    content: `You are an expert educator. Generate a structured learning path with 5 steps for "${interest}" (skill: ${skill}, ${time} hrs/week). Each step has a title and 4-6 subtopics with name, description, estimated time, and suggested resources. Return JSON: { "steps": [{ "title": string, "subtopics": [{ "name": string, "description": string, "estimatedTime": string, "resources": [string] }] }] }. No extra text.`
                },
                { role: 'user', content: initialMessage }
            ];
            const completion = await groq.chat.completions.create({
                model: 'llama3-70b-8192',
                messages: trimConversationHistory(messages, 3000),
                max_tokens: 800,
                temperature: 0.7
            });
            rawPath = completion.choices[0].message.content;
            try {
                const parsed = JSON.parse(rawPath);
                if (parsed.steps && Array.isArray(parsed.steps)) {
                    steps = parsed.steps.map(step => ({
                        title: step.title,
                        subtopics: step.subtopics.map(sub => ({
                            name: sub.name,
                            description: sub.description,
                            estimatedTime: sub.estimatedTime,
                            resources: sub.resources
                        }))
                    }));
                } else {
                    throw new Error('Invalid JSON structure');
                }
            } catch (e) {
                console.warn('JSON parsing failed, falling back to text parsing:', e.message);
                const sections = rawPath.split(/\n\s*\n/);
                for (const section of sections) {
                    const lines = section.split('\n').filter(line => line.trim());
                    if (lines.length < 2) continue;
                    const title = lines[0].replace(/^\d+[\.\)]\s*|Step\s*\d+[\.\)]\s*/i, '').trim();
                    const subtopics = lines.slice(1).map(line => line.replace(/^[-•*]\s*/, '').trim()).filter(line => line);
                    if (title && subtopics.length) steps.push({ title, subtopics });
                }
            }
            setCachedResponse(cacheKey, { rawPath, steps });
        }

        const learningPath = new LearningPath({
            userId: req.session.user._id,
            interest,
            skill,
            time,
            path: steps,
            chatHistory: [
                { role: 'user', content: initialMessage },
                { role: 'assistant', content: rawPath }
            ]
        });
        await learningPath.save();

        res.json({ id: learningPath._id, path: steps, skill, time, interest, chatHistory: learningPath.chatHistory });
    } catch (error) {
        next(error);
    }
});

// Study Materials Endpoint
app.post('/api/study-materials', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { topic, filter = 'all' } = req.body;
    if (!process.env.GROQ_API_KEY) {
        return res.status(500).json({ error: 'Groq API key not configured' });
    }
    try {
        const cacheMsgs = [
            { role: 'system', content: `Recommend 8-12 resources for "${topic}" from YouTube, Tutorialspoint, GeeksforGeeks. Return JSON.` },
            { role: 'user', content: `Recommend resources for ${topic} from YouTube, Tutorialspoint, GeeksforGeeks only.` }
        ];
        const cacheKey = getCacheKey(cacheMsgs);
        const cached = getCachedResponse(cacheKey);
        let results = [];
        if (cached) {
            results = cached;
        } else {
            const completion = await groq.chat.completions.create({
                model: 'llama3-8b-8192',
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert educator. Recommend 8-12 resources for "${topic}" from YouTube (3-5), Tutorialspoint (3-5), and GeeksforGeeks (3-5) only. Return JSON array: [{ "type": "video|tutorial|article", "title": string, "url": string, "description": string, "source": "YouTube|Tutorialspoint|GeeksforGeeks", "duration": string }]. No extra text.`
                    },
                    { role: 'user', content: `Recommend resources for ${topic} from YouTube, Tutorialspoint, GeeksforGeeks only.` }
                ],
                max_tokens: 1000,
                temperature: 0.7
            });

            const rawResults = completion.choices[0].message.content;
            try {
                results = JSON.parse(rawResults);
                if (!Array.isArray(results) || results.length < 8) {
                    throw new Error('Invalid JSON structure or insufficient resources');
                }
                results.forEach(resource => {
                    if (!resource.type || !resource.title || !resource.url || !resource.description || !resource.source) {
                        throw new Error('Missing required fields in resource object');
                    }
                });
            } catch (e) {
                console.warn('JSON parsing failed, using fallback:', e.message);
                results = [
                    { type: 'video', title: `Introduction to ${topic}`, url: 'https://www.youtube.com/watch?v=example', description: 'A basic introduction video.', source: 'YouTube', duration: '10 minutes' },
                    { type: 'article', title: `${topic} Tutorial`, url: 'https://www.tutorialspoint.com/example', description: 'Step-by-step tutorial.', source: 'Tutorialspoint' },
                    { type: 'article', title: `${topic} Guide`, url: 'https://www.geeksforgeeks.org/example', description: 'Comprehensive guide.', source: 'GeeksforGeeks' }
                ];
            }
            setCachedResponse(cacheKey, results);
        }

        const studyMaterial = new StudyMaterial({
            userId: req.session.user._id,
            topic,
            filter,
            results
        });
        await studyMaterial.save();

        res.json(results);
    } catch (error) {
        next(error);
    }
});

function parseDuration(duration) {
    const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    const hours = parseInt(match[1] || 0) * 3600;
    const minutes = parseInt(match[2] || 0) * 60;
    const seconds = parseInt(match[3] || 0);
    return hours + minutes + seconds;
}

// Resource Recommendations Endpoint
app.post('/api/resource-recommendations', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { topic } = req.body;
    if (!topic) {
        return res.status(400).json({ success: false, message: 'Topic is required' });
    }

    try {
        const cacheMsgs = [
            { role: 'system', content: `Recommend 5-8 resources for "${topic}". Return JSON array.` },
            { role: 'user', content: `Recommend resources for the topic: ${topic}` }
        ];
        const cacheKey = getCacheKey(cacheMsgs);
        const cached = getCachedResponse(cacheKey);
        let resources = [];
        if (cached) {
            resources = cached;
        } else {
            const completion = await groq.chat.completions.create({
                model: 'llama3-8b-8192',
                messages: [
                    {
                        role: 'system',
                        content: `You are an AI assistant. Suggest 5-8 resources (videos, articles, books, courses) for "${topic}". Return JSON array: [{ "type": "video|article|book|course", "title": string, "url": string }]. No extra text.`
                    },
                    { role: 'user', content: `Recommend resources for the topic: ${topic}` }
                ],
                max_tokens: 600,
                temperature: 0.7
            });

            const rawResources = completion.choices[0].message.content;
            try {
                resources = JSON.parse(rawResources);
                if (!Array.isArray(resources) || resources.length < 5) {
                    throw new Error('Invalid resources response format or insufficient resources');
                }
                resources.forEach(resource => {
                    if (!resource.type || !resource.title || !resource.url) {
                        throw new Error('Missing required fields in resource object');
                    }
                });
            } catch (e) {
                console.error('Error parsing resources:', e.message);
                resources = [
                    { type: 'video', title: `Introduction to ${topic}`, url: 'https://example.com/video' },
                    { type: 'article', title: `${topic} Overview`, url: 'https://example.com/article' },
                    { type: 'book', title: `Book on ${topic}`, url: 'https://example.com/book' },
                    { type: 'course', title: `${topic} Course`, url: 'https://example.com/course' }
                ];
            }
            setCachedResponse(cacheKey, resources);
        }

        const resourceRecommendation = new ResourceRecommendation({
            userId: req.session.user._id,
            topic_id: topic,
            topic_name: topic,
            resources
        });
        await resourceRecommendation.save();

        res.json({ success: true, resources });
    } catch (error) {
        next(error);
    }
});

// Career Guidance Endpoint
app.post('/api/career-guidance', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { skills, interests, experience } = req.body;
    console.log('Received career guidance request:', { skills, interests, experience });

    if (!skills || !interests || !experience) {
        console.log('Missing required fields');
        return res.status(400).json({ success: false, message: 'Please provide skills, interests, and experience' });
    }

    try {
        const cacheMsgs = [
            { role: 'system', content: `Suggest 3-5 careers for skills: "${skills}", interests: "${interests}", experience: "${experience}". Return JSON.` },
            { role: 'user', content: `Suggest career paths for my skills (${skills}), interests (${interests}), and experience (${experience}).` }
        ];
        const cacheKey = getCacheKey(cacheMsgs);
        const cached = getCachedResponse(cacheKey);
        let careers = [];
        if (cached) {
            careers = cached;
        } else {
            const completion = await groq.chat.completions.create({
                model: 'llama3-8b-8192',
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert career advisor. Suggest 3-5 careers for skills: "${skills}", interests: "${interests}", experience: "${experience}". Return JSON array: [{ "Title": string, "Description": string, "Match": 70-95, "Growth": "High|Medium|Low", "Solution": string }]. No extra text.`
                    },
                    { role: 'user', content: `Suggest career paths for my skills (${skills}), interests (${interests}), and experience (${experience}).` }
                ],
                max_tokens: 800,
                temperature: 0.7
            });

            const rawCareers = completion.choices[0].message.content;
            console.log('Raw careers response from Groq:', rawCareers);

            try {
                careers = JSON.parse(rawCareers);
                if (!Array.isArray(careers) || careers.length < 3) {
                    throw new Error('Invalid career response format or insufficient careers');
                }
                careers.forEach(career => {
                    if (!career.Title || !career.Description || !career.Match || !career.Growth || !career.Solution) {
                        throw new Error('Missing required fields in career object');
                    }
                });
            } catch (e) {
                console.error('Error parsing or validating careers:', e.message);
                careers = [
                    {
                        "Title": "Junior AI Developer",
                        "Description": "As a Junior AI Developer, you'll work on building and implementing AI models using various programming languages to solve complex problems in industries such as healthcare, finance, and education.",
                        "Match": 85,
                        "Growth": "High",
                        "Solution": "Start by learning popular AI libraries and frameworks like TensorFlow, PyTorch, or Brain.js, and then build projects to demonstrate your skills."
                    },
                    {
                        "Title": "AI/ML Engineer",
                        "Description": "As an AI/ML Engineer, you'll design and develop intelligent systems that can learn, reason, and interact with humans using machine learning algorithms.",
                        "Match": 90,
                        "Growth": "High",
                        "Solution": "Gain experience with popular machine learning frameworks like Scikit-Learn, Keras, or H2O.ai, and participate in Kaggle competitions to improve your skills."
                    },
                    {
                        "Title": "Full-Stack Developer with AI Focus",
                        "Description": "As a Full-Stack Developer with an AI focus, you'll work on building web applications that integrate AI and machine learning capabilities to create seamless user experiences.",
                        "Match": 80,
                        "Growth": "Medium",
                        "Solution": "Master both frontend (React, Vue) and backend (Node.js, Python) technologies while integrating AI APIs or libraries into your projects."
                    }
                ];
            }
            setCachedResponse(cacheKey, careers);
        }

        res.json({ success: true, recommendations: careers });
    } catch (error) {
        next(error);
    }
});

// Chat Endpoint
app.post('/api/chat', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { message, history = [], learningGoal = '' } = req.body;
    try {
        const messages = [
            {
                role: 'system',
                content: `You are an AI Virtual Mentor. Answer educational queries concisely and accurately. Learning goal: "${learningGoal}". Use chat history for context. Date: June 17, 2026.`
            },
            ...history,
            { role: 'user', content: message }
        ];

        const completion = await groq.chat.completions.create({
            model: 'llama3-8b-8192',
            messages: trimConversationHistory(messages, 2000),
            max_tokens: 200,
            temperature: 0.6
        });

        res.json({ reply: completion.choices[0].message.content });
    } catch (error) {
        next(error);
    }
});

// YouTube Summarizer Endpoint
app.post('/api/youtube-summarizer', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { youtubeLink } = req.body;

    // Validate YouTube URL
    const videoIdMatch = youtubeLink.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
    if (!videoIdMatch) {
        return res.status(400).json({ success: false, message: 'Invalid YouTube URL' });
    }
    const videoId = videoIdMatch[1];

    try {
        // Step 1: Fetch video metadata using YouTube Data API
        const videoResponse = await youtube.videos.list({
            part: 'snippet',
            id: videoId
        });

        if (!videoResponse.data.items || videoResponse.data.items.length === 0) {
            return res.status(404).json({ success: false, message: 'Video not found' });
        }

        const video = videoResponse.data.items[0].snippet;
        const title = video.title;
        const channel = video.channelTitle;
        const description = video.description;

        // Step 2: Fetch transcript (if available)
        let transcriptText = '';
        try {
            const transcript = await youtubeTranscript.fetchTranscript(videoId, { lang: 'en' });
            transcriptText = transcript.map(t => t.text).join(' ');
        } catch (transcriptError) {
            console.warn('Transcript unavailable, falling back to description:', transcriptError.message);
            transcriptText = description; // Fallback to description if transcript isn’t available
        }

        if (!transcriptText) {
            return res.status(400).json({ success: false, message: 'No transcript or description available to summarize' });
        }

        // Step 3: Generate summary using Groq
        const completion = await groq.chat.completions.create({
            model: 'llama3-8b-8192',
            messages: [
                {
                    role: 'system',
                    content: `You are an AI assistant. Summarize this YouTube video in 2-3 sentences covering key points.`
                },
                {
                    role: 'user',
                    content: `Summarize this YouTube video content:\n${transcriptText.slice(0, 4000)}`
                }
            ],
            max_tokens: 700,
            temperature: 0.6
        });

        const summary = completion.choices[0].message.content;

        // Step 4: Send response
        res.json({
            success: true,
            title,
            channel,
            summary,
            link: `https://www.youtube.com/watch?v=${videoId}`
        });
    } catch (error) {
        console.error('Error in YouTube summarizer:', error.message);
        next(error);
    }
});

// Quiz Upload and Generation Endpoint
app.post('/api/quiz-upload', ensureAuthenticated, upload.array('files'), async (req, res, next) => {
    const files = req.files;
    if (!files || files.length === 0) {
        return res.status(400).json({ success: false, error: 'No files uploaded' });
    }

    const validTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    const invalidFiles = files.filter(file => !validTypes.includes(file.mimetype));
    if (invalidFiles.length > 0) {
        files.forEach(file => fs.unlinkSync(file.path));
        return res.status(400).json({ success: false, error: 'Only PDF (.pdf), Word (.doc), or Word (.docx) files are allowed' });
    }

    try {
        let combinedText = '';
        for (const file of files) {
            if (file.mimetype === 'application/pdf') {
                const dataBuffer = fs.readFileSync(file.path);
                const pdfData = await pdfParse(dataBuffer);
                combinedText += pdfData.text + '\n';
            } else {
                const result = await mammoth.extractRawText({ path: file.path });
                combinedText += result.value + '\n';
            }
        }

        const estimatedTokens = Math.ceil(combinedText.length / 4);
        const MAX_TOKENS_PER_REQUEST = 5000;
        let questions = [];

        if (estimatedTokens > MAX_TOKENS_PER_REQUEST) {
            const chunks = splitContent(combinedText, MAX_TOKENS_PER_REQUEST);
            for (let i = 0; i < chunks.length; i++) {
                const chunkQuestions = await generateQuizQuestions(chunks[i]);
                questions.push(...chunkQuestions);
                if (i < chunks.length - 1) await new Promise(resolve => setTimeout(resolve, 2000));
            }
        } else {
            questions = await generateQuizQuestions(combinedText);
        }

        res.json({ success: true, questions });
    } catch (error) {
        next(error);
    } finally {
        files.forEach(file => fs.existsSync(file.path) && fs.unlinkSync(file.path));
    }
});

async function generateQuizQuestions(content) {
    const completion = await groq.chat.completions.create({
        model: 'llama3-8b-8192',
        messages: [
            {
                role: 'system',
                content: `You are an AI assistant. Generate 5-10 MCQs from this text. Each: 4 options (a-d), correct (0-3). Return JSON array: [{ "question": string, "options": [string], "correct": int }].`
            },
            { role: 'user', content: `Generate quiz questions from this text:\n${content.slice(0, 4000)}` }
        ],
        max_tokens: 500,
        temperature: 0.6
    });

    const rawQuestions = completion.choices[0].message.content;
    let parsedQuestions;
    try {
        parsedQuestions = JSON.parse(rawQuestions);
        if (!Array.isArray(parsedQuestions) || parsedQuestions.length < 5) throw new Error('Insufficient questions');
        parsedQuestions.forEach(q => {
            if (!q.question || !Array.isArray(q.options) || q.options.length !== 4 || typeof q.correct !== 'number' || q.correct < 0 || q.correct > 3) {
                throw new Error('Invalid question format');
            }
        });
    } catch (e) {
        console.warn('Failed to parse questions, using fallback:', e.message);
        parsedQuestions = [
            { question: "What is the main topic of the text?", options: ["A", "B", "C", "D"], correct: 0 },
            { question: "What is a key detail mentioned?", options: ["X", "Y", "Z", "W"], correct: 1 },
            { question: "What can be inferred from the text?", options: ["P", "Q", "R", "S"], correct: 2 }
        ];
    }
    return parsedQuestions;
}

// Quiz Generation Endpoint (topic-based)
app.post('/api/quiz-generate', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { topic } = req.body;
    if (!topic) {
        return res.status(400).json({ success: false, error: 'Topic is required' });
    }

    try {
        const cacheMsgs = [
            { role: 'system', content: `Generate 5-10 MCQs about "${topic}". Return JSON array.` },
            { role: 'user', content: `Generate quiz questions for the topic: ${topic}` }
        ];
        const cacheKey = getCacheKey(cacheMsgs);
        const cached = getCachedResponse(cacheKey);
        let questions;
        if (cached) {
            questions = cached;
        } else {
            const completion = await groq.chat.completions.create({
                model: 'llama3-8b-8192',
                messages: [
                    {
                        role: 'system',
                        content: `You are an AI assistant. Generate 5-10 MCQs about "${topic}". Each: 4 options (a-d), correct (0-3). Return JSON array: [{ "question": string, "options": [string], "correct": int }].`
                    },
                    { role: 'user', content: `Generate quiz questions for the topic: ${topic}` }
                ],
                max_tokens: 400,
                temperature: 0.6
            });

            const rawQuestions = completion.choices[0].message.content;
            try {
                questions = JSON.parse(rawQuestions);
                if (!Array.isArray(questions) || questions.length < 5) throw new Error('Insufficient questions');
                questions.forEach(q => {
                    if (!q.question || !Array.isArray(q.options) || q.options.length !== 4 || typeof q.correct !== 'number' || q.correct < 0 || q.correct > 3) {
                        throw new Error('Invalid question format');
                    }
                });
            } catch (e) {
                console.warn('Failed to parse questions, using fallback:', e.message);
                questions = [
                    { question: `What is a key concept in ${topic}?`, options: ["A", "B", "C", "D"], correct: 0 },
                    { question: `What is an important aspect of ${topic}?`, options: ["X", "Y", "Z", "W"], correct: 1 },
                    { question: `How does ${topic} relate to other fields?`, options: ["P", "Q", "R", "S"], correct: 2 }
                ];
            }
            setCachedResponse(cacheKey, questions);
        }

        res.json({ success: true, questions });
    } catch (error) {
        next(error);
    }
});

// Quiz Submission Endpoint
app.post('/api/submit-quiz', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { answers, topic } = req.body;
    if (!Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ success: false, error: 'No answers provided' });
    }

    try {
        let correctAnswers = 0;
        answers.forEach(answer => {
            if (answer.selectedAnswer === answer.correctAnswer) correctAnswers++;
        });

        const totalQuestions = answers.length;
        const percentage = Math.round((correctAnswers / totalQuestions) * 100);

        const quizScore = new QuizScore({
            userId: req.session.user._id,
            topic: topic || 'Generated Quiz',
            score: correctAnswers,
            total: totalQuestions
        });
        await quizScore.save();

        res.json({
            success: true,
            result: { correctAnswers, totalQuestions, percentage }
        });
    } catch (error) {
        next(error);
    }
});

// History Endpoints
app.get('/api/history/learning-paths', ensureAuthenticated, async (req, res, next) => {
    try {
        const paths = await LearningPath.find({ userId: req.session.user._id })
            .sort({ createdAt: -1 })
            .limit(10);
        res.json(paths);
    } catch (error) {
        next(error);
    }
});

// Path Progress Endpoints
app.get('/api/learning-paths/:id/progress', ensureAuthenticated, async (req, res, next) => {
    try {
        const progress = await PathProgress.findOne({
            userId: req.session.user._id,
            pathId: req.params.id
        });
        res.json(progress || { completedSteps: [] });
    } catch (error) {
        next(error);
    }
});

app.post('/api/learning-paths/:id/progress', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { stepIndex, subtopicIndex } = req.body;
    if (typeof stepIndex !== 'number' || typeof subtopicIndex !== 'number') {
        return res.status(400).json({ success: false, message: 'Invalid step or subtopic index' });
    }
    try {
        let progress = await PathProgress.findOne({
            userId: req.session.user._id,
            pathId: req.params.id
        });
        if (!progress) {
            progress = new PathProgress({
                userId: req.session.user._id,
                pathId: req.params.id,
                completedSteps: []
            });
        }
        const existing = progress.completedSteps.find(s => s.stepIndex === stepIndex && s.subtopicIndex === subtopicIndex);
        if (!existing) {
            progress.completedSteps.push({
                stepIndex,
                subtopicIndex,
                completedAt: new Date()
            });
            await progress.save();
        }
        res.json({ success: true, completedSteps: progress.completedSteps });
    } catch (error) {
        next(error);
    }
});

app.get('/api/history/learning-paths/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const path = await LearningPath.findOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (!path) return res.status(404).json({ success: false, message: 'Learning path not found' });
        res.json(path);
    } catch (error) {
        next(error);
    }
});

app.get('/api/history/study-materials', ensureAuthenticated, async (req, res, next) => {
    try {
        const materials = await StudyMaterial.find({ userId: req.session.user._id })
            .sort({ createdAt: -1 })
            .limit(10);
        res.json(materials);
    } catch (error) {
        next(error);
    }
});

app.get('/api/history/study-materials/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        console.log(`Fetching study material ID: ${req.params.id} for user: ${req.session.user._id}`);
        const material = await StudyMaterial.findOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (!material) {
            console.log(`Study material ${req.params.id} not found or not authorized for user ${req.session.user._id}`);
            return res.status(404).json({
                success: false,
                message: 'Study material not found or not authorized',
                userId: req.session.user._id,
                requestedId: req.params.id
            });
        }
        console.log(`Study material ${req.params.id} found:`, material);
        res.json(material);
    } catch (error) {
        console.error(`Error fetching study material ${req.params.id}:`, error.message);
        next(error);
    }
});

app.get('/api/history/quiz-scores', ensureAuthenticated, async (req, res, next) => {
    try {
        const scores = await QuizScore.find({ userId: req.session.user._id })
            .sort({ createdAt: -1 })
            .limit(10);
        res.json(scores);
    } catch (error) {
        next(error);
    }
});

app.get('/api/history/resource-recommendations', ensureAuthenticated, async (req, res, next) => {
    try {
        const recommendations = await ResourceRecommendation.find({ userId: req.session.user._id })
            .sort({ createdAt: -1 })
            .limit(10);
        res.json(recommendations);
    } catch (error) {
        next(error);
    }
});

app.get('/api/history/resource-recommendations/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const recommendation = await ResourceRecommendation.findOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (!recommendation) return res.status(404).json({ success: false, message: 'Resource recommendation not found' });
        res.json(recommendation);
    } catch (error) {
        next(error);
    }
});

app.put('/api/history/resource-recommendations/:id/resources/:resourceIndex/complete', ensureAuthenticated, async (req, res, next) => {
    try {
        const { id, resourceIndex } = req.params;
        const index = parseInt(resourceIndex);
        if (isNaN(index) || index < 0) {
            return res.status(400).json({ success: false, message: 'Invalid resource index' });
        }

        const recommendation = await ResourceRecommendation.findOne({
            _id: id,
            userId: req.session.user._id
        });
        if (!recommendation) {
            return res.status(404).json({ success: false, message: 'Resource recommendation not found' });
        }

        if (index >= recommendation.resources.length) {
            return res.status(400).json({ success: false, message: 'Resource index out of range' });
        }

        recommendation.resources[index].completed = true;
        await recommendation.save();

        res.json({ success: true, message: 'Resource marked as completed' });
    } catch (error) {
        next(error);
    }
});

// Meeting Link Endpoints
app.post('/api/meeting-links', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { roomName } = req.body;
    try {
        const meetingLink = `https://meet.jit.si/${roomName}-${Date.now()}`;
        const meeting = new MeetingLink({
            userId: req.session.user._id,
            meetingLink,
            roomName
        });
        await meeting.save();
        res.json({ success: true, meetingLink });
    } catch (error) {
        next(error);
    }
});

app.get('/api/meeting-links', ensureAuthenticated, async (req, res, next) => {
    try {
        const meetings = await MeetingLink.find({ userId: req.session.user._id })
            .sort({ createdAt: -1 })
            .limit(10);
        res.json(meetings);
    } catch (error) {
        next(error);
    }
});

// Admin Meeting Links Endpoints
app.get('/api/admin/meeting-links', ensureAdmin, async (req, res, next) => {
    try {
        const meetings = await MeetingLink.find()
            .populate('userId', 'username') // Populate username from User collection
            .sort({ createdAt: -1 });
        res.json(meetings);
    } catch (error) {
        console.error('Error fetching all meeting links:', error);
        next(error);
    }
});

app.delete('/api/admin/meeting-links/:id', ensureAdmin, async (req, res, next) => {
    try {
        const result = await MeetingLink.deleteOne({ _id: req.params.id });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Meeting link not found' });
        }
        res.json({ success: true, message: 'Meeting link deleted successfully' });
    } catch (error) {
        console.error(`Error deleting meeting link ${req.params.id}:`, error);
        next(error);
    }
});

// Delete Endpoints
app.delete('/api/history/learning-paths/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const result = await LearningPath.deleteOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Learning path not found or not authorized' });
        }
        res.json({ success: true, message: 'Learning path deleted successfully' });
    } catch (error) {
        next(error);
    }
});

app.delete('/api/history/study-materials/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const result = await StudyMaterial.deleteOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Study material not found or not authorized' });
        }
        res.json({ success: true, message: 'Study material deleted successfully' });
    } catch (error) {
        next(error);
    }
});

app.delete('/api/history/quiz-scores/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const result = await QuizScore.deleteOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Quiz score not found or not authorized' });
        }
        res.json({ success: true, message: 'Quiz score deleted successfully' });
    } catch (error) {
        next(error);
    }
});

app.delete('/api/history/resource-recommendations/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const result = await ResourceRecommendation.deleteOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Resource recommendation not found or not authorized' });
        }
        res.json({ success: true, message: 'Resource recommendation deleted successfully' });
    } catch (error) {
        next(error);
    }
});


// ============================================================================
// ROADMAP.SH INTEGRATION - Smart Matching & Learning Path Priority
// ============================================================================

// Curated list of roadmaps from roadmap.sh
const AVAILABLE_ROADMAPS = {
    "role-based": [
        { id: "frontend", title: "Frontend Developer", url: "https://roadmap.sh/frontend", keywords: ["frontend", "front-end", "web design", "ui", "html", "css", "javascript", "web development"] },
        { id: "backend", title: "Backend Developer", url: "https://roadmap.sh/backend", keywords: ["backend", "back-end", "server", "api", "database", "web development"] },
        { id: "full-stack", title: "Full Stack Developer", url: "https://roadmap.sh/full-stack", keywords: ["full stack", "fullstack", "web development", "web dev", "full-stack"] },
        { id: "devops", title: "DevOps Engineer", url: "https://roadmap.sh/devops", keywords: ["devops", "deployment", "ci/cd", "infrastructure", "automation"] },
        { id: "devsecops", title: "DevSecOps", url: "https://roadmap.sh/devsecops", keywords: ["devsecops", "security", "devops", "secure deployment"] },
        { id: "data-analyst", title: "Data Analyst", url: "https://roadmap.sh/data-analyst", keywords: ["data analyst", "data analysis", "analytics", "data"] },
        { id: "ai-engineer", title: "AI Engineer", url: "https://roadmap.sh/ai-engineer", keywords: ["ai engineer", "artificial intelligence", "ai", "machine learning"] },
        { id: "ai-data-scientist", title: "AI and Data Scientist", url: "https://roadmap.sh/ai-data-scientist", keywords: ["data scientist", "ai", "data science", "machine learning"] },
        { id: "data-engineer", title: "Data Engineer", url: "https://roadmap.sh/data-engineer", keywords: ["data engineer", "data engineering", "big data", "etl"] },
        { id: "android", title: "Android Developer", url: "https://roadmap.sh/android", keywords: ["android", "mobile", "app development", "kotlin", "java"] },
        { id: "machine-learning", title: "Machine Learning Engineer", url: "https://roadmap.sh/machine-learning", keywords: ["machine learning", "ml", "ai", "deep learning"] },
        { id: "postgresql-dba", title: "PostgreSQL DBA", url: "https://roadmap.sh/postgresql-dba", keywords: ["postgresql", "postgres", "dba", "database administrator"] },
        { id: "ios", title: "iOS Developer", url: "https://roadmap.sh/ios", keywords: ["ios", "iphone", "mobile", "swift", "app development"] },
        { id: "blockchain", title: "Blockchain Developer", url: "https://roadmap.sh/blockchain", keywords: ["blockchain", "crypto", "web3", "smart contracts"] },
        { id: "qa", title: "QA Engineer", url: "https://roadmap.sh/qa", keywords: ["qa", "quality assurance", "testing", "test automation"] },
        { id: "software-architect", title: "Software Architect", url: "https://roadmap.sh/software-architect", keywords: ["software architect", "architecture", "system design"] },
        { id: "cyber-security", title: "Cyber Security Expert", url: "https://roadmap.sh/cyber-security", keywords: ["cyber security", "security", "infosec", "cybersecurity"] },
        { id: "ux-design", title: "UX Designer", url: "https://roadmap.sh/ux-design", keywords: ["ux", "user experience", "design", "ui/ux"] },
        { id: "technical-writer", title: "Technical Writer", url: "https://roadmap.sh/technical-writer", keywords: ["technical writer", "documentation", "writing"] },
        { id: "game-developer", title: "Game Developer", url: "https://roadmap.sh/game-developer", keywords: ["game developer", "game development", "gaming", "unity", "unreal"] },
        { id: "server-side-game-developer", title: "Server Side Game Developer", url: "https://roadmap.sh/server-side-game-developer", keywords: ["game server", "multiplayer", "game backend"] },
        { id: "mlops", title: "MLOps Engineer", url: "https://roadmap.sh/mlops", keywords: ["mlops", "machine learning operations", "ml deployment"] },
        { id: "product-manager", title: "Product Manager", url: "https://roadmap.sh/product-manager", keywords: ["product manager", "pm", "product management"] },
        { id: "engineering-manager", title: "Engineering Manager", url: "https://roadmap.sh/engineering-manager", keywords: ["engineering manager", "tech lead", "team lead"] },
        { id: "devrel", title: "Developer Relations", url: "https://roadmap.sh/devrel", keywords: ["developer relations", "devrel", "developer advocate"] },
        { id: "bi-analyst", title: "BI Analyst", url: "https://roadmap.sh/bi-analyst", keywords: ["bi analyst", "business intelligence", "analytics"] }
    ],
    "skill-based": [
        { id: "sql", title: "SQL", url: "https://roadmap.sh/sql", keywords: ["sql", "database", "queries"] },
        { id: "computer-science", title: "Computer Science", url: "https://roadmap.sh/computer-science", keywords: ["computer science", "cs", "algorithms", "data structures"] },
        { id: "react", title: "React", url: "https://roadmap.sh/react", keywords: ["react", "reactjs", "react.js", "frontend"] },
        { id: "vue", title: "Vue", url: "https://roadmap.sh/vue", keywords: ["vue", "vuejs", "vue.js", "frontend"] },
        { id: "angular", title: "Angular", url: "https://roadmap.sh/angular", keywords: ["angular", "angularjs", "frontend"] },
        { id: "javascript", title: "JavaScript", url: "https://roadmap.sh/javascript", keywords: ["javascript", "js", "ecmascript"] },
        { id: "typescript", title: "TypeScript", url: "https://roadmap.sh/typescript", keywords: ["typescript", "ts"] },
        { id: "nodejs", title: "Node.js", url: "https://roadmap.sh/nodejs", keywords: ["node", "nodejs", "node.js", "backend", "express"] },
        { id: "python", title: "Python", url: "https://roadmap.sh/python", keywords: ["python", "py", "django", "flask"] },
        { id: "system-design", title: "System Design", url: "https://roadmap.sh/system-design", keywords: ["system design", "architecture", "scalability"] },
        { id: "java", title: "Java", url: "https://roadmap.sh/java", keywords: ["java", "jvm"] },
        { id: "aspnet-core", title: "ASP.NET Core", url: "https://roadmap.sh/aspnet-core", keywords: ["asp.net", "aspnet", ".net", "dotnet", "c#"] },
        { id: "api-design", title: "API Design", url: "https://roadmap.sh/api-design", keywords: ["api", "rest", "api design", "restful"] },
        { id: "spring-boot", title: "Spring Boot", url: "https://roadmap.sh/spring-boot", keywords: ["spring", "spring boot", "java"] },
        { id: "flutter", title: "Flutter", url: "https://roadmap.sh/flutter", keywords: ["flutter", "dart", "mobile"] },
        { id: "cpp", title: "C++", url: "https://roadmap.sh/cpp", keywords: ["c++", "cpp", "c plus plus"] },
        { id: "rust", title: "Rust", url: "https://roadmap.sh/rust", keywords: ["rust", "systems programming"] },
        { id: "golang", title: "Go", url: "https://roadmap.sh/golang", keywords: ["go", "golang", "google go"] },
        { id: "software-design-architecture", title: "Design and Architecture", url: "https://roadmap.sh/software-design-architecture", keywords: ["software design", "architecture", "design patterns"] },
        { id: "graphql", title: "GraphQL", url: "https://roadmap.sh/graphql", keywords: ["graphql", "api", "query language"] },
        { id: "react-native", title: "React Native", url: "https://roadmap.sh/react-native", keywords: ["react native", "mobile", "react"] },
        { id: "design-system", title: "Design System", url: "https://roadmap.sh/design-system", keywords: ["design system", "ui library", "component library"] },
        { id: "prompt-engineering", title: "Prompt Engineering", url: "https://roadmap.sh/prompt-engineering", keywords: ["prompt engineering", "ai prompts", "llm"] },
        { id: "mongodb", title: "MongoDB", url: "https://roadmap.sh/mongodb", keywords: ["mongodb", "nosql", "database"] },
        { id: "linux", title: "Linux", url: "https://roadmap.sh/linux", keywords: ["linux", "unix", "operating system"] },
        { id: "kubernetes", title: "Kubernetes", url: "https://roadmap.sh/kubernetes", keywords: ["kubernetes", "k8s", "container orchestration"] },
        { id: "docker", title: "Docker", url: "https://roadmap.sh/docker", keywords: ["docker", "containers", "containerization"] },
        { id: "aws", title: "AWS", url: "https://roadmap.sh/aws", keywords: ["aws", "amazon web services", "cloud"] },
        { id: "terraform", title: "Terraform", url: "https://roadmap.sh/terraform", keywords: ["terraform", "infrastructure as code", "iac"] },
        { id: "datastructures-and-algorithms", title: "Data Structures & Algorithms", url: "https://roadmap.sh/datastructures-and-algorithms", keywords: ["data structures", "algorithms", "dsa", "coding"] },
        { id: "redis", title: "Redis", url: "https://roadmap.sh/redis", keywords: ["redis", "cache", "in-memory database"] },
        { id: "git-github", title: "Git and GitHub", url: "https://roadmap.sh/git-github", keywords: ["git", "github", "version control"] },
        { id: "php", title: "PHP", url: "https://roadmap.sh/php", keywords: ["php", "web development"] },
        { id: "cloudflare", title: "Cloudflare", url: "https://roadmap.sh/cloudflare", keywords: ["cloudflare", "cdn", "edge computing"] },
        { id: "ai-red-teaming", title: "AI Red Teaming", url: "https://roadmap.sh/ai-red-teaming", keywords: ["ai red teaming", "ai security", "adversarial ai"] },
        { id: "ai-agents", title: "AI Agents", url: "https://roadmap.sh/ai-agents", keywords: ["ai agents", "autonomous agents", "ai"] },
        { id: "nextjs", title: "Next.js", url: "https://roadmap.sh/nextjs", keywords: ["next", "nextjs", "next.js", "react"] },
        { id: "code-review", title: "Code Review", url: "https://roadmap.sh/code-review", keywords: ["code review", "peer review", "code quality"] },
        { id: "kotlin", title: "Kotlin", url: "https://roadmap.sh/kotlin", keywords: ["kotlin", "android", "jvm"] },
        { id: "html", title: "HTML", url: "https://roadmap.sh/html", keywords: ["html", "markup", "web"] },
        { id: "css", title: "CSS", url: "https://roadmap.sh/css", keywords: ["css", "styling", "web design"] },
        { id: "swift-ui", title: "Swift & Swift UI", url: "https://roadmap.sh/swift-ui", keywords: ["swift", "swiftui", "ios", "apple"] },
        { id: "shell-bash", title: "Shell / Bash", url: "https://roadmap.sh/shell-bash", keywords: ["shell", "bash", "scripting", "linux"] },
        { id: "laravel", title: "Laravel", url: "https://roadmap.sh/laravel", keywords: ["laravel", "php", "framework"] },
        { id: "elasticsearch", title: "Elasticsearch", url: "https://roadmap.sh/elasticsearch", keywords: ["elasticsearch", "search", "elk"] },
        { id: "wordpress", title: "WordPress", url: "https://roadmap.sh/wordpress", keywords: ["wordpress", "cms", "web development"] }
    ]
};

// Smart matching function to find best roadmap match
function findBestRoadmapMatch(query) {
    if (!query) return null;

    const queryLower = query.toLowerCase().trim();
    const allRoadmaps = [...AVAILABLE_ROADMAPS["role-based"], ...AVAILABLE_ROADMAPS["skill-based"]];

    let bestMatch = null;
    let highestScore = 0;

    for (const roadmap of allRoadmaps) {
        let score = 0;

        // Exact title match (highest priority)
        if (roadmap.title.toLowerCase() === queryLower) {
            score = 100;
        }
        // Exact ID match
        else if (roadmap.id === queryLower) {
            score = 95;
        }
        // Title contains query
        else if (roadmap.title.toLowerCase().includes(queryLower)) {
            score = 80;
        }
        // Query contains title
        else if (queryLower.includes(roadmap.title.toLowerCase())) {
            score = 75;
        }
        // Check keywords
        else {
            for (const keyword of roadmap.keywords) {
                if (keyword === queryLower) {
                    score = Math.max(score, 90); // Exact keyword match
                } else if (keyword.includes(queryLower) || queryLower.includes(keyword)) {
                    score = Math.max(score, 60); // Partial keyword match
                }
            }
        }

        if (score > highestScore) {
            highestScore = score;
            bestMatch = roadmap;
        }
    }

    // Only return match if score is above threshold
    return highestScore >= 60 ? bestMatch : null;
}

// Smart match endpoint - finds best roadmap for query
app.post('/api/roadmaps/smart-match', (req, res) => {
    const { query } = req.body;
    const match = findBestRoadmapMatch(query);

    if (match) {
        res.json({
            success: true,
            matched: true,
            roadmap: match
        });
    } else {
        res.json({
            success: true,
            matched: false,
            message: 'No matching roadmap found'
        });
    }
});

// Get all available roadmaps
app.get('/api/roadmaps/available', (req, res) => {
    res.json(AVAILABLE_ROADMAPS);
});

// Get user's selected roadmaps
app.get('/api/roadmaps/my-roadmaps', ensureAuthenticated, async (req, res, next) => {
    try {
        const roadmaps = await UserRoadmap.find({ userId: req.session.user._id })
            .sort({ lastAccessedAt: -1 });
        res.json({ success: true, roadmaps });
    } catch (error) {
        next(error);
    }
});

// Select a roadmap
app.post('/api/roadmaps/select', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { roadmapId, roadmapTitle, roadmapUrl, roadmapType } = req.body;
    try {
        if (!roadmapId || !roadmapTitle || !roadmapUrl || !roadmapType) {
            return res.status(400).json({ success: false, message: 'Missing required fields' });
        }

        // Check if already selected
        const existing = await UserRoadmap.findOne({
            userId: req.session.user._id,
            roadmapId
        });
        if (existing) {
            return res.json({ success: true, message: 'Roadmap already selected', roadmap: existing, alreadySelected: true });
        }

        const userRoadmap = new UserRoadmap({
            userId: req.session.user._id,
            roadmapId,
            roadmapTitle,
            roadmapUrl,
            roadmapType
        });
        await userRoadmap.save();

        res.json({ success: true, roadmap: userRoadmap, message: 'Roadmap selected successfully' });
    } catch (error) {
        next(error);
    }
});

// Update roadmap progress
app.put('/api/roadmaps/:id/progress', ensureAuthenticated, validateInput, async (req, res, next) => {
    const { progress, notes } = req.body;
    try {
        if (typeof progress !== 'number' || progress < 0 || progress > 100) {
            return res.status(400).json({ success: false, message: 'Progress must be a number between 0 and 100' });
        }

        const roadmap = await UserRoadmap.findOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (!roadmap) {
            return res.status(404).json({ success: false, message: 'Roadmap not found' });
        }

        roadmap.progress = progress;
        if (notes !== undefined) roadmap.notes = notes;
        roadmap.lastAccessedAt = new Date();
        await roadmap.save();

        res.json({ success: true, roadmap });
    } catch (error) {
        next(error);
    }
});

// Delete a roadmap
app.delete('/api/roadmaps/:id', ensureAuthenticated, async (req, res, next) => {
    try {
        const result = await UserRoadmap.deleteOne({
            _id: req.params.id,
            userId: req.session.user._id
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'Roadmap not found or not authorized' });
        }
        res.json({ success: true, message: 'Roadmap removed successfully' });
    } catch (error) {
        next(error);
    }
});


// Roadmap Data Endpoint - Fetches and parses roadmap.sh pages
app.get('/api/roadmaps/:id/data', async (req, res, next) => {
    const { id } = req.params;
    try {
        const response = await axios.get(`https://roadmap.sh/${id}`, {
            timeout: 10000,
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; YEDU-Mentor/1.0)' }
        });

        const $ = cheerio.load(response.data);
        const nodes = [];
        const edges = [];
        const svg = $('svg');
        
        if (svg.length) {
            // Parse SVG groups as nodes
            svg.find('g').each((i, g) => {
                const $g = $(g);
                const text = $g.find('text').first().text().trim();
                const rect = $g.find('rect').first();
                const transform = $g.attr('transform');
                
                if (!text || !rect.length) return;

                let x = parseFloat(rect.attr('x')) || 0;
                let y = parseFloat(rect.attr('y')) || 0;
                const width = parseFloat(rect.attr('width')) || 150;
                const height = parseFloat(rect.attr('height')) || 40;

                if (transform) {
                    const match = transform.match(/translate\(([^)]+)\)/);
                    if (match) {
                        const parts = match[1].split(',');
                        x += parseFloat(parts[0]) || 0;
                        y += parseFloat(parts[1]) || 0;
                    }
                }

                const nodeId = `node-${i}`;
                const fill = rect.attr('fill') || '#2d2d2d';
                const stroke = rect.attr('stroke') || '#444';

                nodes.push({
                    id: nodeId,
                    type: 'default',
                    position: { x, y },
                    width,
                    height,
                    data: {
                        label: text,
                        style: {
                            backgroundColor: fill,
                            borderColor: stroke,
                            fontSize: 14
                        }
                    }
                });

                // Create edges from preceding node if close vertically
                if (i > 0) {
                    const prev = nodes[i - 1];
                    if (prev && Math.abs(y - prev.position.y) > height) {
                        edges.push({
                            id: `${prev.id}-${nodeId}`,
                            source: prev.id,
                            target: nodeId
                        });
                    }
                }
            });
        }

        // Fallback: generate mock data if no SVG found
        if (nodes.length === 0) {
            const roadmap = [...AVAILABLE_ROADMAPS["role-based"], ...AVAILABLE_ROADMAPS["skill-based"]]
                .find(r => r.id === id);
            
            if (roadmap) {
                const title = roadmap.title;
                const topics = title.split(' ').filter(w => w.length > 2);
                let yOffset = 50;
                topics.forEach((topic, i) => {
                    nodes.push({
                        id: `node-${i}`,
                        type: 'default',
                        position: { x: 50 + (i % 2) * 200, y: yOffset },
                        width: 180,
                        height: 50,
                        data: {
                            label: topic,
                            style: { backgroundColor: '#2d2d2d', borderColor: '#667eea', fontSize: 14 }
                        }
                    });
                    if (i > 0) {
                        edges.push({
                            id: `edge-${i}`,
                            source: `node-${i - 1}`,
                            target: `node-${i}`
                        });
                    }
                    yOffset += 80;
                });
            }
        }

        res.json({ success: true, data: { nodes, edges } });
    } catch (error) {
        console.error(`Error fetching roadmap ${id}:`, error.message);
        res.json({
            success: true,
            data: {
                nodes: [
                    {
                        id: 'node-0',
                        type: 'default',
                        position: { x: 100, y: 100 },
                        width: 300,
                        height: 60,
                        data: {
                            label: `${id.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())} Roadmap`,
                            style: { backgroundColor: '#2d2d2d', borderColor: '#667eea', fontSize: 16 }
                        }
                    }
                ],
                edges: []
            }
        });
    }
});

// Error Handling Middleware
app.use(errorHandler);

// Start Server
app.listen(port, () => {
    console.log(`Server running on port http://localhost:${port}`);
});


// server.js
