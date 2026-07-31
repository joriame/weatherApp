const weatherBgEl = document.getElementById('weather-bg');

const WEATHER_BG_GROUPS = {
  'clear-day': 'clear-day',
  'clear-night': 'clear-night',
  'partly-cloudy-day': 'partly-cloudy-day',
  'partly-cloudy-night': 'partly-cloudy-night',
  'cloudy': 'cloudy',
  'rain': 'rain',
  'snow': 'snow',
  'wind': 'wind'
};

function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

function clearWeatherBg() {
  if (weatherBgEl) weatherBgEl.innerHTML = '';
}

function spawnRain(count = 60) {
  for (let i = 0; i < count; i++) {
    const drop = document.createElement('div');
    drop.className = 'raindrop';
    drop.style.left = `${randomBetween(0, 100)}%`;
    drop.style.height = `${randomBetween(40, 90)}px`;
    drop.style.animationDuration = `${randomBetween(0.5, 1.1)}s`;
    drop.style.animationDelay = `${randomBetween(0, 2)}s`;
    weatherBgEl.appendChild(drop);
  }
}

function spawnSnow(count = 45) {
  for (let i = 0; i < count; i++) {
    const flake = document.createElement('div');
    flake.className = 'snowflake';
    const size = randomBetween(3, 7);
    flake.style.left = `${randomBetween(0, 100)}%`;
    flake.style.width = `${size}px`;
    flake.style.height = `${size}px`;
    flake.style.opacity = randomBetween(0.4, 0.9);
    flake.style.animationDuration = `${randomBetween(6, 14)}s`;
    flake.style.animationDelay = `-${randomBetween(0, 8)}s`;
    weatherBgEl.appendChild(flake);
  }
}

function spawnClouds(count = 4) {
  for (let i = 0; i < count; i++) {
    const cloud = document.createElement('div');
    cloud.className = 'drift-cloud';
    const size = randomBetween(160, 320);
    cloud.style.top = `${randomBetween(5, 60)}%`;
    cloud.style.width = `${size}px`;
    cloud.style.height = `${size}px`;
    cloud.style.animationDuration = `${randomBetween(40, 80)}s`;
    cloud.style.animationDelay = `-${randomBetween(0, 40)}s`;
    weatherBgEl.appendChild(cloud);
  }
}

function spawnSunGlow() {
  const sun = document.createElement('div');
  sun.className = 'sun-glow';
  weatherBgEl.appendChild(sun);
}

function setWeatherBackground(iconKey) {
  if (!weatherBgEl) return;
  const key = WEATHER_BG_GROUPS[iconKey] || 'cloudy';
  document.body.dataset.weather = key;
  clearWeatherBg();

  if (key === 'rain') {
    spawnRain();
  } else if (key === 'snow') {
    spawnSnow();
  } else if (key === 'clear-day') {
    spawnSunGlow();
  } else if (key === 'cloudy' || key === 'partly-cloudy-day' || key === 'partly-cloudy-night') {
    spawnClouds();
  } else if (key === 'wind') {
    spawnClouds(6);
  }
}
