const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const env = require('./config/env');
const routes = require('./routes');
const { requestIdMiddleware } = require('./middleware/request-id');
const { notFoundHandler, errorHandler } = require('./middleware/error-handler');

const app = express();

app.use(requestIdMiddleware);
app.use(helmet());
app.use(cors());
app.use(
  morgan(':method :url :status :response-time ms req_id=:req[x-request-id]')
);
// Keep parser limit higher than typical screenshot payload (~100-400KB base64)
// to avoid request rejection before route-level validation.
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: false, limit: '5mb' }));

app.use(env.apiBasePath, routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

