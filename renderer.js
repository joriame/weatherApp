let lastQuery = null;
let autoUpdateInterval = null;
let lastWeatherData = null;
let lastTimezone = null;
let currentUnit = 'C';

const cityInput = document.getElementById('city-input');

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
}

function getWeather(query, overrideCityName = null) {

  if (query) {
    lastQuery = query;
  }


  if (!query) {
    query = lastQuery || cityInput.value.trim() || 'Цивильск';
  }

  const loader = document.getElementById('loader');
  if (loader) loader.classList.remove('hidden');

  const API_URL = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${encodeURIComponent(query)}?unitGroup=metric&key=8LQF97DXMZVN5M9FTABV3BC6Y&contentType=json&lang=ru`;

  fetch(API_URL)
    .then(response => {
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      return response.json();
    })
    .then(data => {
      lastWeatherData = data;
      const current = data.currentConditions;
      const today = data.days[0];

      const displayCityName = overrideCityName || data.resolvedAddress.split(',')[0];

      setText('city-name', displayCityName);
      setText('weather-condition', current.conditions);

      setText('day-wind', `${(current.windspeed / 3.6).toFixed(1)} м/с`);
      setText('day-humidity', `${current.humidity}%`);
      const rainAmount = current.precip ?? 0;
      const rainText = rainAmount > 0 ? `${rainAmount.toFixed(1)} мм` : 'Без осадков';
      setText('day-rain', rainText);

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
      renderTemperatures();
      updateClock(data.timezone);
      console.log(data)

      if (loader) loader.classList.add('hidden');
    })
    .catch(error => {
      console.error(' Ошибка:', error);
      if (loader) loader.classList.add('hidden');

      setText('city-name', 'Ошибка загрузки');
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

setInterval(updateClock, 30 * 1000);
initApp();
startAutoUpdate(); 