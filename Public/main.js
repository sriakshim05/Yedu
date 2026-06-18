import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"

// DOM elements
let container, skillInputSection, timelineSection, decisionModal, statsPanel, animationControls
let renderer, scene, camera, controls
let particles, pathLine

// Application state
const state = {
  skills: {
    programming: 5,
    design: 5,
    communication: 5,
    leadership: 5,
    technical: 5,
  },
  careerPath: [],
  timelineEvents: [],
  careerStats: {
    salary: 50000,
    satisfaction: 70,
    workLifeBalance: 65,
    growth: 50,
  },
  animationState: {
    running: true,
    speed: 1,
    paused: false,
  },
  simulationYear: 0,
  careerLevel: "entry", // entry, junior, mid, senior, executive
  specializations: [],
}

// Initialize the application
function init() {
  // Create HTML structure
  createHTMLStructure()

  // Initialize Three.js scene
  initThreeJS()

  // Add event listeners
  addEventListeners()

  // Start animation loop
  animate()
}

// Create CSS styles dynamically
function createStyles() {
  const style = document.createElement("style")
  style.textContent = `
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      overflow: hidden;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background-color: #050510;
      color: white;
    }
    
    #container {
      position: relative;
      width: 100vw;
      height: 100vh;
    }
    
    #skillInput {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background-color: rgba(0, 10, 30, 0.8);
      border-radius: 10px;
      padding: 30px;
      width: 80%;
      max-width: 500px;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
      z-index: 10;
    }
    
    #skillInput h1 {
      text-align: center;
      font-size: 24px;
      margin-bottom: 20px;
    }
    
    .skill-slider {
      margin-bottom: 15px;
    }
    
    .skill-slider label {
      display: block;
      margin-bottom: 5px;
    }
    
    .skill-slider input {
      width: 100%;
    }
    
    .skill-value {
      font-weight: bold;
      color: #00bfff;
    }
    
    button {
      display: block;
      width: 100%;
      padding: 12px;
      background-color: #00bfff;
      color: white;
      border: none;
      border-radius: 5px;
      font-size: 16px;
      cursor: pointer;
      transition: background-color 0.3s;
    }
    
    button:hover {
      background-color: #0095cc;
    }
    
    #timeline {
      position: absolute;
      bottom: 20px;
      left: 20px;
      right: 20px;
      background-color: rgba(0, 10, 30, 0.7);
      border-radius: 8px;
      padding: 15px;
      max-height: 200px;
      overflow-y: auto;
      z-index: 5;
      display: none;
    }
    
    #timeline h3 {
      margin-bottom: 10px;
      font-size: 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    
    .timeline-controls {
      display: flex;
      gap: 5px;
    }
    
    .timeline-control-btn {
      padding: 5px 8px;
      font-size: 12px;
      background-color: rgba(0, 191, 255, 0.2);
    }
    
    .timeline-line {
      position: absolute;
      left: 15px;
      top: 40px;
      bottom: 15px;
      width: 2px;
      background-color: #00bfff;
    }
    
    .timeline-event {
      margin-bottom: 15px;
      margin-left: 30px;
      position: relative;
    }
    
    .timeline-dot {
      position: absolute;
      left: -22px;
      top: 5px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background-color: #00bfff;
    }
    
    .timeline-header {
      margin-bottom: 3px;
      display: flex;
      justify-content: space-between;
      color: #00bfff;
    }
    
    .timeline-description {
      margin: 0;
      font-size: 14px;
    }
    
    #decisionModal {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background-color: rgba(0, 10, 30, 0.9);
      border-radius: 10px;
      padding: 25px;
      width: 90%;
      max-width: 450px;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.6);
      z-index: 100;
      display: none;
    }
    
    #decisionModal h2 {
      text-align: center;
      margin-bottom: 10px;
    }
    
    #decisionModal p {
      text-align: center;
      margin-bottom: 15px;
    }
    
    .decision-intro {
      margin-bottom: 15px;
      text-align: center;
    }
    
    .decision-options {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    
    .decision-option {
      padding: 12px 15px;
      background-color: rgba(0, 191, 255, 0.2);
      border: 1px solid #00bfff;
      border-radius: 5px;
      color: white;
      cursor: pointer;
      text-align: left;
      transition: all 0.3s;
    }
    
    .decision-option:hover {
      background-color: rgba(0, 191, 255, 0.4);
    }
    
    .option-title {
      display: block;
      margin-bottom: 5px;
      font-weight: bold;
    }
    
    .option-effect {
      font-size: 14px;
      opacity: 0.8;
    }
    
    #statsPanel {
      position: absolute;
      top: 20px;
      right: 20px;
      background-color: rgba(0, 10, 30, 0.7);
      border-radius: 8px;
      padding: 15px;
      width: 200px;
      z-index: 5;
      display: none;
    }
    
    #statsPanel h3 {
      margin-bottom: 10px;
      font-size: 18px;
      text-align: center;
    }
    
    .stat-item {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    
    .stat-label {
      font-weight: bold;
    }
    
    #animationControls {
      position: absolute;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 10;
      display: none;
    }
    
    .control-btn {
      padding: 8px 12px;
      margin: 0 5px;
      background-color: rgba(0, 191, 255, 0.2);
      border: 1px solid #00bfff;
      border-radius: 5px;
      color: white;
      cursor: pointer;
      transition: all 0.3s;
    }
    
    .control-btn:hover {
      background-color: rgba(0, 191, 255, 0.4);
    }
    
    .control-btn.active {
      background-color: #00bfff;
    }
    
    @media (max-width: 768px) {
      #skillInput {
        width: 90%;
        padding: 20px;
      }
      
      #timeline {
        left: 10px;
        right: 10px;
        bottom: 10px;
      }
      
      #statsPanel {
        top: auto;
        bottom: 10px;
        right: 10px;
        width: 150px;
        padding: 10px;
      }
    }
  `
  document.head.appendChild(style)
}

// Create HTML structure
function createHTMLStructure() {
  // Container
  container = document.createElement("div")
  container.id = "container"
  document.body.appendChild(container)

  // Skill Input Section
  skillInputSection = document.createElement("div")
  skillInputSection.id = "skillInput"
  skillInputSection.innerHTML = `
    <h1>Rate Your Current Skills</h1>
    <div class="skill-sliders">
      <div class="skill-slider">
        <label for="programming">Programming <span id="programmingValue" class="skill-value">5</span></label>
        <input type="range" id="programming" min="1" max="10" value="5">
      </div>
      <div class="skill-slider">
        <label for="design">Design <span id="designValue" class="skill-value">5</span></label>
        <input type="range" id="design" min="1" max="10" value="5">
      </div>
      <div class="skill-slider">
        <label for="communication">Communication <span id="communicationValue" class="skill-value">5</span></label>
        <input type="range" id="communication" min="1" max="10" value="5">
      </div>
      <div class="skill-slider">
        <label for="leadership">Leadership <span id="leadershipValue" class="skill-value">5</span></label>
        <input type="range" id="leadership" min="1" max="10" value="5">
      </div>
      <div class="skill-slider">
        <label for="technical">Technical Expertise <span id="technicalValue" class="skill-value">5</span></label>
        <input type="range" id="technical" min="1" max="10" value="5">
      </div>
    </div>
    <button id="startButton">Start Career Simulation</button>
  `
  container.appendChild(skillInputSection)

  // Timeline Section
  timelineSection = document.createElement("div")
  timelineSection.id = "timeline"
  timelineSection.innerHTML = `
    <h3>
      Career Timeline
      <div class="timeline-controls">
        <button id="fastForwardBtn" class="timeline-control-btn">Fast Forward</button>
        <button id="resetTimelineBtn" class="timeline-control-btn">Reset</button>
      </div>
    </h3>
    <div class="timeline-line"></div>
    <div id="timelineEvents"></div>
  `
  container.appendChild(timelineSection)

  // Decision Modal
  decisionModal = document.createElement("div")
  decisionModal.id = "decisionModal"
  decisionModal.innerHTML = `
    <h2 id="decisionTitle">Decision Point</h2>
    <p class="decision-intro" id="decisionIntro">This decision will impact your career trajectory.</p>
    <div id="decisionOptions" class="decision-options"></div>
  `
  container.appendChild(decisionModal)

  // Stats Panel
  statsPanel = document.createElement("div")
  statsPanel.id = "statsPanel"
  statsPanel.innerHTML = `
    <h3>Career Stats</h3>
    <div class="stat-item">
      <span class="stat-label">Salary:</span>
      <span class="stat-value" id="salaryStat">$50,000</span>
    </div>
    <div class="stat-item">
      <span class="stat-label">Satisfaction:</span>
      <span class="stat-value" id="satisfactionStat">70%</span>
    </div>
    <div class="stat-item">
      <span class="stat-label">Work/Life:</span>
      <span class="stat-value" id="workLifeStat">65%</span>
    </div>
    <div class="stat-item">
      <span class="stat-label">Growth:</span>
      <span class="stat-value" id="growthStat">50%</span>
    </div>
    <div class="stat-item">
      <span class="stat-label">Level:</span>
      <span class="stat-value" id="levelStat">Entry</span>
    </div>
  `
  container.appendChild(statsPanel)

  // Animation Controls
  animationControls = document.createElement("div")
  animationControls.id = "animationControls"
  animationControls.innerHTML = `
    <button id="pauseBtn" class="control-btn">Pause</button>
    <button id="resumeBtn" class="control-btn">Resume</button>
    <button id="stopBtn" class="control-btn">Stop</button>
  `
  container.appendChild(animationControls)
}

// Initialize Three.js scene
function initThreeJS() {
  // Scene
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x050510)

  // Camera
  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000)
  camera.position.z = 5
  camera.position.y = 2

  // Renderer
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(window.devicePixelRatio)
  container.appendChild(renderer.domElement)

  // Controls
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.rotateSpeed = 0.5
  controls.minDistance = 3
  controls.maxDistance = 20

  // Lighting
  const ambientLight = new THREE.AmbientLight(0x444444, 1.5)
  scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 2)
  directionalLight.position.set(1, 1, 1)
  scene.add(directionalLight)

  // Add a subtle blue point light for atmosphere
  const pointLight = new THREE.PointLight(0x0077ff, 1, 10)
  pointLight.position.set(0, 0, 0)
  scene.add(pointLight)

  // Background particles
  createBackgroundParticles()

  // Create empty path line for career path
  createPathLine()

  // Add a grid for reference
  const gridHelper = new THREE.GridHelper(20, 20, 0x0044ff, 0x001133)
  gridHelper.position.y = -2
  scene.add(gridHelper)

  // Handle window resize
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })
}

// Create background particles
function createBackgroundParticles() {
  const particleGeometry = new THREE.BufferGeometry()
  const particleCount = 2000

  const positions = new Float32Array(particleCount * 3)
  const colors = new Float32Array(particleCount * 3)
  const sizes = new Float32Array(particleCount)

  for (let i = 0; i < particleCount * 3; i += 3) {
    // Position particles in a sphere
    const radius = 15 + Math.random() * 10
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)

    positions[i] = radius * Math.sin(phi) * Math.cos(theta)
    positions[i + 1] = radius * Math.sin(phi) * Math.sin(theta)
    positions[i + 2] = radius * Math.cos(phi)

    // Give them slightly different colors
    colors[i] = 0.5 + Math.random() * 0.5 // R
    colors[i + 1] = 0.7 + Math.random() * 0.3 // G
    colors[i + 2] = 0.9 + Math.random() * 0.1 // B - more blue

    // Different sizes
    sizes[i / 3] = Math.random() * 0.1 + 0.02
  }

  particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  particleGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))
  particleGeometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1))

  const particleMaterial = new THREE.PointsMaterial({
    size: 0.1,
    vertexColors: true,
    transparent: true,
    opacity: 0.7,
    sizeAttenuation: true,
  })

  particles = new THREE.Points(particleGeometry, particleMaterial)
  scene.add(particles)
}

// Create path line for career visualization
function createPathLine() {
  const pathGeometry = new THREE.BufferGeometry()
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x00ffff,
    linewidth: 3,
  })
  pathLine = new THREE.Line(pathGeometry, lineMaterial)
  scene.add(pathLine)
}

// Add event listeners
function addEventListeners() {
  // Skill sliders
  document.querySelectorAll('#skillInput input[type="range"]').forEach((slider) => {
    slider.addEventListener("input", (e) => {
      const skillId = e.target.id
      const value = Number.parseInt(e.target.value)
      state.skills[skillId] = value
      document.getElementById(`${skillId}Value`).textContent = value
    })
  })

  // Start button
  document.getElementById("startButton").addEventListener("click", startSimulation)

  // Fast forward button
  document.getElementById("fastForwardBtn").addEventListener("click", () => {
    fastForwardSimulation()
  })

  // Reset timeline button
  document.getElementById("resetTimelineBtn").addEventListener("click", () => {
    resetSimulation()
  })

  // Animation control buttons
  document.getElementById("pauseBtn").addEventListener("click", () => {
    state.animationState.paused = true
    updateAnimationControlsUI()
  })

  document.getElementById("resumeBtn").addEventListener("click", () => {
    state.animationState.paused = false
    updateAnimationControlsUI()
  })

  document.getElementById("stopBtn").addEventListener("click", () => {
    state.animationState.running = false
    updateAnimationControlsUI()
  })
}

// Update animation controls UI
function updateAnimationControlsUI() {
  const pauseBtn = document.getElementById("pauseBtn")
  const resumeBtn = document.getElementById("resumeBtn")

  if (state.animationState.paused) {
    pauseBtn.classList.add("active")
    resumeBtn.classList.remove("active")
  } else {
    pauseBtn.classList.remove("active")
    resumeBtn.classList.add("active")
  }
}

// Animation loop
function animate() {
  requestAnimationFrame(animate)

  // Update controls
  controls.update()

  // Only animate if not paused and animation is running
  if (!state.animationState.paused && state.animationState.running) {
    // Animate particles
    if (particles) {
      const positions = particles.geometry.attributes.position.array
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] += Math.sin(Date.now() * 0.0001 + i) * 0.001 * state.animationState.speed
        positions[i + 1] += Math.cos(Date.now() * 0.0001 + i) * 0.001 * state.animationState.speed
      }
      particles.geometry.attributes.position.needsUpdate = true
    }
  }

  renderer.render(scene, camera)
}

// Start career simulation
function startSimulation() {
  // Hide skill input
  skillInputSection.style.display = "none"

  // Generate career path
  generateCareerPath()

  // Show timeline, stats panel, and animation controls
  setTimeout(() => {
    timelineSection.style.display = "block"
    statsPanel.style.display = "block"
    animationControls.style.display = "block"
    updateStatsUI()
  }, 1000)

  // Show first decision point after delay
  setTimeout(() => {
    showDecisionPoint({
      title: "Early Career Choice",
      intro:
        "Your first major career decision will set the foundation for your future. Choose wisely based on your skills and interests.",
      options: [
        {
          id: "startup",
          text: "Join a startup",
          effect: "High risk, high growth potential, intense learning curve",
        },
        {
          id: "corporate",
          text: "Join a corporation",
          effect: "Stability, structured advancement, better work-life balance",
        },
        {
          id: "freelance",
          text: "Go freelance",
          effect: "Flexibility, variable income, diverse projects",
        },
      ],
    })
  }, 5000)
}

// Generate career path based on skills
function generateCareerPath() {
  // Start with entry point
  const newPath = [{ x: 0, y: 0, z: 0, stage: "start" }]

  // Determine initial position based on skills
  const initialTilt = (state.skills.programming - state.skills.design) / 10
  const initialHeight = (state.skills.leadership - state.skills.technical) / 10

  newPath.push({
    x: initialTilt,
    y: initialHeight,
    z: -2,
    stage: "entry",
  })

  // Add one more point projecting the trajectory
  newPath.push({
    x: initialTilt * 1.5,
    y: initialHeight * 1.5,
    z: -4,
    stage: "projection",
  })

  state.careerPath = newPath

  // Update 3D visualization
  updateCareerPathVisualization()

  // Create initial timeline events
  const startYear = new Date().getFullYear()
  state.simulationYear = startYear

  const newEvents = [
    {
      title: "Career Start",
      year: startYear,
      description: "Beginning your professional journey with your current skill set.",
    },
  ]

  // Determine ideal first role based on skills
  let firstRole
  if (state.skills.programming > 7) {
    firstRole = "Software Developer"
    state.specializations.push("Programming")
  } else if (state.skills.design > 7) {
    firstRole = "UX/UI Designer"
    state.specializations.push("Design")
  } else if (state.skills.communication > 7) {
    firstRole = "Project Coordinator"
    state.specializations.push("Communication")
  } else if (state.skills.leadership > 7) {
    firstRole = "Team Lead"
    state.specializations.push("Leadership")
  } else if (state.skills.technical > 7) {
    firstRole = "Technical Specialist"
    state.specializations.push("Technical")
  } else {
    firstRole = "Junior Specialist"
  }

  newEvents.push({
    title: `First Position: ${firstRole}`,
    year: startYear + 1,
    description: `Your skills made you a great fit for this role.`,
  })

  state.timelineEvents = newEvents

  // Update timeline UI
  updateTimelineUI()

  // Update career stats based on first role
  updateCareerStats(firstRole)
}

// Update the career path visualization in 3D
function updateCareerPathVisualization() {
  if (!pathLine) return

  // Create curve points from career path
  const points = state.careerPath.map((step) => {
    return new THREE.Vector3(step.x || 0, step.y || 0, step.z || 0)
  })

  // Add career nodes at each point
  addCareerNodes(points)

  // Update path line
  const curve = new THREE.CatmullRomCurve3(points)
  const positions = new Float32Array(100 * 3)
  const curvePoints = curve.getPoints(99)

  for (let i = 0; i < 100; i++) {
    const point = curvePoints[i]
    positions[i * 3] = point.x
    positions[i * 3 + 1] = point.y
    positions[i * 3 + 2] = point.z
  }

  pathLine.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  pathLine.geometry.attributes.position.needsUpdate = true
}

// Add 3D nodes at career path points
function addCareerNodes(points) {
  // Remove any existing nodes
  scene.children.forEach((child) => {
    if (child.userData && child.userData.isCareerNode) {
      scene.remove(child)
    }
  })

  // Create new nodes
  points.forEach((point, index) => {
    const geometry = new THREE.SphereGeometry(0.15, 16, 16)
    const material = new THREE.MeshPhongMaterial({
      color: getNodeColor(index),
      emissive: getNodeColor(index),
      emissiveIntensity: 0.3,
    })

    const sphere = new THREE.Mesh(geometry, material)
    sphere.position.copy(point)
    sphere.userData = { isCareerNode: true, index }
    scene.add(sphere)

    // Add a pulsing effect to the latest node
    if (index === points.length - 1) {
      addPulsingEffect(sphere)
    }
  })
}

// Get color for career node based on index
function getNodeColor(index) {
  if (index === 0) return 0x00ff00 // Start node (green)
  if (index === state.careerPath.length - 1) return 0xff00ff // Latest node (magenta)
  return 0x00ffff // Regular nodes (cyan)
}

// Add pulsing effect to a node
function addPulsingEffect(node) {
  const pulseGeometry = new THREE.SphereGeometry(0.3, 16, 16)
  const pulseMaterial = new THREE.MeshBasicMaterial({
    color: 0xff00ff,
    transparent: true,
    opacity: 0.5,
  })

  const pulse = new THREE.Mesh(pulseGeometry, pulseMaterial)
  pulse.position.copy(node.position)
  pulse.userData = { isPulse: true, baseSize: 0.3 }
  scene.add(pulse)

  // Animate the pulse
  animatePulse(pulse)
}

// Animate pulse effect
function animatePulse(pulse) {
  if (!state.animationState.running || state.animationState.paused) {
    requestAnimationFrame(() => animatePulse(pulse))
    return
  }

  const scale = 1 + 0.5 * Math.sin(Date.now() * 0.003)
  pulse.scale.set(scale, scale, scale)
  pulse.material.opacity = 0.5 - 0.3 * Math.sin(Date.now() * 0.003)

  requestAnimationFrame(() => animatePulse(pulse))
}

// Update timeline UI with events
function updateTimelineUI() {
  const eventsContainer = document.getElementById("timelineEvents")
  eventsContainer.innerHTML = ""

  state.timelineEvents.forEach((event) => {
    const eventElement = document.createElement("div")
    eventElement.className = "timeline-event"
    eventElement.innerHTML = `
      <div class="timeline-dot"></div>
      <div class="timeline-header">
        <strong>${event.title}</strong>
        <span>${event.year}</span>
      </div>
      <p class="timeline-description">${event.description}</p>
    `

    eventsContainer.appendChild(eventElement)
  })
}

// Update career stats UI
function updateStatsUI() {
  document.getElementById("salaryStat").textContent = `$${state.careerStats.salary.toLocaleString()}`
  document.getElementById("satisfactionStat").textContent = `${state.careerStats.satisfaction}%`
  document.getElementById("workLifeStat").textContent = `${state.careerStats.workLifeBalance}%`
  document.getElementById("growthStat").textContent = `${state.careerStats.growth}%`
  document.getElementById("levelStat").textContent = capitalizeFirstLetter(state.careerLevel)
}

// Update career stats based on career choices
function updateCareerStats(choice) {
  switch (choice) {
    case "Software Developer":
      state.careerStats.salary = 65000
      state.careerStats.satisfaction = 75
      state.careerStats.workLifeBalance = 60
      state.careerStats.growth = 80
      break
    case "UX/UI Designer":
      state.careerStats.salary = 60000
      state.careerStats.satisfaction = 80
      state.careerStats.workLifeBalance = 70
      state.careerStats.growth = 75
      break
    case "Project Coordinator":
      state.careerStats.salary = 55000
      state.careerStats.satisfaction = 70
      state.careerStats.workLifeBalance = 75
      state.careerStats.growth = 65
      break
    case "Team Lead":
      state.careerStats.salary = 70000
      state.careerStats.satisfaction = 75
      state.careerStats.workLifeBalance = 55
      state.careerStats.growth = 70
      break
    case "Technical Specialist":
      state.careerStats.salary = 68000
      state.careerStats.satisfaction = 72
      state.careerStats.workLifeBalance = 65
      state.careerStats.growth = 75
      break
    case "startup":
      state.careerStats.salary *= 0.9 // Slightly lower initial salary
      state.careerStats.satisfaction += 10
      state.careerStats.workLifeBalance -= 15
      state.careerStats.growth += 20
      break
    case "corporate":
      state.careerStats.salary *= 1.1 // Higher initial salary
      state.careerStats.satisfaction -= 5
      state.careerStats.workLifeBalance += 10
      state.careerStats.growth -= 5
      break
    case "freelance":
      state.careerStats.salary *= 0.8 // Lower initial salary
      state.careerStats.satisfaction += 15
      state.careerStats.workLifeBalance += 20
      state.careerStats.growth += 5
      break
    case "specialize":
      state.careerStats.salary *= 1.3
      state.careerStats.satisfaction += 5
      state.careerStats.growth += 10
      break
    case "broaden":
      state.careerStats.salary *= 1.1
      state.careerStats.satisfaction += 10
      state.careerStats.growth += 5
      break
    case "leadership":
      state.careerStats.salary *= 1.4
      state.careerStats.workLifeBalance -= 10
      state.careerStats.growth += 15
      break
  }

  // Ensure stats stay within bounds
  Object.keys(state.careerStats).forEach((stat) => {
    if (stat === "salary") return
    state.careerStats[stat] = Math.max(0, Math.min(100, state.careerStats[stat]))
  })

  updateStatsUI()
}

// Show decision point modal
function showDecisionPoint(decision) {
  const modalTitle = document.getElementById("decisionTitle")
  const modalIntro = document.getElementById("decisionIntro")
  const optionsContainer = document.getElementById("decisionOptions")

  modalTitle.textContent = decision.title
  modalIntro.textContent = decision.intro || "This decision will impact your career trajectory."
  optionsContainer.innerHTML = ""

  decision.options.forEach((option) => {
    const optionButton = document.createElement("button")
    optionButton.className = "decision-option"
    optionButton.innerHTML = `
      <span class="option-title">${option.text}</span>
      <span class="option-effect">${option.effect}</span>
    `

    optionButton.addEventListener("click", () => {
      makeDecision(option.id)
      decisionModal.style.display = "none"
    })

    optionsContainer.appendChild(optionButton)
  })

  decisionModal.style.display = "block"
}

// Handle a career decision
function makeDecision(choiceId) {
  // Update the career path based on the decision
  const newPath = [...state.careerPath]
  const lastPoint = newPath[newPath.length - 1]
  let x = lastPoint.x
  let y = lastPoint.y
  let z = lastPoint.z

  // Modify path based on choice
  switch (choiceId) {
    case "startup":
      x += 0.5 // More risk, more technical
      y -= 0.3 // Less management initially
      z -= 2 // Move forward in time
      break
    case "corporate":
      x -= 0.3 // More structured, less technical innovation
      y += 0.2 // More management hierarchy
      z -= 2 // Move forward in time
      break
    case "freelance":
      x += 0.3 // More varied technical work
      y -= 0.5 // Less organizational structure
      z -= 2 // Move forward in time
      break
    case "specialize":
      x += 0.7 // More specialized technical path
      y -= 0.1 // Slightly less management focus
      z -= 2 // Move forward in time
      break
    case "broaden":
      x += 0.2 // Slightly more technical breadth
      y += 0.2 // Slightly more management breadth
      z -= 2 // Move forward in time
      break
    case "leadership":
      x -= 0.3 // Less hands-on technical work
      y += 0.8 // Much more leadership focus
      z -= 2 // Move forward in time
      break
    default:
      z -= 2 // Just move forward in time
      break
  }

  // Add new points to the path
  newPath.push({ x, y, z, stage: "decision" })

  // Project forward
  newPath.push({
    x: x + (x - lastPoint.x) * 0.5,
    y: y + (y - lastPoint.y) * 0.5,
    z: z - 2,
    stage: "projection",
  })

  state.careerPath = newPath

  // Update the visualization
  updateCareerPathVisualization()

  // Update career stats
  updateCareerStats(choiceId)

  // Add event to timeline
  const currentYear = state.simulationYear
  state.simulationYear += 2 // Advance time

  let newEvent

  switch (choiceId) {
    case "startup":
      newEvent = {
        title: "Joined a Startup",
        year: currentYear + 2,
        description: "You took a risk with a high-growth startup. Fast-paced environment with steep learning curve.",
      }
      state.careerLevel = "junior"
      break
    case "corporate":
      newEvent = {
        title: "Joined a Corporation",
        year: currentYear + 2,
        description: "You chose stability with an established company. Well-defined roles and clear advancement paths.",
      }
      state.careerLevel = "junior"
      break
    case "freelance":
      newEvent = {
        title: "Started Freelancing",
        year: currentYear + 2,
        description: "You became your own boss. Flexible schedule with varied projects and clients.",
      }
      state.careerLevel = "junior"
      break
    case "specialize":
      newEvent = {
        title: "Specialized in " + (state.specializations[0] || "Technology"),
        year: currentYear + 2,
        description: "You focused on becoming an expert in your field, gaining deep technical knowledge.",
      }
      state.careerLevel = "senior"
      break
    case "broaden":
      newEvent = {
        title: "Broadened Skill Set",
        year: currentYear + 2,
        description: "You expanded your knowledge across multiple domains, becoming more versatile.",
      }
      state.careerLevel = "senior"
      break
    case "leadership":
      newEvent = {
        title: "Moved into Leadership",
        year: currentYear + 2,
        description: "You shifted focus to managing teams and projects, developing your leadership abilities.",
      }
      state.careerLevel = "executive"
      break
    default:
      break
  }

  if (newEvent) {
    state.timelineEvents.push(newEvent)
    updateTimelineUI()
  }

  updateStatsUI()

  // Schedule next decision point if not at executive level
  if (state.careerLevel !== "executive") {
    setTimeout(() => {
      if (state.careerLevel === "junior") {
        showMidCareerDecision()
      } else if (state.careerLevel === "mid") {
        showSeniorCareerDecision()
      } else if (state.careerLevel === "senior") {
        showExecutiveCareerDecision()
      }
    }, 8000)
  } else {
    // Career simulation complete
    setTimeout(() => {
      showCareerSummary()
    }, 5000)
  }
}

// Show mid-career decision
function showMidCareerDecision() {
  state.careerLevel = "mid"
  updateStatsUI()

  const options = [
    {
      id: "specialize",
      text: "Specialize deeply",
      effect: "Become a top expert in a narrow field",
    },
    {
      id: "broaden",
      text: "Broaden your skills",
      effect: "More versatile but less specialized",
    },
    {
      id: "leadership",
      text: "Focus on leadership",
      effect: "Move toward management roles",
    },
  ]

  showDecisionPoint({
    title: "Mid-Career Direction",
    intro: "You've established yourself in your career. Now it's time to decide how to grow further.",
    options: options,
  })

  // Stop the animation at mid-career as requested
  state.animationState.paused = true
  updateAnimationControlsUI()
}

// Show senior career decision
function showSeniorCareerDecision() {
  const options = [
    {
      id: "executive",
      text: "Pursue executive role",
      effect: "Higher salary, more responsibility, less technical work",
    },
    {
      id: "expert",
      text: "Become a thought leader",
      effect: "Recognition in your field, speaking opportunities",
    },
    {
      id: "entrepreneur",
      text: "Start your own business",
      effect: "High risk, high reward, complete autonomy",
    },
  ]

  showDecisionPoint({
    title: "Senior Career Move",
    intro: "With your experience, you have several prestigious paths available.",
    options: options,
  })
}

// Show executive career decision
function showExecutiveCareerDecision() {
  const options = [
    {
      id: "cxo",
      text: "C-Suite Position",
      effect: "Top-level leadership, strategic decision making",
    },
    {
      id: "board",
      text: "Board Membership",
      effect: "Advisory roles, influence across multiple organizations",
    },
    {
      id: "mentor",
      text: "Mentorship & Teaching",
      effect: "Giving back to the community, developing future leaders",
    },
  ]

  showDecisionPoint({
    title: "Executive Path",
    intro: "You've reached the top of your field. How will you use your influence?",
    options: options,
  })
}

// Show career summary
function showCareerSummary() {
  decisionModal.style.display = "block"
  document.getElementById("decisionTitle").textContent = "Career Summary"
  document.getElementById("decisionIntro").textContent = "Congratulations on a successful career journey!"

  const optionsContainer = document.getElementById("decisionOptions")
  optionsContainer.innerHTML = ""

  const summaryDiv = document.createElement("div")
  summaryDiv.className = "career-summary"
  summaryDiv.innerHTML = `
    <p>You've reached the pinnacle of your career as a ${state.careerLevel} level professional.</p>
    <p>Final salary: $${state.careerStats.salary.toLocaleString()}</p>
    <p>Career satisfaction: ${state.careerStats.satisfaction}%</p>
    <p>Work/life balance: ${state.careerStats.workLifeBalance}%</p>
    <p>Growth achieved: ${state.careerStats.growth}%</p>
    <p>Years in career: ${state.timelineEvents.length}</p>
    <button id="restartBtn" class="decision-option">Restart Simulation</button>
  `

  optionsContainer.appendChild(summaryDiv)

  document.getElementById("restartBtn").addEventListener("click", () => {
    location.reload()
  })
}

// Fast forward simulation
function fastForwardSimulation() {
  // Advance to mid-career if at entry level
  if (state.careerLevel === "entry" || state.careerLevel === "junior") {
    makeDecision("startup") // Default choice to advance
  }
  // Advance to senior if at mid-career
  else if (state.careerLevel === "mid") {
    makeDecision("specialize") // Default choice to advance
  }
  // Advance to executive if at senior
  else if (state.careerLevel === "senior") {
    makeDecision("leadership") // Default choice to advance
  }
}

// Reset simulation
function resetSimulation() {
  // Confirm reset
  if (confirm("Reset the career simulation? This will start over from the beginning.")) {
    location.reload()
  }
}

// Helper function to capitalize first letter
function capitalizeFirstLetter(string) {
  return string.charAt(0).toUpperCase() + string.slice(1)
}

// Initialize the application
document.addEventListener("DOMContentLoaded", init)

