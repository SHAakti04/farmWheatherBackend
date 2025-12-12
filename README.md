# Weather Farm — Backend

Node.js + Express backend for the Weather Forecast & Advisory Tool (MERN).
This service fetches weather data from OpenWeatherMap, generates farmer advisories,
and stores the last 5 searched locations in MongoDB.

---

## Prerequisites

- Node.js (v16+ recommended)
- npm (comes with Node)
- MongoDB running locally or a MongoDB Atlas URI
- OpenWeatherMap API Key (free tier) — https://openweathermap.org
---
## Setup
1. Install dependencies
```bash
cd backend
npm install
npm i axios chart.js react-chartjs-2 cors dotevn express mongoose path

