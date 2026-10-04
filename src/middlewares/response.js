module.exports = (req, res, next) => {
  res.success = (data = null, message = 'Success', status = 200) => {
    return res.status(status).json({
      success: true,
      data,
      message,
      error: null
    });
  };

  res.fail = (error = 'An error occurred', status = 400, message = null) => {
    return res.status(status).json({
      success: false,
      data: null,
      message: message || error,
      error
    });
  };

  next();
};
