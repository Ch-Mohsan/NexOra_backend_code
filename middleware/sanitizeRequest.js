const PROHIBITED_KEY = /^\$|\./;

const sanitizeValue = (value) => {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }

  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      const child = value[key];

      if (PROHIBITED_KEY.test(key)) {
        delete value[key];
        continue;
      }

      value[key] = sanitizeValue(child);
    }
  }

  return value;
};

const sanitizeRequest = (req, _res, next) => {
  sanitizeValue(req.body);
  sanitizeValue(req.params);
  sanitizeValue(req.query);
  sanitizeValue(req.headers);
  next();
};

module.exports = sanitizeRequest;