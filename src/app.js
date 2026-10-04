const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const responseHandler = require('./middlewares/response');
const errorHandler = require('./middlewares/errorHandler');
const apiRouter = require('./routes');
require('dotenv').config();

const app = express();

// Security and utility middlewares
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(responseHandler);

// Swagger Documentation Route
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Base API v1 Routes
app.use('/api/v1', apiRouter);

// Root healthcheck
app.get('/health', (req, res) => {
  res.success({ status: 'healthy', uptime: process.uptime() }, 'ClaimPay API is online');
});

// Centralized error handler
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    console.log(`Swagger documentation available at: http://localhost:${PORT}/api/docs`);
  });
}

module.exports = app;
