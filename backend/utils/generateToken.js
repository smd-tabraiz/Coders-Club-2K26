const jwt = require('jsonwebtoken');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === 'your_jwt_secret_here') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET environment variable must be configured in production');
    }
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
  }
  return secret;
};

const generateToken = (id) => {
  return jwt.sign({ id: id.toString() }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

module.exports = generateToken;
module.exports.getJwtSecret = getJwtSecret;
