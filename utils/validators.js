const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^[0-9]+$/;

const ALLOWED_ROLES = ["ROLE_ADMIN", "ROLE_USER"];

const validateEmail = (email) =>
  typeof email === "string" && emailRegex.test(email.trim());

const validatePhone = (phone) =>
  typeof phone === "string" && phone.trim().length > 0 && phoneRegex.test(phone.trim());

const validateRole = (role) =>
  typeof role === "string" && ALLOWED_ROLES.includes(role);

const parsePositiveInt = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
};

const validateEmployeeRange = (min, max) => {
  if (min === undefined || max === undefined || min === "" || max === "") {
    return { valid: false, message: "Both 'min' and 'max' query parameters are required" };
  }
  const minVal = Number(min);
  const maxVal = Number(max);
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    return { valid: false, message: "'min' and 'max' must be valid numbers" };
  }
  if (minVal < 0 || maxVal < 0) {
    return { valid: false, message: "'min' and 'max' must be non-negative" };
  }
  if (minVal > maxVal) {
    return { valid: false, message: "'min' cannot be greater than 'max'" };
  }
  return { valid: true, min: minVal, max: maxVal };
};

module.exports = {
  emailRegex,
  phoneRegex,
  ALLOWED_ROLES,
  validateEmail,
  validatePhone,
  validateRole,
  parsePositiveInt,
  validateEmployeeRange,
};
