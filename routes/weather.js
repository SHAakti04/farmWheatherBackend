// routes/weather.js
const express = require('express');
const router = express.Router();
const axios = require('axios');
const Search = require('../models/Search');

const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;

// Helper: call OpenWeatherMap geocoding to get lat/lon
async function geocodeLocation(q) {
  const url = `http://api.openweathermap.org/geo/1.0/direct`;
  const res = await axios.get(url, {
    params: {
      q,
      limit: 1,
      appid: OPENWEATHER_API_KEY
    }
  });
  if (!res.data || res.data.length === 0) throw new Error('Please Enter Valid Location');
  return res.data[0]; // { name, lat, lon, country, state? }
}

// GET /api/weather?q=LOCATION
// returns: { location, current, forecast: [3h blocks], advisories, savedSearches? }
router.get('/', async (req, res) => {
  try {
    const q = req.query.q;
    if (!q) return res.status(400).json({ message: 'Missing query parameter q' });

    // 1) Geocode location
    const place = await geocodeLocation(q);
    const lat = place.lat;
    const lon = place.lon;
    const locationName = `${place.name}${place.state ? ', ' + place.state : ''}, ${place.country}`;

    // 2) Fetch 5-day / 3-hour forecast
    const forecastUrl = 'https://api.openweathermap.org/data/2.5/forecast';
    const forecastRes = await axios.get(forecastUrl, {
      params: {
        lat,
        lon,
        appid: OPENWEATHER_API_KEY,
        units: 'metric' // Celsius
      }
    });

    const forecast = forecastRes.data; // contains list[] of 3-hour blocks

    // 3) Fetch current weather (optional; we can also derive from forecast[0])
    const currentUrl = 'https://api.openweathermap.org/data/2.5/weather';
    const currentRes = await axios.get(currentUrl, {
      params: {
        lat,
        lon,
        appid: OPENWEATHER_API_KEY,
        units: 'metric'
      }
    });

    const current = currentRes.data;

    // 4) Compute simple aggregates used by advisory logic:
    // - Rain probability in next 6 hours (using pop in forecast list)
    const next6h = forecast.list.slice(0, 2); // 2 blocks of 3 hours = next 6 hours
    const popNext6 = Math.max(...next6h.map(i => (i.pop || 0))) * 100; // percent
    const maxTempNext24 = Math.max(...forecast.list.slice(0, 8).map(i => i.main.temp));
    const maxWindNext24 = Math.max(...forecast.list.slice(0, 8).map(i => i.wind.speed)); // m/s
    const maxHumidityNext24 = Math.max(...forecast.list.slice(0, 8).map(i => i.main.humidity));

    // Convert wind m/s to km/h for advisory thresholds
    const maxWindKmh = maxWindNext24 * 3.6;

    // 5) Advisory rules (at least 4-5):
    const advisories = [];

    // Rule: Rain Probability > 60%
    if (popNext6 > 60) {
      advisories.push({
        title: 'High rain probability',
        message: `Rain probability in next 6 hours is about ${Math.round(popNext6)}%. Avoid irrigation and pesticide spraying today.`
      });
    } else if (popNext6 > 30) {
      advisories.push({
        title: 'Moderate rain chance',
        message: `There is a moderate chance of rain (~${Math.round(popNext6)}%). Delay spray if possible and monitor clouds.`
      });
    } else {
      advisories.push({
        title: 'Low rain risk',
        message: `Low chance of rain in next 6 hours (~${Math.round(popNext6)}%). Safe from rain risk for now.`
      });
    }

    // Rule: High Temperature > 35°C
    if (maxTempNext24 > 35) {
      advisories.push({
        title: 'High temperature expected',
        message: `High temps up to ${Math.round(maxTempNext24)}°C expected in next 24h. Increase irrigation frequency for heat-sensitive crops. Consider shading if possible.`
      });
    }

    // Rule: Wind Speed > 15 km/h (spray drift risk)
    if (maxWindKmh > 15) {
      advisories.push({
        title: 'High wind risk',
        message: `Max wind up to ${Math.round(maxWindKmh)} km/h expected. Do not spray pesticides due to drift risk.`
      });
    }

    // Rule: High Humidity > 80%
    if (maxHumidityNext24 > 80) {
      advisories.push({
        title: 'High humidity',
        message: `Humidity may reach ${Math.round(maxHumidityNext24)}%. Possible fungal infection risk; monitor crops and consider fungicide strategy if needed.`
      });
    }

    // Rule: Good spraying window: wind < 10 km/h and no rain in next 6 hours
    const windNext6 = next6h.map(i => i.wind.speed * 3.6); // km/h
    const maxWindNext6 = Math.max(...windNext6);
    if (maxWindNext6 < 10 && popNext6 < 20) {
      advisories.push({
        title: 'Good spraying window',
        message: `Wind is calm (<10 km/h) and low rain risk in next 6 hours — a suitable window for spraying if needed.`
      });
    }

    // 6) Save search to DB (keep only last 5)
    try {
      await Search.create({ location: locationName, lat, lon });
      const count = await Search.countDocuments();
      if (count > 5) {
        // remove oldest
        const oldest = await Search.find().sort({ createdAt: 1 }).limit(count - 5);
        const ids = oldest.map(o => o._id);
        await Search.deleteMany({ _id: { $in: ids } });
      }
    } catch (err) {
      // non-fatal: log and continue
      console.error('Save search failed:', err.message);
    }

    // Return compacted result for the frontend
    res.json({
      location: locationName,
      coords: { lat, lon },
      current: {
        temp: current.main.temp,
        humidity: current.main.humidity,
        windSpeed: current.wind.speed * 3.6, // km/h
        weather: current.weather[0]
      },
      forecast: forecast.list.map(item => ({
        dt: item.dt,
        dt_txt: item.dt_txt,
        temp: item.main.temp,
        humidity: item.main.humidity,
        windSpeed: item.wind.speed * 3.6,
        pop: (item.pop || 0) * 100,
      })),
      aggregates: {
        popNext6: popNext6,
        maxTempNext24: maxTempNext24,
        maxWindKmh: maxWindKmh,
        maxHumidityNext24: maxHumidityNext24
      },
      advisories
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message || 'Server error' });
  }
});

module.exports = router;

