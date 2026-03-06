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
app.use(express.json({ limit: env.maxImageSizeBytes }));
app.use(express.urlencoded({ extended: false, limit: env.maxImageSizeBytes }));

app.use(env.apiBasePath, routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

