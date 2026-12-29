// require('dotenv').config();
// const express = require('express');
// const cors = require('cors');
// require('./db'); // database + tables tayyar

// const app = express();
// app.use(cors());
// app.use(express.json());

// app.use('/api/parts', require('./routes/parts'));
// app.use('/api/images', require('./routes/images'));
// app.use('/api/stock-in', require('./routes/stockIn'));
// app.use('/api/stock-out', require('./routes/stockOut'));
// app.use('/api/dashboard', require('./routes/dashboard'));
// app.use('/api/activity', require('./routes/activity'));
// app.use('/api/oil', require('./routes/oil'));

// // Har error JSON mein wapis jaye
// app.use((err, req, res, next) => {
//   if (err.type === 'entity.too.large') {
//     return res.status(413).json({ message: 'Photo bohat badi hai (max 4MB)' });
//   }
//   res.status(err.status || 500).json({ message: err.message || 'Server error' });
// });

// const PORT = process.env.PORT || 5000;
// app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));



require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { pool } = require('./db.pg');

const app = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// API Routes
app.use('/api/parts', require('./routes/parts'));
app.use('/api/images', require('./routes/images'));
app.use('/api/stock-in', require('./routes/stockIn'));
app.use('/api/stock-out', require('./routes/stockOut'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/activity', require('./routes/activity'));
app.use('/api/oil', require('./routes/oil'));
app.use('/api/parcels', require('./routes/parcels'));

// Error Handler
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      message: 'Photo bohat badi hai (max 4MB)'
    });
  }

  console.error(err);

  res.status(err.status || 500).json({
    message: err.message || 'Server error'
  });
});

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Graceful shutdown
async function shutdown() {
  console.log('Closing server...');
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
