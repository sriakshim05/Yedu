<!-- Learning Path Smart Matching Integration -->
<!-- Add this script to learning-path.html -->

    <script>
// Enhanced learning path generation with roadmap.sh priority
        async function generateLearningPathWithRoadmapPriority() {
    const interest = document.getElementById('learning-goal').value.trim();

        if (!interest) {
            alert('Please enter your learning goal');
        return;
    }

        // Show loading state
        const outputDiv = document.getElementById('learning-path-output');
        outputDiv.innerHTML = '<p>Searching for professional roadmaps...</p>';

        try {
        // Step 1: Check for roadmap.sh match
        const matchResponse = await fetch('/api/roadmaps/smart-match', {
            method: 'POST',
        headers: {'Content-Type': 'application/json' },
        body: JSON.stringify({query: interest })
        });

        const matchData = await matchResponse.json();

        if (matchData.success && matchData.matched) {
            // Found a roadmap match!
            displayRoadmapMatch(matchData.roadmap, interest);
        } else {
            // No match, fall back to AI generation
            generateAIPath(interest);
        }
    } catch (error) {
            console.error('Error:', error);
        outputDiv.innerHTML = '<p style="color: #ff6b6b;">Error generating learning path. Please try again.</p>';
    }
}

        // Display matched roadmap
        function displayRoadmapMatch(roadmap, originalQuery) {
    const outputDiv = document.getElementById('learning-path-output');

        outputDiv.innerHTML = `
        <div style="background: linear-gradient(135deg, rgba(102, 102, 102, 0.2), rgba(136, 136, 136, 0.2)); padding: 2rem; border-radius: 1rem; border: 2px solid rgba(136, 136, 136, 0.5);">
            <div style="text-align: center; margin-bottom: 1.5rem;">
                <h2 style="color: #fff; font-size: 2rem; margin-bottom: 0.5rem;">Professional Roadmap Found</h2>
                <p style="color: rgba(255, 255, 255, 0.7);">A roadmap from roadmap.sh that matches your goal</p>
            </div>

            <div style="background: rgba(255, 255, 255, 0.05); padding: 1.5rem; border-radius: 0.75rem; margin-bottom: 1.5rem;">
                <h3 style="color: #fff; font-size: 1.5rem; margin-bottom: 0.5rem;">${roadmap.title}</h3>
                <p style="color: rgba(255, 255, 255, 0.6); margin-bottom: 1rem;">
                    Type: <span style="color: #888; text-transform: capitalize;">${roadmap.id.includes('-') ? roadmap.id.split('-').join(' ') : roadmap.id}</span>
                </p>
                <p style="color: rgba(255, 255, 255, 0.8);">
                    A community-maintained roadmap covering everything you need to learn ${roadmap.title}.
                </p>
            </div>

            <div style="display: flex; gap: 1rem; margin-bottom: 1rem;">
                <button onclick="selectRoadmap('${roadmap.id}', '${roadmap.title}', '${roadmap.url}', '${roadmap.id.includes('frontend') || roadmap.id.includes('backend') || roadmap.id.includes('full-stack') || roadmap.id.includes('devops') || roadmap.id.includes('android') || roadmap.id.includes('ios') || roadmap.id.includes('data-analyst') || roadmap.id.includes('ai-engineer') || roadmap.id.includes('ai-data-scientist') || roadmap.id.includes('data-engineer') || roadmap.id.includes('machine-learning') || roadmap.id.includes('postgresql-dba') || roadmap.id.includes('blockchain') || roadmap.id.includes('qa') || roadmap.id.includes('software-architect') || roadmap.id.includes('cyber-security') || roadmap.id.includes('ux-design') || roadmap.id.includes('technical-writer') || roadmap.id.includes('game-developer') || roadmap.id.includes('server-side-game-developer') || roadmap.id.includes('mlops') || roadmap.id.includes('product-manager') || roadmap.id.includes('engineering-manager') || roadmap.id.includes('devrel') || roadmap.id.includes('bi-analyst') || roadmap.id.includes('devsecops') ? 'role-based' : 'skill-based'}')"
                    style="flex: 1; padding: 1rem 2rem; background: linear-gradient(135deg, #666, #888); color: #fff; border: none; border-radius: 0.5rem; font-size: 1.1rem; font-weight: bold; cursor: pointer; transition: all 0.3s ease;">
                    Use This Roadmap
                </button>
                <a href="${roadmap.url}" target="_blank"
                    style="flex: 1; padding: 1rem 2rem; background: rgba(255, 255, 255, 0.1); color: #fff; border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 0.5rem; font-size: 1.1rem; font-weight: bold; text-align: center; text-decoration: none; transition: all 0.3s ease; display: flex; align-items: center; justify-content: center;">
                    Preview Roadmap →
                </a>
            </div>

            <button onclick="generateAIPath('${originalQuery.replace(/'/g, "\\'")}', true)" 
                style="width: 100%; padding: 0.75rem; background: rgba(255, 255, 255, 0.05); color: rgba(255, 255, 255, 0.7); border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 0.5rem; cursor: pointer; transition: all 0.3s ease;">
            Or generate a custom AI path instead
        </button>
    </div>
`;
}

// Select roadmap and save to user profile
async function selectRoadmap(roadmapId, roadmapTitle, roadmapUrl, roadmapType) {
    try {
        const response = await fetch('/api/roadmaps/select', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                roadmapId,
                roadmapTitle,
                roadmapUrl,
                roadmapType
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            if (data.alreadySelected) {
                alert('This roadmap is already in your dashboard!');
            } else {
                alert('Roadmap added to your dashboard! You can now track your progress.');
            }
            // Optionally redirect to dashboard
            // window.location.href = '/dashboard.html';
        } else {
            alert('Error selecting roadmap: ' + data.message);
        }
    } catch (error) {
        console.error('Error selecting roadmap:', error);
        alert('Error selecting roadmap');
    }
}

// Generate AI path (fallback or user choice)
async function generateAIPath(interest, isManualChoice = false) {
    const outputDiv = document.getElementById('learning-path-output');
    
    if (!isManualChoice) {
        outputDiv.innerHTML = '<p>No matching roadmap found. Generating custom AI learning path...</p>';
    } else {
        outputDiv.innerHTML = '<p>Generating custom AI learning path...</p>';
    }
    
    // Call your existing AI path generation logic here
    // This should be your existing /api/learning-paths endpoint
    try {
        const skill = document.querySelector('.skill-card.selected')?.dataset.skill || 'beginner';
        const time = document.querySelector('.time-card.selected')?.dataset.time || '5-10';
        
        const response = await fetch('/api/learning-paths', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ interest, skill, time })
        });
        
        const data = await response.json();
        
        if (data.path) {
            displayAIPath(data);
        } else {
            outputDiv.innerHTML = '<p style="color: #ff6b6b;">Error generating AI path. Please try again.</p>';
        }
    } catch (error) {
        console.error('Error generating AI path:', error);
        outputDiv.innerHTML = '<p style="color: #ff6b6b;">Error generating AI path. Please try again.</p>';
    }
}

// Display AI-generated path (your existing display logic)
function displayAIPath(data) {
    // Use your existing displayLearningPath function here
    // This is just a placeholder
    const outputDiv = document.getElementById('learning-path-output');
    outputDiv.innerHTML = `
    < h3 > AI - Generated Learning Path</h3 >
        <div>${JSON.stringify(data.path, null, 2)}</div>
`;
}
</script>

<!-- Instructions for Integration:
1. Replace your existing learning path generation button onclick with: generateLearningPathWithRoadmapPriority()
2. Make sure you have an element with id="learning-path-output" to display results
3. The existing AI path generation logic should remain in place as fallback
-->
