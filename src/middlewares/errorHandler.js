module.exports = (err, req, res, next) => {
  console.error(err.stack || err);
  const status = err.status || 500;
  const message = err.message || 'Internal Server Error';
  res.status(status).json({
    success: false,
    data: null,
    message,
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (err.stack || err.toString())
  });
};
