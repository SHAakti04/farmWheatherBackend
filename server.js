// server.js
const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const path = require('path');

const connectDB = require('./config/db');
const weatherRoutes = require('./routes/weather');
const Search = require('./models/Search');


const app = express();
app.use(cors());
app.use(express.json());

// Connect to MongoDB
const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.error('MONGO_URI is not set in .env');
  process.exit(1);
}
connectDB(MONGO_URI).then(() => {
  console.log('MongoDB connected');
}).catch(err => {
  console.error('MongoDB connection error:', err.message);
  process.exit(1);
});

// Routes
app.use('/api/weather', weatherRoutes);

// Optional: route to get last saved searches
app.get('/api/searches', async (req, res) => {
  try {
    const searches = await Search.find().sort({ createdAt: -1 }).limit(5);
    res.json(searches);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Basic root
app.get('/', (req, res) => {
  res.send('Weather Farm Backend is running.');
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
