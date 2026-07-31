let lastQuery = null;
let autoUpdateInterval = null;
let lastWeatherData = null;
let lastTimezone = null;
let currentUnit = 'C';

const cityInput = document.getElementById('city-input');
const favoriteToggleBtn = document.getElementById('favorite-toggle');
const favoritesBar = document.getElementById('favorites-bar');

const CACHE_PREFIX = 'weatherCache:';
const CACHE_TTL = 10 * 60 * 1000;
const FAVORITES_KEY = 'weatherFavorites';

const ICON_MAP = {
  'clear-day': 'clear-day.svg',
  'clear-night': 'clear-night.svg',
  'partly-cloudy-day': 'partly-cloudy-day.svg',
  'partly-cloudy-night': 'partly-cloudy-night.svg',
  'cloudy': 'cloudy.svg',
  'rain': 'rain.svg',
  'snow': 'snow.svg',
  'wind': 'wind.svg'
};

function getIconByCondition(iconKey) {
  return ICON_MAP[iconKey] || 'default.svg';
}

function celsiusToFahrenheit(celsius) {
  return celsius * 9 / 5 + 32;
}

function convertTemp(celsius) {
  return currentUnit === 'F' ? celsiusToFahrenheit(celsius) : celsius;
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function renderTemperatures() {
  if (!lastWeatherData) return;
  const current = lastWeatherData.currentConditions;

  setText('temperature', Math.round(convertTemp(current.temp)));
  setText('feels-like', Math.round(convertTemp(current.feelslike)));
  setText('temp-unit', `°${currentUnit}`);
  setText('feels-like-unit', `°${currentUnit}`);

  document.querySelectorAll('#forecast-week .forecast-day').forEach(dayEl => {
    const rawTemp = parseFloat(dayEl.dataset.temp);
    const tempEl = dayEl.querySelector('.forecast-day__temp');
    if (tempEl && !Number.isNaN(rawTemp)) {
      tempEl.textContent = `${Math.round(convertTemp(rawTemp))}°`;
    }
  });

  document.querySelectorAll('#forecast-hours .forecast-hour').forEach(hourEl => {
    const rawTemp = parseFloat(hourEl.dataset.temp);
    const tempEl = hourEl.querySelector('.forecast-hour__temp');
    if (tempEl && !Number.isNaN(rawTemp)) {
      tempEl.textContent = `${Math.round(convertTemp(rawTemp))}°`;
    }
  });
}

function renderHourlyForecast(data) {
  const container = document.getElementById('forecast-hours');
  if (!container) return;
  container.innerHTML = '';

  const currentHour = new Date().getHours();

  const todayHours = (data.days[0].hours || []).filter(
    hour => parseInt(hour.datetime.split(':')[0], 10) >= currentHour
  );
  const tomorrowHours = data.days[1] ? data.days[1].hours || [] : [];
  const hours = todayHours.concat(tomorrowHours).slice(0, 12);

  hours.forEach(hour => {
    const time = hour.datetime.slice(0, 5);
    const hourEl = document.createElement('div');
    hourEl.className = 'forecast-hour';
    hourEl.dataset.temp = hour.temp;
    hourEl.innerHTML = `
      <div class="forecast-hour__time">${time}</div>
      <img class="forecast-hour__icon" src="images/icons/${getIconByCondition(hour.icon)}" alt="Погода" />
      <div class="forecast-hour__temp"></div>
    `;
    container.appendChild(hourEl);
  });
}

function readCache(query) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + query.toLowerCase());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.timestamp > CACHE_TTL) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache(query, data) {
  try {
    localStorage.setItem(
      CACHE_PREFIX + query.toLowerCase(),
      JSON.stringify({ data, timestamp: Date.now() })
    );
  } catch {
    // хранилище недоступно или переполнено — просто работаем без кэша
  }
}

function getErrorMessage(error) {
  if (error && error.status === 400) {
    return 'Город не найден. Проверьте название и попробуйте снова';
  }
  if (error instanceof TypeError) {
    return 'Нет соединения с интернетом';
  }
  return 'Не удалось загрузить погоду. Попробуйте позже';
}

function showWeatherError(error) {
  const cityNameEl = document.getElementById('city-name');
  if (cityNameEl) cityNameEl.classList.add('city-today__name--error');
  setText('city-name', getErrorMessage(error));
}

function clearWeatherError() {
  const cityNameEl = document.getElementById('city-name');
  if (cityNameEl) cityNameEl.classList.remove('city-today__name--error');
}

function updateSunPath() {
  if (!lastWeatherData) return;
  const today = lastWeatherData.days[0];
  if (!today || !today.sunriseEpoch || !today.sunsetEpoch) return;

  setText('sunrise-time', today.sunrise.slice(0, 5));
  setText('sunset-time', today.sunset.slice(0, 5));

  const nowEpoch = Date.now() / 1000;
  const progress = (nowEpoch - today.sunriseEpoch) / (today.sunsetEpoch - today.sunriseEpoch);
  const clamped = Math.min(1, Math.max(0, progress));

  const sunPathEl = document.getElementById('sun-path');
  if (sunPathEl) {
    sunPathEl.classList.toggle('sun-path--night', progress < 0 || progress > 1);
  }

  const x = (1 - clamped) ** 2 * 10 + 2 * (1 - clamped) * clamped * 100 + clamped ** 2 * 190;
  const y = (1 - clamped) ** 2 * 90 + 2 * (1 - clamped) * clamped * -10 + clamped ** 2 * 90;

  const dot = document.getElementById('sun-dot');
  if (dot) {
    dot.style.left = `${(x / 200) * 100}%`;
    dot.style.top = `${(y / 100) * 100}%`;
  }
}

function getUvDescription(uvIndex) {
  if (uvIndex <= 2) return 'низкий';
  if (uvIndex <= 5) return 'умеренный';
  if (uvIndex <= 7) return 'высокий';
  if (uvIndex <= 10) return 'очень высокий';
  return 'экстремальный';
}

function getClothingAdvice(current) {
  const feels = current.feelslike;
  let advice;

  if (feels <= -15) {
    advice = 'Очень холодно — пуховик, шапка, шарф и тёплые перчатки';
  } else if (feels <= -5) {
    advice = 'Холодно — тёплая куртка, шапка и перчатки';
  } else if (feels <= 5) {
    advice = 'Прохладно — демисезонная куртка, шапка не помешает';
  } else if (feels <= 12) {
    advice = 'Прохладно — тёплая кофта или лёгкая куртка';
  } else if (feels <= 18) {
    advice = 'Комфортно — свитер или лёгкая куртка';
  } else if (feels <= 24) {
    advice = 'Тепло — футболка, вечером пригодится кофта';
  } else if (feels <= 30) {
    advice = 'Жарко — лёгкая одежда, не забудьте воду';
  } else {
    advice = 'Очень жарко — максимально лёгкая одежда, вода и головной убор';
  }

  const extras = [];
  const windMs = current.windspeed / 3.6;
  if (current.icon === 'rain' || (current.precip ?? 0) > 0) {
    extras.push('возьмите зонт');
  }
  if (current.icon === 'snow') {
    extras.push('обувь без скольжения');
  }
  if (windMs >= 8) {
    extras.push('ветрозащитная куртка — сильный ветер');
  }

  return extras.length ? `${advice}. Также: ${extras.join(', ')}` : advice;
}

function renderWeatherData(data, overrideCityName) {
  lastWeatherData = data;
  const current = data.currentConditions;
  const today = data.days[0];

  clearWeatherError();
  const displayCityName = overrideCityName || data.resolvedAddress.split(',')[0];

  setText('city-name', displayCityName);
  setText('weather-condition', current.conditions);

  setText('day-wind', `${(current.windspeed / 3.6).toFixed(1)} м/с`);
  setText('day-humidity', `${current.humidity}%`);
  const rainAmount = current.precip ?? 0;
  const rainText = rainAmount > 0 ? `${rainAmount.toFixed(1)} мм` : 'Без осадков';
  setText('day-rain', rainText);
  const uvIndex = current.uvindex ?? 0;
  setText('day-uv', `${uvIndex} (${getUvDescription(uvIndex)})`);
  setText('clothing-advice-text', getClothingAdvice(current));

  const weatherIcon = document.getElementById('weather-icon');
  if (weatherIcon) {
    const img = document.createElement('img');
    img.src = `images/icons/${getIconByCondition(current.icon)}`;
    img.alt = `Погода: ${current.icon || 'неизвестно'}`;
    img.style.width = '40px';
    weatherIcon.innerHTML = '';
    weatherIcon.appendChild(img);
  }

  const dateObj = new Date(today.datetime);
  const monthNames = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const formattedDate = `${dateObj.getDate()} ${monthNames[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
  setText('date-month', formattedDate);

  const forecastContainer = document.getElementById('forecast-week');
  forecastContainer.innerHTML = '';

  data.days.slice(1, 8).forEach(day => {
    const date = new Date(day.datetime);
    const dayName = date.toLocaleDateString('ru-RU', { weekday: 'short' });

    const dayEl = document.createElement('div');
    dayEl.className = 'forecast-day';
    dayEl.dataset.temp = day.temp;
    dayEl.innerHTML = `
      <div>${dayName}</div>
      <div style="display:flex;justify-content:center">
        <img style='width:40px;height:40px' src="images/icons/${getIconByCondition(day.icon)}" alt="Погода" />
      </div>
      <div class="forecast-day__temp"></div>
    `;
    forecastContainer.appendChild(dayEl);
  });

  renderHourlyForecast(data);
  renderTemperatures();
  updateClock(data.timezone);
  updateSunPath();
  setWeatherBackground(current.icon);
  updateFavoriteButton(displayCityName);
}

function getWeather(query, overrideCityName = null) {

  if (query) {
    lastQuery = query;
  }


  if (!query) {
    query = lastQuery || cityInput.value.trim() || 'Цивильск';
  }

  const loader = document.getElementById('loader');

  const cached = readCache(query);
  if (cached) {
    renderWeatherData(cached, overrideCityName);
    if (loader) loader.classList.add('hidden');
    return;
  }

  if (loader) loader.classList.remove('hidden');

  const API_URL = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${encodeURIComponent(query)}?unitGroup=metric&key=8LQF97DXMZVN5M9FTABV3BC6Y&contentType=json&lang=ru`;

  fetch(API_URL)
    .then(response => {
      if (!response.ok) {
        const httpError = new Error(`HTTP error! status: ${response.status}`);
        httpError.status = response.status;
        throw httpError;
      }
      return response.json();
    })
    .then(data => {
      writeCache(query, data);
      renderWeatherData(data, overrideCityName);
      if (loader) loader.classList.add('hidden');
    })
    .catch(error => {
      console.error(' Ошибка:', error);
      if (loader) loader.classList.add('hidden');
      showWeatherError(error);
    });

}

function getCityNameFromCoords(lat, lon) {
  return fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=15&accept-language=ru`, {
    headers: {
      'User-Agent': 'WeatherApp/1.0'
    }
  })
    .then(response => response.json())
    .then(data => {
      const address = data.address;
      console.log(data)
      // Пробуем разные варианты названия города
      return address.city ||
        address.town ||
        address.village ||
        address.hamlet ||
        address.municipality ||
        address.county ||
        address.state ||
        'Неизвестно';
    });
}
function getFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveFavorites(favorites) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch {
    // хранилище недоступно — избранное просто не сохранится
  }
}

function isFavorite(cityName) {
  if (!cityName) return false;
  return getFavorites().some(fav => fav.name.toLowerCase() === cityName.toLowerCase());
}

function toggleFavorite(cityName) {
  if (!cityName) return;
  const favorites = getFavorites();
  const index = favorites.findIndex(fav => fav.name.toLowerCase() === cityName.toLowerCase());

  if (index >= 0) {
    favorites.splice(index, 1);
  } else {
    favorites.push({ name: cityName });
  }

  saveFavorites(favorites);
  renderFavorites();
  updateFavoriteButton(cityName);
}

function updateFavoriteButton(cityName) {
  if (!favoriteToggleBtn) return;
  const active = isFavorite(cityName);
  favoriteToggleBtn.classList.toggle('active', active);
  favoriteToggleBtn.setAttribute('aria-pressed', String(active));
  favoriteToggleBtn.title = active ? 'Убрать из избранного' : 'Добавить в избранное';
}

function renderFavorites() {
  if (!favoritesBar) return;
  const favorites = getFavorites();
  favoritesBar.innerHTML = '';

  if (!favorites.length) {
    favoritesBar.classList.add('hidden');
    return;
  }

  favoritesBar.classList.remove('hidden');

  favorites.forEach(fav => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'favorite-chip';

    const label = document.createElement('span');
    label.textContent = fav.name;
    chip.appendChild(label);

    const removeBtn = document.createElement('span');
    removeBtn.className = 'favorite-chip__remove';
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleFavorite(fav.name);
    });
    chip.appendChild(removeBtn);

    chip.addEventListener('click', () => {
      lastQuery = fav.name;
      getWeather(fav.name);
    });

    favoritesBar.appendChild(chip);
  });
}

if (favoriteToggleBtn) {
  favoriteToggleBtn.addEventListener('click', () => {
    const cityName = document.getElementById('city-name').textContent;
    toggleFavorite(cityName);
  });
}

renderFavorites();

function initApp() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      function (position) {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        const coords = `${lat},${lon}`;

        // Получаем город и погоду
        getCityNameFromCoords(lat, lon)
          .then(cityName => {
            getWeather(coords, cityName);
          })
          .catch(() => {
            console.warn(' Не удалось определить город, используем координаты');
            getWeather(coords);
          });
        console.log(position)
      },
      function (error) {
        console.warn('Геолокация недоступна:', error.message);
        getWeather('Цивильск');
      }
    );
  } else {
    getWeather('Цивильск');
  }
}

// Поиск города
cityInput.addEventListener('change', function () {
  const query = cityInput.value.trim() || 'Цивильск';
  lastQuery = query;
  getWeather(query);
});

cityInput.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') {
    const query = cityInput.value.trim() || 'Цивильск';
    lastQuery = query;
    getWeather(query);
    cityInput.blur();
  }
});

document.getElementById('city-search-btn').addEventListener('click', function () {
  const query = cityInput.value.trim() || 'Цивильск';
  lastQuery = query;
  getWeather(query);
});

// Переключатель °C/°F
const degreeSwitch = document.getElementById('degree-switch');
if (degreeSwitch) {
  degreeSwitch.addEventListener('click', function (e) {
    const btn = e.target.closest('.degree-switch__btn');
    if (!btn || btn.classList.contains('active')) return;

    degreeSwitch.querySelectorAll('.degree-switch__btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentUnit = btn.dataset.unit;
    renderTemperatures();
  });
}

// Часы
function updateClock(cityTimeZone) {
  if (cityTimeZone) lastTimezone = cityTimeZone;
  const timeZone = cityTimeZone || lastTimezone;

  const now = new Date()
  const options = {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'long'
  }
  const formatter = new Intl.DateTimeFormat('ru-RU', options)
  const parts = formatter.formatToParts(now);
  let dayName = '';
  let time = '';
  parts.forEach(part => {
    if (part.type === 'weekday') dayName = part.value;
    if (part.type === 'hour') time += part.value;
    if (part.type === 'minute') time += ':' + part.value;
  });
  setText('day-time', `${dayName} | ${time}`);
  console.log(parts)

  // setText('day-time', `${dayName} | ${hours}:${minutes}`);
}

function startAutoUpdate() {
  if (autoUpdateInterval) {
    clearInterval(autoUpdateInterval);
  }


  autoUpdateInterval = setInterval(() => {
    if (lastQuery) {
      getWeather(lastQuery);
    }
  }, 30 * 60 * 1000);
}

// Запуск

setInterval(() => {
  updateClock();
  updateSunPath();
}, 30 * 1000);
initApp();
startAutoUpdate(); 