# AI MENTOR - Educational Platform

An AI-powered educational mentor platform that provides personalized learning paths, study materials, career guidance, and interactive quizzes.

## Features

- **Personalized Learning Paths**: Generate customized learning paths based on your interests, skill level, and available time
- **Study Materials**: AI-curated resources from YouTube, Tutorialspoint, and GeeksforGeeks
- **Career Guidance**: Get career recommendations based on your skills, interests, and experience
- **Interactive Quizzes**: Upload documents or generate topic-based quizzes
- **YouTube Summarizer**: Summarize YouTube videos for quick learning
- **1-to-1 Mentoring**: Create meeting links for personalized sessions
- **Progress Tracking**: Track your learning progress across different paths

## Prerequisites

- Node.js (v14 or higher)
- MongoDB (running locally or remote instance)
- API Keys:
  - Groq API Key (for AI features)
  - YouTube Data API Key (for video features)

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd AI
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and add your configuration:
   ```env
   PORT=4000
   MONGODB_URI=mongodb://localhost:27017/userAuth
   GROQ_API_KEY=your_groq_api_key_here
   YOUTUBE_API_KEY=your_youtube_api_key_here
   SESSION_SECRET=your_secure_random_session_secret_here
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=your_secure_admin_password_here
   NODE_ENV=development
   ```

4. **Start MongoDB**
   
   Make sure MongoDB is running on your system:
   ```bash
   # On Windows
   net start MongoDB
   
   # On macOS/Linux
   sudo systemctl start mongod
   ```

## Running the Application

### Development Mode (with auto-reload)
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server will start on `http://localhost:4000` (or the port specified in your `.env` file).

## Project Structure

```
AI/
├── Public/              # Frontend files
│   ├── index.html      # Landing page
│   ├── login.html      # User login
│   ├── signup.html     # User registration
│   ├── dashboard.html  # Main dashboard
│   ├── learning-path.html
│   ├── study-materials.html
│   ├── career-guidance.html
│   ├── quiz.js
│   └── ...
├── uploads/            # Temporary file uploads
├── server.js           # Main server file
├── package.json        # Dependencies
├── .env               # Environment variables (not in git)
└── .env.example       # Environment template

```

## Security Features

This application includes several security measures:

- **Helmet**: Sets secure HTTP headers
- **CORS**: Configures Cross-Origin Resource Sharing
- **Rate Limiting**: Prevents brute force attacks (5 attempts per 15 minutes on auth routes)
- **Input Sanitization**: Prevents NoSQL injection and XSS attacks
- **Secure Sessions**: HTTPOnly cookies with configurable secure flag for production
- **Password Hashing**: Uses bcrypt for secure password storage
- **Environment Variables**: Sensitive data stored in environment variables

## API Endpoints

### Authentication
- `POST /signup` - Create new user account
- `POST /login` - User login
- `POST /admin-login` - Admin login
- `GET /logout` - Logout
- `GET /session` - Check session status

### Learning Features
- `POST /api/learning-paths` - Generate learning path
- `GET /api/history/learning-paths` - Get user's learning paths
- `GET /api/learning-paths/:id/progress` - Get progress for a path
- `POST /api/learning-paths/:id/progress` - Update progress

### Study Materials
- `POST /api/study-materials` - Get study materials
- `GET /api/history/study-materials` - Get user's study materials history

### Career Guidance
- `POST /api/career-guidance` - Get career recommendations
- `POST /api/resource-recommendations` - Get resource recommendations

### Quizzes
- `POST /upload-quiz` - Upload document for quiz generation
- `POST /api/quiz-upload` - Upload files for quiz
- `POST /api/quiz-generate` - Generate quiz by topic
- `POST /api/submit-quiz` - Submit quiz answers

### YouTube
- `POST /api/youtube-summarizer` - Summarize YouTube video

### Meetings
- `POST /api/meeting-links` - Create meeting link
- `GET /api/meeting-links` - Get user's meeting links

### Admin
- `GET /api/admin/meeting-links` - Get all meeting links (admin only)
- `DELETE /api/admin/meeting-links/:id` - Delete meeting link (admin only)

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port | No (default: 4000) |
| `MONGODB_URI` | MongoDB connection string | Yes |
| `GROQ_API_KEY` | Groq API key for AI features | Yes |
| `YOUTUBE_API_KEY` | YouTube Data API key | Yes |
| `SESSION_SECRET` | Secret for session encryption | Yes |
| `ADMIN_USERNAME` | Admin username | No (default: admin) |
| `ADMIN_PASSWORD` | Admin password | Yes |
| `NODE_ENV` | Environment (development/production) | No |

## Getting API Keys

### Groq API Key
1. Visit [Groq Console](https://console.groq.com/)
2. Sign up or log in
3. Navigate to API Keys section
4. Create a new API key

### YouTube Data API Key
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable YouTube Data API v3
4. Create credentials (API Key)
5. Copy the API key

## Troubleshooting

### MongoDB Connection Error
- Ensure MongoDB is running: `mongod --version`
- Check the `MONGODB_URI` in your `.env` file
- Verify MongoDB is accessible on the specified port

### API Key Errors
- Verify API keys are correctly set in `.env`
- Check API key quotas and limits
- Ensure no extra spaces in `.env` file

### Port Already in Use
- Change the `PORT` in `.env` to a different value
- Or kill the process using the port

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is for educational purposes.

## Support

For issues or questions, please create an issue in the repository.
