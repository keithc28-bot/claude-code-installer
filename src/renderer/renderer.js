// UI State Machine
const screens = {
  welcome: document.getElementById('screen-welcome'),
  installing: document.getElementById('screen-installing'),
  complete: document.getElementById('screen-complete'),
  error: document.getElementById('screen-error'),
};

const progressFill = document.getElementById('progress-fill');
const progressText = document.getElementById('progress-text');
const errorMessage = document.getElementById('error-message');

let lastErrorDetails = '';

// Step progress weights (for overall progress bar)
const stepWeights = {
  preflight: 5,
  download: 60,
  verify: 5,
  install: 20,
  shortcut: 10,
};

let completedWeight = 0;

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove('active'));
  screens[name].classList.add('active');
}

function setStepStatus(stepKey, status) {
  const el = document.querySelector(`.step-item[data-step="${stepKey}"]`);
  if (!el) return;

  el.className = 'step-item';
  if (status === 'running') {
    el.classList.add('running');
    el.querySelector('.step-icon').textContent = '\u25E6'; // spinning circle
  } else if (status === 'done') {
    el.classList.add('done');
    el.querySelector('.step-icon').textContent = '\u2714'; // checkmark
  } else if (status === 'error') {
    el.classList.add('error');
    el.querySelector('.step-icon').textContent = '\u2718'; // X
  }
}

function updateOverallProgress(stepKey, downloadPercent) {
  let progress = completedWeight;

  if (stepKey === 'download' && downloadPercent >= 0) {
    progress += (stepWeights.download * downloadPercent) / 100;
  } else if (stepKey) {
    // Step is running but not download - show partial weight
    progress += stepWeights[stepKey] * 0.1;
  }

  const totalWeight = Object.values(stepWeights).reduce((a, b) => a + b, 0);
  const percent = Math.min(Math.round((progress / totalWeight) * 100), 100);
  progressFill.style.width = percent + '%';
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// Event handler from main process
window.installer.onEvent((event) => {
  switch (event.type) {
    case 'step': {
      setStepStatus(event.step, event.status);

      if (event.status === 'done') {
        completedWeight += stepWeights[event.step] || 0;
        updateOverallProgress(null, 0);
      } else if (event.status === 'running') {
        const labels = {
          preflight: 'Checking system...',
          download: 'Downloading...',
          verify: 'Verifying integrity...',
          install: 'Installing...',
          shortcut: 'Creating shortcut...',
        };
        progressText.textContent = labels[event.step] || 'Working...';
        updateOverallProgress(event.step, 0);
      }
      break;
    }

    case 'progress': {
      if (event.step === 'download') {
        const dl = formatBytes(event.downloadedBytes);
        const total = event.totalBytes > 0 ? ' / ' + formatBytes(event.totalBytes) : '';
        progressText.textContent = `Downloading... ${dl}${total}`;
        if (event.percent >= 0) {
          updateOverallProgress('download', event.percent);
        }
      }
      break;
    }

    case 'error': {
      setStepStatus(event.step, 'error');
      lastErrorDetails = `Step: ${event.step}\n${event.message}\n\n${event.details || ''}`;
      errorMessage.textContent = event.message;
      showScreen('error');
      break;
    }

    case 'complete': {
      progressFill.style.width = '100%';
      progressText.textContent = 'Done!';
      // Brief delay to show 100% before switching screens
      setTimeout(() => showScreen('complete'), 500);
      break;
    }
  }
});

// Button handlers
document.getElementById('btn-install').addEventListener('click', () => {
  showScreen('installing');
  completedWeight = 0;
  window.installer.startInstall();
});

document.getElementById('btn-retry').addEventListener('click', () => {
  showScreen('installing');
  window.installer.retryInstall();
});

document.getElementById('btn-copy-error').addEventListener('click', () => {
  window.installer.copyError(lastErrorDetails);
  const btn = document.getElementById('btn-copy-error');
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.textContent = 'Copy Error Details'; }, 2000);
});

document.getElementById('btn-finish').addEventListener('click', () => {
  const shouldLaunch = document.getElementById('check-launch').checked;
  if (shouldLaunch) {
    window.installer.launchClaude();
  } else {
    window.installer.quit();
  }
});
