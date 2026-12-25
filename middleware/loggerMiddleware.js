module.exports = (req, res, next) => {
  if (process.env.NODE_ENV === "test") {
    return next();
  }

  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms`
    );
  });
  return next();
};
