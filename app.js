// Configuration - Update these values for your server
const API_BASE_URL = 'http://localhost:3000/api'; // Your backend API URL

// Utility Functions
function formatDate(dateString) {
  return new Date(dateString).toLocaleString();
}

// ==========================================
// TRACK ALL VALUES
// ==========================================
let currentLatestReading = null;
let currentRecentReadings = [];
let displayState = {
  isUpdating: false,
  isPaused: false
};

// Track intervals
let latestInterval, recentInterval;

// ==========================================
// CLEAR ALL DASHBOARD VALUES
// ==========================================
function clearAllDashboardValues() {
  // Clear presence
  const presenceEl = document.getElementById('presence-status');
  if (presenceEl) {
    presenceEl.textContent = '--';
    presenceEl.style.color = 'var(--muted-foreground)';
  }

  // Clear snore status
  const snoreEl = document.getElementById('snore-status');
  if (snoreEl) {
    snoreEl.textContent = '--';
    snoreEl.style.color = 'var(--muted-foreground)';
  }

  // Clear position
  const positionEl = document.getElementById('position-status');
  if (positionEl) {
    positionEl.textContent = '--';
  }

  // Clear snore level
  const levelEl = document.getElementById('snore-level');
  if (levelEl) {
    levelEl.textContent = '--';
    levelEl.style.color = 'var(--muted-foreground)';
  }

  // Clear FSR readings
  ['left', 'middle', 'right'].forEach(pos => {
    const bar = document.getElementById(`fsr-${pos}-bar`);
    const val = document.getElementById(`fsr-${pos}`);
    if (bar) bar.style.width = '0%';
    if (val) val.textContent = '--';
  });

  // Clear motor status
  const motorEl = document.getElementById('motor-status');
  if (motorEl) {
    motorEl.textContent = '--';
    motorEl.className = 'status-indicator off';
  }

  // Clear melody status
  const melodyEl = document.getElementById('melody-status');
  if (melodyEl) {
    melodyEl.textContent = '--';
    melodyEl.className = 'status-indicator idle';
  }

  // Clear timestamps list
  const recentEl = document.getElementById('timestamps-list');
  if (recentEl) {
    recentEl.innerHTML = '<p class="no-data">--</p>';
  }

  // Clear vibration history
  const vibrationContainers = document.querySelectorAll('.data-card');
  if (vibrationContainers[0]) {
    const vibrationContainer = vibrationContainers[0].querySelector('div[style*="overflow-y"]');
    if (vibrationContainer) {
      vibrationContainer.innerHTML = '<p class="text-sm text-muted-foreground text-center py-4">--</p>';
    }
  }

  // Clear snore history
  if (vibrationContainers[1]) {
    const snoreContainer = vibrationContainers[1].querySelector('div[style*="overflow-y"]');
    if (snoreContainer) {
      snoreContainer.innerHTML = '<p class="text-sm text-muted-foreground text-center py-4">--</p>';
    }
  }
}

// ==========================================
// LOAD FUNCTIONS WITH PAUSE CHECK
// ==========================================
async function loadLatestReading() {
  if (displayState.isPaused) return; // Block updates while paused
  
  displayState.isUpdating = true;
  try {
    const response = await fetch(`${API_BASE_URL}/readings/latest`);
    if (!response.ok) throw new Error('Failed to fetch');

    const data = await response.json();
    currentLatestReading = data;
    updateDashboard(data);
    updateEventHistory(data);

  } catch (error) {
    console.error('Error loading latest reading:', error);
    if (!displayState.isPaused) {
      const mock = getMockReading();
      currentLatestReading = mock;
      updateDashboard(mock);
      updateEventHistory(mock);
    }
  } finally {
    displayState.isUpdating = false;
  }
}

async function loadRecentReadings() {
  if (displayState.isPaused) return; // Block updates while paused
  
  displayState.isUpdating = true;
  try {
    const response = await fetch(`${API_BASE_URL}/readings/recent?limit=10`);
    if (!response.ok) throw new Error('Failed to fetch');

    const data = await response.json();
    currentRecentReadings = data;
    updateTimestampsList(data);
    data.forEach(d => updateEventHistory(d));

  } catch (error) {
    console.error('Error loading recent readings:', error);
    if (!displayState.isPaused) {
      const mocks = getMockReadings();
      currentRecentReadings = mocks;
      updateTimestampsList(mocks);
      mocks.forEach(d => updateEventHistory(d));
    }
  } finally {
    displayState.isUpdating = false;
  }
}

// ==========================================
// UPDATE DASHBOARD FUNCTIONS
// ==========================================
function updateDashboard(data) {
  if (!data) return;
  
  const presenceEl = document.getElementById('presence-status');
  if (presenceEl) {
    presenceEl.textContent = data.presence ? 'Detected' : 'Not Detected';
    presenceEl.style.color = data.presence ? 'var(--success)' : 'var(--muted-foreground)';
  }
  
  const snoreEl = document.getElementById('snore-status');
  if (snoreEl) {
    snoreEl.textContent = data.snore_detected ? 'Yes' : 'No';
    snoreEl.style.color = data.snore_detected ? 'var(--warning)' : 'var(--success)';
  }
  
  const positionEl = document.getElementById('position-status');
  if (positionEl) {
    positionEl.textContent = data.sleep_position || '--';
  }
  
  const levelEl = document.getElementById('snore-level');
  if (levelEl) {
    levelEl.textContent = data.snore_level || '--';
    const colors = { LOW: 'var(--success)', MEDIUM: 'var(--warning)', HIGH: 'var(--destructive)' };
    levelEl.style.color = colors[data.snore_level] || 'var(--foreground)';
  }
  
  updateFSR('left', data.fsr_left || 0);
  updateFSR('middle', data.fsr_middle || 0);
  updateFSR('right', data.fsr_right || 0);
  
  const motorEl = document.getElementById('motor-status');
  if (motorEl) {
    motorEl.textContent = data.motor_status || 'OFF';
    motorEl.className = 'status-indicator ' + (data.motor_status === 'ON' ? 'on' : 'off');
  }
  
  const melodyEl = document.getElementById('melody-status');
  if (melodyEl) {
    melodyEl.textContent = data.melody_status || 'IDLE';
    melodyEl.className = 'status-indicator ' + (data.melody_status === 'PLAYING' ? 'playing' : 'idle');
  }
}

function updateFSR(position, value) {
  const maxValue = 4095;
  const percentage = Math.min((value / maxValue) * 100, 100);
  
  const barEl = document.getElementById(`fsr-${position}-bar`);
  const valueEl = document.getElementById(`fsr-${position}`);
  
  if (barEl) barEl.style.width = `${percentage}%`;
  if (valueEl) valueEl.textContent = value;
}

function updateTimestampsList(readings) {
  const listEl = document.getElementById('timestamps-list');
  if (!listEl) return;
  if (!readings || readings.length === 0) {
    listEl.innerHTML = '<p class="no-data">No recent readings</p>';
    return;
  }
  listEl.innerHTML = readings.map(reading => `
    <div class="timestamp-item">
      <span>${formatDate(reading.created_at)}</span>
      <span>${reading.snore_detected ? '😴 Snoring' : '✓ Normal'}</span>
    </div>
  `).join('');
}

// ==========================================
// EVENT HISTORY
// ==========================================
const eventHistory = {
  vibration: [],
  snore: []
};

function updateEventHistory(data) {
  const now = new Date().toISOString();

  if (data.vibration_time) {
    eventHistory.vibration.unshift(formatDate(data.vibration_time));
    if (eventHistory.vibration.length > 20) eventHistory.vibration.pop();
  }

  if (data.snore_detected) {
    eventHistory.snore.unshift(now);
    if (eventHistory.snore.length > 20) eventHistory.snore.pop();
  }

  updateVibrationUI();
  updateSnoreUI();
}

function updateVibrationUI() {
  const vibrationContainers = document.querySelectorAll('.data-card');
  if (!vibrationContainers[0]) return;
  
  const vibrationContainer = vibrationContainers[0].querySelector('div[style*="overflow-y"]');
  if (!vibrationContainer) return;

  if (eventHistory.vibration.length === 0) {
    vibrationContainer.innerHTML = `<p class="text-sm text-muted-foreground text-center py-4">No events recorded</p>`;
  } else {
    vibrationContainer.innerHTML = eventHistory.vibration
      .map(time => `<p class="text-sm text-muted-foreground text-center py-1">${time}</p>`)
      .join('');
  }
}

function updateSnoreUI() {
  const vibrationContainers = document.querySelectorAll('.data-card');
  if (!vibrationContainers[1]) return;
  
  const snoreContainer = vibrationContainers[1].querySelector('div[style*="overflow-y"]');
  if (!snoreContainer) return;

  if (eventHistory.snore.length === 0) {
    snoreContainer.innerHTML = `<p class="text-sm text-muted-foreground text-center py-4">No events recorded</p>`;
  } else {
    snoreContainer.innerHTML = eventHistory.snore
      .map(time => `<p class="text-sm text-muted-foreground text-center py-1">${formatDate(time)}</p>`)
      .join('');
  }
}

// ==========================================
// MOCK DATA
// ==========================================
function getMockReading() {
  return {
    presence: Math.random() > 0.3,
    snore_detected: Math.random() > 0.7,
    fsr_left: Math.floor(Math.random() * 2000),
    fsr_middle: Math.floor(Math.random() * 3000),
    fsr_right: Math.floor(Math.random() * 2000),
    motor_status: Math.random() > 0.8 ? 'ON' : 'OFF',
    melody_status: Math.random() > 0.9 ? 'PLAYING' : 'IDLE',
    snore_level: ['LOW', 'MEDIUM', 'HIGH'][Math.floor(Math.random() * 3)],
    sleep_position: ['Left', 'Middle', 'Right'][Math.floor(Math.random() * 3)],
    created_at: new Date().toISOString()
  };
}

function getMockReadings() {
  const readings = [];
  for (let i = 0; i < 10; i++) {
    readings.push({
      ...getMockReading(),
      created_at: new Date(Date.now() - i * 300000).toISOString()
    });
  }
  return readings;
}

// ==========================================
// AUTH FUNCTIONS
// ==========================================
function requireAuth() {
  const user = localStorage.getItem('smartpillow_user');
  if (!user) {
    window.location.href = 'login.html';
  }
}

function logout() {
  localStorage.removeItem('smartpillow_user');
  localStorage.removeItem('smartpillow_token');
  window.location.href = 'login.html';
}

function loadUserInfo() {
  const user = localStorage.getItem('smartpillow_user');
  if (!user) return;

  try {
    const parsedUser = JSON.parse(user);
    const nameEl = document.getElementById('user-name');
    if (nameEl) {
      nameEl.textContent = `${parsedUser.first_name} ${parsedUser.last_name}`;
    }
  } catch (e) {
    console.warn('Invalid user data');
  }
}

// ==========================================
// ESP32 DATA HANDLER
// ==========================================
async function handleESP32Data(requestBody) {
  const { fsrLeft, fsrMiddle, fsrRight } = requestBody;
  
  let sleepPosition = 'Unknown';
  if (fsrMiddle > fsrLeft && fsrMiddle > fsrRight) {
    sleepPosition = 'Middle';
  } else if (fsrLeft > fsrRight) {
    sleepPosition = 'Left';
  } else if (fsrRight > fsrLeft) {
    sleepPosition = 'Right';
  }
  
  return {
    presence: requestBody.presence ?? false,
    snore_detected: requestBody.snoreDetected ?? false,
    fsr_left: fsrLeft ?? 0,
    fsr_middle: fsrMiddle ?? 0,
    fsr_right: fsrRight ?? 0,
    motor_status: requestBody.motorStatus ?? 'OFF',
    melody_status: requestBody.melodyStatus ?? 'IDLE',
    snore_level: requestBody.snoreLevel ?? 'LOW',
    sleep_position: sleepPosition,
    vibration_time: requestBody.vibrationTime ?? null
  };
}

// ==========================================
// POLLING & PAUSE/RESUME
// ==========================================
document.addEventListener('DOMContentLoaded', function () {
  // Auth setup
  requireAuth();
  loadUserInfo();

  // Initial load
  loadLatestReading();
  loadRecentReadings();

  // Start polling function
  function startPolling() {
    latestInterval = setInterval(() => {
      loadLatestReading();
    }, 5000);

    recentInterval = setInterval(() => {
      loadRecentReadings();
    }, 5000);
  }

  // Stop polling function
  function stopPolling() {
    clearInterval(latestInterval);
    clearInterval(recentInterval);
  }

  // Start polling initially
  startPolling();

  // Pause/Resume button
  const pauseBtn = document.getElementById('pause-btn');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      displayState.isPaused = !displayState.isPaused;
      
      if (displayState.isPaused) {
        // PAUSE: Stop intervals and clear display
        pauseBtn.textContent = '▶️ Resume Updates';
        stopPolling();
        clearAllDashboardValues(); // Show -- on all values
        console.log('✋ Paused - showing --');
      } else {
        // RESUME: Start intervals and load fresh data
        pauseBtn.textContent = '⏸️ Pause Updates';
        startPolling();
        loadLatestReading(); // Fetch and display fresh data
        loadRecentReadings();
        console.log('▶️ Resumed - fetching updates');
      }
    });
  }
});