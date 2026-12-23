function getAdminCredentials() {
  return {
    username: process.env.ADMIN_USERNAME || '',
    password: process.env.ADMIN_PASSWORD || ''
  };
}

function isAdminConfigured() {
  const { username, password } = getAdminCredentials();
  return Boolean(username && password);
}

function isAdminRequestValid(username, password) {
  const credentials = getAdminCredentials();
  return isAdminConfigured() &&
    username === credentials.username &&
    password === credentials.password;
}

module.exports = {
  getAdminCredentials,
  isAdminConfigured,
  isAdminRequestValid
};
